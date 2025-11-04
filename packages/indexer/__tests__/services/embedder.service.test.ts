/**
 * Tests for Embedding Generator Service
 *
 * TDD RED phase: Write failing tests first
 * Tests cover: embedding generation, batch processing, rate limiting
 */

import { test, mock } from 'node:test';
import assert from 'node:assert';
import { EmbedderService } from '../../src/services/embedder.service.js';

test('EmbedderService can be instantiated with config', () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  assert.ok(service);
  assert.strictEqual(service instanceof EmbedderService, true);
});

test('generateEmbedding() returns embedding vector', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  // Mock the Qdrant embedding endpoint
  const mockEmbedding = new Array(1536).fill(0.1);
  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        result: {
          embeddings: [mockEmbedding],
        },
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const embedding = await service.generateEmbedding('test text');

  assert.ok(Array.isArray(embedding));
  assert.strictEqual(embedding.length, 1536);
  assert.strictEqual(mockFetch.mock.calls.length, 1);
});

test('batchEmbed() generates embeddings for multiple texts', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const texts = ['text 1', 'text 2', 'text 3'];
  const mockEmbeddings = texts.map(() => new Array(1536).fill(0.1));

  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        result: {
          embeddings: mockEmbeddings,
        },
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const embeddings = await service.batchEmbed(texts);

  assert.ok(Array.isArray(embeddings));
  assert.strictEqual(embeddings.length, 3);
  assert.strictEqual(embeddings[0].length, 1536);
  assert.strictEqual(mockFetch.mock.calls.length, 1); // Should be one batch call
});

test('generateEmbedding() handles errors gracefully', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  await assert.rejects(
    async () => {
      await service.generateEmbedding('test text');
    },
    {
      message: /Failed to generate embedding|500/i,
    }
  );
});

test('batchEmbed() handles rate limiting with retry', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  let callCount = 0;
  const mockEmbedding = new Array(1536).fill(0.1);

  const mockFetch = mock.fn(() => {
    callCount++;
    // First call: rate limit error
    if (callCount === 1) {
      return Promise.resolve({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
      });
    }
    // Second call: success
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        result: {
          embeddings: [mockEmbedding],
        },
      }),
    });
  });

  global.fetch = mockFetch as unknown as typeof fetch;

  const embeddings = await service.batchEmbed(['test text']);

  assert.ok(Array.isArray(embeddings));
  assert.strictEqual(embeddings.length, 1);
  assert.strictEqual(callCount, 2); // Verify retry happened
});

test('batchEmbed() returns empty array for empty input', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const embeddings = await service.batchEmbed([]);

  assert.ok(Array.isArray(embeddings));
  assert.strictEqual(embeddings.length, 0);
});

test('generateEmbedding() trims whitespace from input', async () => {
  const service = new EmbedderService({
    qdrantUrl: 'http://localhost:6333',
    apiKey: 'test-key',
  });

  const mockEmbedding = new Array(1536).fill(0.1);
  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        result: {
          embeddings: [mockEmbedding],
        },
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const embedding = await service.generateEmbedding('  test text  ');

  assert.ok(Array.isArray(embedding));

  // Verify the request was made with trimmed text
  const call = mockFetch.mock.calls[0];
  const requestBody = JSON.parse(call.arguments[1].body);
  assert.strictEqual(requestBody.texts[0], 'test text');
});
