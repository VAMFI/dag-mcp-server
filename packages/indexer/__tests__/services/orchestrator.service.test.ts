import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { Buffer } from 'node:buffer';
import { IndexingOrchestrator } from '../../src/services/orchestrator.service.js';
import { NPMCrawlerService, SourceFile } from '../../src/services/npm-crawler.service.js';
import { ASTParserService, FunctionInfo, ClassInfo } from '../../src/services/ast-parser.service.js';
import { ChunkerService, DocChunk } from '../../src/services/chunker.service.js';
import { EmbedderService } from '../../src/services/embedder.service.js';
import { QdrantService } from '../../src/services/qdrant.service.js';
import type { CodeChunk } from '@vamfi/dag-shared';
import type { Tree } from 'tree-sitter';

describe('IndexingOrchestrator', () => {
  let orchestrator: IndexingOrchestrator;
  let mockCrawler: NPMCrawlerService;
  let mockParser: ASTParserService;
  let mockChunker: ChunkerService;
  let mockEmbedder: EmbedderService;
  let mockQdrant: QdrantService;

  beforeEach(() => {
    // Mock services
    mockCrawler = {
      downloadTarball: async (name: string, version: string) => {
        return Buffer.from('mock-tarball-data');
      },
      extractSourceFiles: async (tarball: Buffer) => {
        const files: SourceFile[] = [
          { path: 'index.ts', content: 'export function test() {}', extension: 'ts' }
        ];
        return files;
      }
    } as any;

    const mockTree: Tree = {
      rootNode: {} as any,
      walk: () => ({ currentNode: {} } as any),
      getLanguage: () => ({} as any),
      edit: () => {},
      printDotGraph: () => '',
      getChangedRanges: () => [],
      getIncludedRanges: () => [],
      getEditedRange: () => ({ startIndex: 0, endIndex: 0, startPosition: { row: 0, column: 0 }, endPosition: { row: 0, column: 0 } }),
      delete: () => {}
    } as Tree;

    mockParser = {
      parseFile: async (code: string, language: 'typescript' | 'javascript') => mockTree,
      extractFunctions: (tree: Tree) => {
        const functions: FunctionInfo[] = [{
          name: 'test',
          parameters: [],
          returnType: 'void',
          isExported: true,
          startLine: 1,
          endLine: 1
        }];
        return functions;
      },
      extractClasses: (tree: Tree) => {
        const classes: ClassInfo[] = [];
        return classes;
      }
    } as any;

    mockChunker = {
      chunkDocumentation: (markdown: string) => {
        const chunks: DocChunk[] = [];
        return chunks;
      },
      createCodeChunk: (params: any) => {
        const chunk: CodeChunk = {
          id: 'test-id',
          content: params.content,
          contentType: params.contentType,
          language: params.language,
          library: params.library,
          version: params.version,
          filePath: params.filePath,
          astNodeType: params.astNodeType,
          functionName: params.functionName,
          className: params.className,
          startLine: params.startLine,
          endLine: params.endLine,
          embedding: params.embedding,
          metadata: params.metadata,
          indexedAt: new Date()
        };
        return chunk;
      }
    } as any;

    mockEmbedder = {
      batchEmbed: async (texts: string[]) => {
        return texts.map(() => new Array(1024).fill(0.1));
      }
    } as any;

    mockQdrant = {
      createCollection: async (name: string, vectorSize: number) => {
        // No-op
      },
      insertPoints: async (collectionName: string, chunks: CodeChunk[]) => {
        assert.strictEqual(collectionName, 'library-docs');
        assert.ok(chunks.length > 0);
      }
    } as any;

    orchestrator = new IndexingOrchestrator(
      mockCrawler,
      mockParser,
      mockChunker,
      mockEmbedder,
      mockQdrant
    );
  });

  it('should orchestrate full indexing pipeline for a package', async () => {
    const result = await orchestrator.indexPackage('test-package', '1.0.0');

    assert.strictEqual(result.packageName, 'test-package');
    assert.strictEqual(result.version, '1.0.0');
    assert.strictEqual(result.success, true);
    assert.ok(result.chunksIndexed > 0);
    assert.ok(result.duration >= 0);
    assert.strictEqual(result.errors.length, 0);
  });

  it('should handle download errors gracefully', async () => {
    const errorCrawler = {
      downloadTarball: async () => {
        throw new Error('NPM registry unreachable');
      }
    } as any;

    const errorOrchestrator = new IndexingOrchestrator(
      errorCrawler,
      mockParser,
      mockChunker,
      mockEmbedder,
      mockQdrant
    );

    const result = await errorOrchestrator.indexPackage('test-package', '1.0.0');

    assert.strictEqual(result.success, false);
    assert.ok(result.errors.length > 0);
    assert.ok(result.errors[0].includes('NPM registry unreachable'));
  });

  it('should handle parsing errors and continue', async () => {
    const multiFileCrawler = {
      downloadTarball: async () => Buffer.from('mock'),
      extractSourceFiles: async () => [
        { path: 'good.ts', content: 'export function test() {}', extension: 'ts' },
        { path: 'bad.ts', content: 'invalid syntax!!', extension: 'ts' }
      ]
    } as any;

    let parseCount = 0;
    const errorParser = {
      parseFile: async (code: string, language: 'typescript' | 'javascript') => {
        parseCount++;
        if (code.includes('invalid')) {
          throw new Error('Parse error');
        }
        return {
          rootNode: {} as any,
          walk: () => ({ currentNode: {} } as any),
          getLanguage: () => ({} as any)
        } as any;
      },
      extractFunctions: () => [{
        name: 'test',
        parameters: [],
        isExported: true,
        startLine: 1,
        endLine: 1
      }] as FunctionInfo[],
      extractClasses: () => [] as ClassInfo[]
    } as any;

    const partialOrchestrator = new IndexingOrchestrator(
      multiFileCrawler,
      errorParser,
      mockChunker,
      mockEmbedder,
      mockQdrant
    );

    const result = await partialOrchestrator.indexPackage('test-package', '1.0.0');

    // Should succeed overall but record the parsing error
    assert.strictEqual(result.success, true);
    assert.ok(result.chunksIndexed > 0);
    assert.ok(result.errors.length > 0);
    assert.ok(result.errors[0].includes('Parse error'));
  });

  it('should retry failed operations up to maxRetries', async () => {
    let attemptCount = 0;
    const unreliableQdrant = {
      createCollection: async () => {},
      insertPoints: async () => {
        attemptCount++;
        if (attemptCount < 2) {
          throw new Error('Temporary failure');
        }
      }
    } as any;

    const retryOrchestrator = new IndexingOrchestrator(
      mockCrawler,
      mockParser,
      mockChunker,
      mockEmbedder,
      unreliableQdrant,
      { maxRetries: 3, retryDelayMs: 10 }
    );

    const result = await retryOrchestrator.indexPackage('test-package', '1.0.0');

    assert.strictEqual(result.success, true);
    assert.ok(attemptCount >= 2);
  });

  it('should fail after exceeding maxRetries', async () => {
    const alwaysFailQdrant = {
      createCollection: async () => {},
      insertPoints: async () => {
        throw new Error('Permanent failure');
      }
    } as any;

    const failOrchestrator = new IndexingOrchestrator(
      mockCrawler,
      mockParser,
      mockChunker,
      mockEmbedder,
      alwaysFailQdrant,
      { maxRetries: 2, retryDelayMs: 10 }
    );

    const result = await failOrchestrator.indexPackage('test-package', '1.0.0');

    assert.strictEqual(result.success, false);
    assert.ok(result.errors.length > 0);
  });

  it('should track metrics for successful indexing', async () => {
    const result = await orchestrator.indexPackage('test-package', '1.0.0');

    assert.ok(result.duration >= 0);
    assert.ok(result.chunksIndexed > 0);
    assert.strictEqual(typeof result.chunksIndexed, 'number');
    assert.ok(result.startedAt instanceof Date);
    assert.ok(result.completedAt instanceof Date);
    assert.ok(result.completedAt >= result.startedAt);
  });

  it('should batch process multiple files efficiently', async () => {
    const largePackageCrawler = {
      downloadTarball: async () => Buffer.from('mock'),
      extractSourceFiles: async () => Array.from({ length: 5 }, (_, i) => ({
        path: `file${i}.ts`,
        content: `export function test${i}() {}`,
        extension: 'ts'
      }))
    } as any;

    const batchParser = {
      parseFile: async () => ({
        rootNode: {} as any,
        walk: () => ({ currentNode: {} } as any),
        getLanguage: () => ({} as any)
      } as any),
      extractFunctions: (tree: Tree, index?: number) => [{
        name: `test${index || 0}`,
        parameters: [],
        isExported: true,
        startLine: 1,
        endLine: 1
      }] as FunctionInfo[],
      extractClasses: () => [] as ClassInfo[]
    } as any;

    const batchOrchestrator = new IndexingOrchestrator(
      largePackageCrawler,
      batchParser,
      mockChunker,
      mockEmbedder,
      mockQdrant
    );

    const result = await batchOrchestrator.indexPackage('large-package', '1.0.0');

    assert.strictEqual(result.success, true);
    assert.ok(result.chunksIndexed >= 5); // At least one chunk per file
  });
});
