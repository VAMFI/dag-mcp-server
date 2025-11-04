/**
 * Orchestrator Service - Coordinates the full indexing pipeline
 *
 * Pipeline: NPM Crawl → AST Parse → Chunk → Embed → Qdrant Store
 */

import { NPMCrawlerService } from './npm-crawler.service.js';
import { ASTParserService } from './ast-parser.service.js';
import { ChunkerService } from './chunker.service.js';
import { EmbedderService } from './embedder.service.js';
import { QdrantService } from './qdrant.service.js';
import type { CodeChunk } from '@vamfi/dag-shared';

export interface OrchestratorConfig {
  maxRetries?: number;
  retryDelayMs?: number;
  batchSize?: number;
  collectionName?: string;
  vectorSize?: number;
}

export interface IndexingResult {
  packageName: string;
  version: string;
  success: boolean;
  chunksIndexed: number;
  errors: string[];
  duration: number;
  startedAt: Date;
  completedAt: Date;
}

export class IndexingOrchestrator {
  private readonly config: Required<OrchestratorConfig>;

  constructor(
    private readonly crawler: NPMCrawlerService,
    private readonly parser: ASTParserService,
    private readonly chunker: ChunkerService,
    private readonly embedder: EmbedderService,
    private readonly qdrant: QdrantService,
    config: OrchestratorConfig = {}
  ) {
    this.config = {
      maxRetries: config.maxRetries ?? 3,
      retryDelayMs: config.retryDelayMs ?? 1000,
      batchSize: config.batchSize ?? 50,
      collectionName: config.collectionName ?? 'library-docs',
      vectorSize: config.vectorSize ?? 1024
    };
  }

  /**
   * Index a complete npm package
   */
  async indexPackage(packageName: string, version: string): Promise<IndexingResult> {
    const startedAt = new Date();
    const errors: string[] = [];
    let chunksIndexed = 0;
    let success = false;

    try {
      // Step 1: Ensure collection exists
      await this.ensureCollectionExists();

      // Step 2: Crawl package from NPM
      const tarballBuffer = await this.retryOperation(
        () => this.crawler.downloadTarball(packageName, version),
        `Downloading ${packageName}@${version}`
      );

      // Step 3: Extract source files
      const sourceFiles = await this.retryOperation(
        () => this.crawler.extractSourceFiles(tarballBuffer),
        `Extracting source files`
      );

      // Step 4: Process all files
      const allChunks: CodeChunk[] = [];

      for (const file of sourceFiles) {
        try {
          // Skip non-code files
          if (file.extension === 'md') {
            // For now, skip documentation chunks (will be added in later iteration)
            // We'll focus on code chunks first
            continue;
          }

          // Determine language
          const language: 'typescript' | 'javascript' =
            (file.extension === 'ts' || file.extension === 'd.ts') ? 'typescript' : 'javascript';

          // Parse AST
          const tree = await this.parser.parseFile(file.content, language);

          // Extract functions and classes
          const functions = this.parser.extractFunctions(tree);
          const classes = this.parser.extractClasses(tree);

          // Create chunks for functions
          for (const func of functions) {
            const chunkContent = file.content.split('\n').slice(func.startLine - 1, func.endLine).join('\n');

            // For now, use placeholder embedding (will be generated in batch later)
            const chunk = this.chunker.createCodeChunk({
              content: chunkContent,
              contentType: 'code' as const,
              language,
              library: packageName,
              version,
              filePath: file.path,
              astNodeType: 'function',
              functionName: func.name,
              startLine: func.startLine,
              endLine: func.endLine,
              embedding: [], // Placeholder - will be filled later
              metadata: {
                isExported: func.isExported,
                parameters: func.parameters,
                returnType: func.returnType
              }
            });

            allChunks.push(chunk);
          }

          // Create chunks for classes
          for (const cls of classes) {
            const chunkContent = file.content.split('\n').slice(cls.startLine - 1, cls.endLine).join('\n');

            const chunk = this.chunker.createCodeChunk({
              content: chunkContent,
              contentType: 'code' as const,
              language,
              library: packageName,
              version,
              filePath: file.path,
              astNodeType: 'class',
              className: cls.name,
              startLine: cls.startLine,
              endLine: cls.endLine,
              embedding: [], // Placeholder
              metadata: {
                isExported: cls.isExported,
                methods: cls.methods
              }
            });

            allChunks.push(chunk);
          }

        } catch (error) {
          const errorMsg = `Error processing ${file.path}: ${error instanceof Error ? error.message : String(error)}`;
          errors.push(errorMsg);
          // Continue processing other files
        }
      }

      if (allChunks.length === 0) {
        throw new Error('No chunks generated from package files');
      }

      // Step 5: Generate embeddings in batch
      const texts = allChunks.map(chunk => chunk.content);
      const embeddings = await this.retryOperation(
        () => this.embedder.batchEmbed(texts),
        `Embedding ${texts.length} chunks`
      );

      // Step 6: Add embeddings to chunks
      for (let i = 0; i < allChunks.length; i++) {
        allChunks[i].embedding = embeddings[i];
      }

      // Step 7: Store in Qdrant (with batching)
      await this.storeBatched(allChunks);

      chunksIndexed = allChunks.length;
      success = true;

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      errors.push(errorMsg);
      success = false;
    }

    const completedAt = new Date();
    const duration = completedAt.getTime() - startedAt.getTime();

    return {
      packageName,
      version,
      success,
      chunksIndexed,
      errors,
      duration,
      startedAt,
      completedAt
    };
  }

  /**
   * Ensure collection exists (create if not)
   */
  private async ensureCollectionExists(): Promise<void> {
    try {
      await this.qdrant.createCollection(this.config.collectionName, this.config.vectorSize);
    } catch (error) {
      // Collection might already exist, that's fine
      // In production, we'd check if error is "already exists" vs actual error
    }
  }

  /**
   * Retry an operation with exponential backoff
   */
  private async retryOperation<T>(
    operation: () => Promise<T>,
    operationName: string
  ): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt < this.config.maxRetries) {
          // Exponential backoff
          const delay = this.config.retryDelayMs * Math.pow(2, attempt - 1);
          await this.sleep(delay);
        }
      }
    }

    throw new Error(
      `${operationName} failed after ${this.config.maxRetries} attempts: ${lastError?.message}`
    );
  }

  /**
   * Store chunks in batches
   */
  private async storeBatched(chunks: CodeChunk[]): Promise<void> {
    for (let i = 0; i < chunks.length; i += this.config.batchSize) {
      const batch = chunks.slice(i, i + this.config.batchSize);

      await this.retryOperation(
        () => this.qdrant.insertPoints(this.config.collectionName, batch),
        `Storing batch ${Math.floor(i / this.config.batchSize) + 1}`
      );
    }
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
