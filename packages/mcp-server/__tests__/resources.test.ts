import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ResourceProvider } from '../src/resources.js';
import { QdrantService } from '@vamfi/dag-indexer';

describe('ResourceProvider', () => {
  let provider: ResourceProvider;
  let mockQdrant: QdrantService;

  beforeEach(() => {
    // Mock Qdrant service
    mockQdrant = {
      hybridSearch: async (collectionName: string, queryText: string, queryVector: number[], filters: any) => {
        // Return mock search results
        return [
          {
            id: 'test-id-1',
            score: 0.95,
            payload: {
              content: 'export function createServer(options: ServerOptions): Server',
              library: 'express',
              version: '4.18.2',
              filePath: 'lib/express.d.ts',
              language: 'typescript',
              contentType: 'code',
              astNodeType: 'function',
              functionName: 'createServer'
            }
          },
          {
            id: 'test-id-2',
            score: 0.88,
            payload: {
              content: 'interface ServerOptions { port?: number; host?: string; }',
              library: 'express',
              version: '4.18.2',
              filePath: 'lib/express.d.ts',
              language: 'typescript',
              contentType: 'code',
              astNodeType: 'interface'
            }
          }
        ];
      }
    } as any;

    provider = new ResourceProvider(mockQdrant);
  });

  it('should list all available resources', () => {
    const resources = provider.listResources();

    assert.strictEqual(resources.length, 3);
    assert.ok(resources.find(r => r.uri === 'dag://library-docs/{library}/{version}'));
    assert.ok(resources.find(r => r.uri === 'dag://api-signature/{library}/{function}'));
    assert.ok(resources.find(r => r.uri === 'dag://library-versions/{library}'));
  });

  it('should get library documentation resource', async () => {
    const result = await provider.getResource('dag://library-docs/express/4.18.2');

    assert.ok(result);
    assert.strictEqual(result.uri, 'dag://library-docs/express/4.18.2');
    assert.strictEqual(result.mimeType, 'text/markdown');
    assert.ok(result.text);
    assert.ok(result.text.includes('express'));
    assert.ok(result.text.includes('4.18.2'));
  });

  it('should get API signature resource', async () => {
    const result = await provider.getResource('dag://api-signature/express/createServer');

    assert.ok(result);
    assert.strictEqual(result.uri, 'dag://api-signature/express/createServer');
    assert.strictEqual(result.mimeType, 'text/markdown');
    assert.ok(result.text);
    assert.ok(result.text.includes('createServer'));
    assert.ok(result.text.includes('ServerOptions'));
  });

  it('should handle resource not found gracefully', async () => {
    const emptyQdrant = {
      hybridSearch: async () => []
    } as any;

    const emptyProvider = new ResourceProvider(emptyQdrant);

    const result = await emptyProvider.getResource('dag://library-docs/nonexistent/1.0.0');

    assert.ok(result);
    assert.ok(result.text.includes('No documentation found'));
  });

  it('should parse library-docs URI correctly', async () => {
    const result = await provider.getResource('dag://library-docs/lodash/4.17.21');

    assert.ok(result);
    assert.ok(result.uri.includes('lodash'));
    assert.ok(result.uri.includes('4.17.21'));
  });

  it('should parse api-signature URI correctly', async () => {
    const result = await provider.getResource('dag://api-signature/express/Router');

    assert.ok(result);
    assert.ok(result.uri.includes('express'));
    assert.ok(result.uri.includes('Router'));
  });

  it('should reject invalid URI schemes', async () => {
    await assert.rejects(
      async () => {
        await provider.getResource('http://invalid/uri');
      },
      {
        message: /Invalid resource URI scheme/
      }
    );
  });

  it('should reject malformed URIs', async () => {
    await assert.rejects(
      async () => {
        await provider.getResource('dag://library-docs/missing-version');
      },
      {
        message: /Invalid resource URI format/
      }
    );
  });

  it('should format library documentation as markdown', async () => {
    const result = await provider.getResource('dag://library-docs/express/4.18.2');

    assert.ok(result.text.includes('#')); // Markdown header
    assert.ok(result.text.includes('```')); // Code block
  });

  it('should format API signatures as markdown', async () => {
    const result = await provider.getResource('dag://api-signature/express/createServer');

    assert.ok(result.text.includes('#')); // Markdown header
    assert.ok(result.text.includes('```typescript')); // TypeScript code block
  });
});
