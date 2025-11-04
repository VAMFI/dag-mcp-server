import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ToolProvider } from '../src/tools.js';
import { QdrantService, EmbedderService } from '@vamfi/dag-indexer';

describe('ToolProvider', () => {
  let provider: ToolProvider;
  let mockQdrant: QdrantService;
  let mockEmbedder: EmbedderService;

  beforeEach(() => {
    // Mock Qdrant service
    mockQdrant = {
      hybridSearch: async (collectionName: string, queryText: string, queryVector: number[], filters: any) => {
        // Simulate search results based on query
        if (queryText.includes('createServer') || queryText.includes('create') || queryText.includes('express') || queryText.includes('server')) {
          return [
            {
              id: 'test-1',
              score: 0.95,
              payload: {
                content: 'export function createServer(options: ServerOptions): Server',
                library: 'express',
                version: '4.18.2',
                functionName: 'createServer',
                astNodeType: 'function'
              }
            }
          ];
        }
        return [];
      }
    } as any;

    // Mock Embedder service
    mockEmbedder = {
      generateEmbedding: async (text: string) => {
        return new Array(1024).fill(0.1);
      }
    } as any;

    provider = new ToolProvider(mockQdrant, mockEmbedder);
  });

  it('should list all available tools', () => {
    const tools = provider.listTools();

    assert.strictEqual(tools.length, 3);
    assert.ok(tools.find(t => t.name === 'search_library'));
    assert.ok(tools.find(t => t.name === 'validate_api'));
    assert.ok(tools.find(t => t.name === 'compare_versions'));
  });

  it('should have correct tool schemas', () => {
    const tools = provider.listTools();

    const searchTool = tools.find(t => t.name === 'search_library');
    assert.ok(searchTool);
    assert.ok(searchTool.inputSchema);
    assert.strictEqual(searchTool.inputSchema.type, 'object');
    assert.ok(searchTool.inputSchema.properties);
  });

  it('should search library with semantic search', async () => {
    const result = await provider.callTool('search_library', {
      query: 'how to create an express server',
      library: 'express',
      limit: 5
    });

    assert.ok(result);
    assert.ok(Array.isArray(result.results));
    assert.ok(result.results.length > 0);
    assert.ok(result.results[0].content);
    assert.ok(result.results[0].score);
    assert.ok(result.results[0].metadata);
  });

  it('should validate API usage', async () => {
    const result = await provider.callTool('validate_api', {
      library: 'express',
      apiCall: 'createServer({ port: 3000 })',
      version: '4.18.2'
    });

    assert.ok(result);
    assert.strictEqual(typeof result.valid, 'boolean');
    assert.ok(result.explanation);

    if (!result.valid) {
      assert.ok(result.suggestions);
    }
  });

  it('should compare library versions', async () => {
    const result = await provider.callTool('compare_versions', {
      library: 'express',
      version1: '4.17.0',
      version2: '4.18.2'
    });

    assert.ok(result);
    assert.strictEqual(result.library, 'express');
    assert.strictEqual(result.version1, '4.17.0');
    assert.strictEqual(result.version2, '4.18.2');
    assert.ok(result.differences);
  });

  it('should handle search with filters', async () => {
    const result = await provider.callTool('search_library', {
      query: 'router middleware',
      library: 'express',
      version: '4.18.2',
      limit: 10
    });

    assert.ok(result);
    assert.ok(Array.isArray(result.results));
  });

  it('should reject invalid tool names', async () => {
    await assert.rejects(
      async () => {
        await provider.callTool('invalid_tool', {});
      },
      {
        message: /Unknown tool/
      }
    );
  });

  it('should validate tool arguments', async () => {
    await assert.rejects(
      async () => {
        await provider.callTool('search_library', {
          // Missing required 'query' field
          library: 'express'
        });
      },
      {
        message: /Missing required parameter/
      }
    );
  });

  it('should handle search with no results', async () => {
    const emptyQdrant = {
      hybridSearch: async () => []
    } as any;

    const emptyProvider = new ToolProvider(emptyQdrant, mockEmbedder);

    const result = await emptyProvider.callTool('search_library', {
      query: 'nonexistent function',
      library: 'express'
    });

    assert.ok(result);
    assert.strictEqual(result.results.length, 0);
  });

  it('should respect search limit parameter', async () => {
    const result = await provider.callTool('search_library', {
      query: 'middleware',
      library: 'express',
      limit: 3
    });

    assert.ok(result);
    assert.ok(result.results.length <= 3);
  });

  it('should complete within 2 second latency requirement (Quality Gate)', async () => {
    const startTime = Date.now();

    await provider.callTool('search_library', {
      query: 'express server',
      library: 'express'
    });

    const duration = Date.now() - startTime;

    assert.ok(duration < 2000, `Search took ${duration}ms, expected < 2000ms`);
  });
});
