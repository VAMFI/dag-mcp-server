/**
 * Tests for npm Crawler Service
 *
 * TDD RED phase: Write failing tests first
 * Tests cover: metadata fetching, version listing, tarball download, file extraction
 */

import { test, mock } from 'node:test';
import assert from 'node:assert';
import { NPMCrawlerService } from '../../src/services/npm-crawler.service.js';

test('NPMCrawlerService can be instantiated', () => {
  const service = new NPMCrawlerService();
  assert.ok(service);
  assert.strictEqual(service instanceof NPMCrawlerService, true);
});

test('fetchPackageMetadata() returns package information', async () => {
  const service = new NPMCrawlerService();

  // Mock fetch to avoid actual network call
  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        name: 'express',
        'dist-tags': { latest: '4.18.2' },
        versions: {
          '4.18.2': {
            version: '4.18.2',
            dist: {
              tarball: 'https://registry.npmjs.org/express/-/express-4.18.2.tgz',
            },
            repository: {
              url: 'git+https://github.com/expressjs/express.git',
            },
          },
        },
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const metadata = await service.fetchPackageMetadata('express');

  assert.strictEqual(metadata.name, 'express');
  assert.strictEqual(metadata['dist-tags'].latest, '4.18.2');
  assert.ok(metadata.versions['4.18.2']);
});

test('listVersions() returns array of version strings', async () => {
  const service = new NPMCrawlerService();

  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        name: 'lodash',
        versions: {
          '4.17.20': {},
          '4.17.21': {},
          '5.0.0-beta.1': {},
        },
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const versions = await service.listVersions('lodash');

  assert.ok(Array.isArray(versions));
  assert.strictEqual(versions.length, 3);
  assert.ok(versions.includes('4.17.20'));
  assert.ok(versions.includes('4.17.21'));
  assert.ok(versions.includes('5.0.0-beta.1'));
});

test('downloadTarball() downloads and returns buffer', async () => {
  const service = new NPMCrawlerService();

  const mockBuffer = Buffer.from('fake tarball content');
  let callCount = 0;

  const mockFetch = mock.fn(() => {
    callCount++;
    // First call: fetch metadata
    if (callCount === 1) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          name: 'express',
          versions: {
            '4.18.2': {
              version: '4.18.2',
              dist: {
                tarball: 'https://registry.npmjs.org/express/-/express-4.18.2.tgz',
              },
            },
          },
        }),
      });
    }
    // Second call: download tarball
    return Promise.resolve({
      ok: true,
      arrayBuffer: () => Promise.resolve(mockBuffer.buffer),
    });
  });

  global.fetch = mockFetch as unknown as typeof fetch;

  const buffer = await service.downloadTarball(
    'express',
    '4.18.2'
  );

  assert.ok(buffer instanceof Buffer);
  assert.ok(buffer.length > 0); // Verify we got data back
  assert.strictEqual(callCount, 2); // Verify both calls happened
});

test('extractSourceFiles() extracts TypeScript and JavaScript files', async () => {
  const service = new NPMCrawlerService();

  // Create a mock tarball buffer
  // For this test, we'll mock the extraction process
  const mockTarballBuffer = Buffer.from('fake tarball');

  // Mock the internal extraction (we'll test real extraction in integration tests)
  const files = await service.extractSourceFiles(mockTarballBuffer);

  assert.ok(Array.isArray(files));
  // Real implementation will extract actual files
  // For now, just verify it returns an array
});

test('fetchPackageMetadata() handles 404 errors gracefully', async () => {
  const service = new NPMCrawlerService();

  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  await assert.rejects(
    async () => {
      await service.fetchPackageMetadata('nonexistent-package-xyz-123');
    },
    {
      message: /404|Not Found|not found/i,
    }
  );
});

test('downloadTarball() handles network errors gracefully', async () => {
  const service = new NPMCrawlerService();

  const mockFetch = mock.fn(() =>
    Promise.reject(new Error('Network error'))
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  await assert.rejects(
    async () => {
      await service.downloadTarball('express', '4.18.2');
    },
    {
      message: /Network error|Failed to download/i,
    }
  );
});

test('listVersions() returns empty array for packages with no versions', async () => {
  const service = new NPMCrawlerService();

  const mockFetch = mock.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        name: 'empty-package',
        versions: {},
      }),
    })
  );

  global.fetch = mockFetch as unknown as typeof fetch;

  const versions = await service.listVersions('empty-package');

  assert.ok(Array.isArray(versions));
  assert.strictEqual(versions.length, 0);
});
