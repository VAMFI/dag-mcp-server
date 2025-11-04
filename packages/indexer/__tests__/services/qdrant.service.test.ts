/**
 * Tests for Qdrant Integration Service
 *
 * TDD RED phase: Write failing tests first
 * Tests cover: connection, collection creation, point insertion, hybrid search
 */

import { test, mock } from 'node:test';
import assert from 'node:assert';
import { QdrantService } from '../../src/services/qdrant.service.js';
import type { CodeChunk } from '@vamfi/dag-shared';

test('QdrantService can be instantiated with config', () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  assert.ok(service);
  assert.strictEqual(service instanceof QdrantService, true);
});

test('connect() establishes connection to Qdrant', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  // Mock the client to avoid actual connection
  const mockClient = {
    getCollections: mock.fn(() => Promise.resolve({ collections: [] })),
  };

  // @ts-expect-error - Mocking internal client for testing
  service.client = mockClient;

  const result = await service.connect();

  assert.strictEqual(result, true);
  assert.strictEqual(mockClient.getCollections.mock.calls.length, 1);
});

test('createCollection() creates collection with hybrid search config', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  // Mock the client
  const mockClient = {
    createCollection: mock.fn(() => Promise.resolve({ ok: true })),
  };

  // @ts-expect-error - Mocking internal client
  service.client = mockClient;

  await service.createCollection('test-collection', 1536);

  // Verify createCollection was called
  assert.strictEqual(mockClient.createCollection.mock.calls.length, 1);

  const call = mockClient.createCollection.mock.calls[0];
  assert.strictEqual(call.arguments[0], 'test-collection');

  // Verify it has vector config
  const config = call.arguments[1];
  assert.ok(config.vectors);
  assert.strictEqual(config.vectors.size, 1536);
});

test('insertPoints() inserts batch of code chunks', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const chunks: CodeChunk[] = [
    {
      id: 'chunk-1',
      content: 'function hello() {}',
      contentType: 'code',
      language: 'typescript',
      library: 'test-lib',
      version: '1.0.0',
      embedding: new Array(1536).fill(0.1),
      metadata: {},
      indexedAt: new Date(),
    },
    {
      id: 'chunk-2',
      content: '# Documentation',
      contentType: 'documentation',
      library: 'test-lib',
      version: '1.0.0',
      embedding: new Array(1536).fill(0.2),
      metadata: {},
      indexedAt: new Date(),
    },
  ];

  // Mock the client
  const mockClient = {
    upsert: mock.fn(() => Promise.resolve({ status: 'completed' })),
  };

  // @ts-expect-error - Mocking internal client
  service.client = mockClient;

  await service.insertPoints('test-collection', chunks);

  // Verify upsert was called
  assert.strictEqual(mockClient.upsert.mock.calls.length, 1);

  const call = mockClient.upsert.mock.calls[0];
  assert.strictEqual(call.arguments[0], 'test-collection');

  const points = call.arguments[1].points;
  assert.strictEqual(points.length, 2);
  assert.strictEqual(points[0].id, 'chunk-1');
  assert.strictEqual(points[1].id, 'chunk-2');
});

test('hybridSearch() combines vector and keyword search', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  // Mock the client
  const mockClient = {
    query: mock.fn(() => Promise.resolve({
      points: [
        {
          id: 'chunk-1',
          score: 0.95,
          payload: {
            content: 'function hello() {}',
            library: 'test-lib',
            version: '1.0.0',
          },
        },
      ],
    })),
  };

  // @ts-expect-error - Mocking internal client
  service.client = mockClient;

  const results = await service.hybridSearch(
    'test-collection',
    'authentication function',
    new Array(1536).fill(0.5),
    {
      library: 'test-lib',
      limit: 10,
    }
  );

  // Verify query was called
  assert.strictEqual(mockClient.query.mock.calls.length, 1);

  // Verify results structure
  assert.ok(Array.isArray(results));
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].id, 'chunk-1');
  assert.strictEqual(results[0].score, 0.95);
});

test('hybridSearch() applies filters correctly', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const mockClient = {
    query: mock.fn(() => Promise.resolve({ points: [] })),
  };

  // @ts-expect-error - Mocking internal client
  service.client = mockClient;

  await service.hybridSearch(
    'test-collection',
    'JWT token',
    new Array(1536).fill(0.5),
    {
      library: 'express',
      version: '4.18.2',
      contentType: 'code',
      language: 'typescript',
      limit: 5,
    }
  );

  const call = mockClient.query.mock.calls[0];
  const queryArgs = call.arguments[1];
  const filter = queryArgs.query.filter;

  // Verify filters were applied
  assert.ok(filter);
  assert.ok(filter.must);

  // Check that library, version, contentType, language filters are present
  const must = filter.must;
  assert.ok(must.some((f: unknown) => {
    const match = f as { key: string; match?: { value: string } };
    return match.key === 'library' && match.match?.value === 'express';
  }));
});

test('hybridSearch() handles empty results gracefully', async () => {
  const service = new QdrantService({
    url: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const mockClient = {
    query: mock.fn(() => Promise.resolve({ points: [] })),
  };

  // @ts-expect-error - Mocking internal client
  service.client = mockClient;

  const results = await service.hybridSearch(
    'test-collection',
    'nonexistent query',
    new Array(1536).fill(0.1),
    {}
  );

  assert.ok(Array.isArray(results));
  assert.strictEqual(results.length, 0);
});
