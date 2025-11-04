/**
 * Tests for shared type definitions
 *
 * These tests verify that types can be imported correctly
 * and used in basic scenarios.
 */

import { test } from 'node:test';
import assert from 'node:assert';
import type {
  CodeChunk,
  LibraryVersion,
  SearchOptions,
  ValidationResult,
  VersionComparison,
} from '../src/index.js';

test('CodeChunk type can be used to create valid objects', () => {
  const chunk: CodeChunk = {
    id: 'test-chunk-1',
    content: 'function hello() { return "world"; }',
    contentType: 'code',
    language: 'typescript',
    library: 'test-lib',
    version: '1.0.0',
    filePath: 'src/hello.ts',
    astNodeType: 'function',
    functionName: 'hello',
    startLine: 1,
    endLine: 3,
    embedding: [0.1, 0.2, 0.3],
    metadata: { exported: true },
    indexedAt: new Date('2025-01-01'),
  };

  assert.strictEqual(chunk.id, 'test-chunk-1');
  assert.strictEqual(chunk.contentType, 'code');
  assert.strictEqual(chunk.language, 'typescript');
  assert.strictEqual(chunk.library, 'test-lib');
  assert.strictEqual(chunk.version, '1.0.0');
  assert.strictEqual(chunk.functionName, 'hello');
  assert.strictEqual(chunk.embedding.length, 3);
});

test('LibraryVersion type can be used to create valid objects', () => {
  const version: LibraryVersion = {
    library: 'express',
    version: '4.18.2',
    releaseDate: new Date('2023-10-10'),
    isStable: true,
    isDeprecated: false,
    downloadUrl: 'https://registry.npmjs.org/express/-/express-4.18.2.tgz',
    repositoryUrl: 'https://github.com/expressjs/express',
    metadata: { license: 'MIT' },
  };

  assert.strictEqual(version.library, 'express');
  assert.strictEqual(version.version, '4.18.2');
  assert.strictEqual(version.isStable, true);
  assert.strictEqual(version.isDeprecated, false);
});

test('SearchOptions type can be used with optional fields', () => {
  const options1: SearchOptions = {
    query: 'authentication middleware',
  };

  const options2: SearchOptions = {
    query: 'JWT validation',
    library: 'express',
    version: '4.18.2',
    contentType: 'code',
    language: 'typescript',
    limit: 10,
    minScore: 0.7,
    vectorWeight: 0.8,
    keywordWeight: 0.2,
  };

  assert.strictEqual(options1.query, 'authentication middleware');
  assert.strictEqual(options2.library, 'express');
  assert.strictEqual(options2.limit, 10);
  assert.strictEqual(options2.vectorWeight, 0.8);
});

test('ValidationResult type can represent valid and invalid results', () => {
  const validResult: ValidationResult = {
    isValid: true,
    library: 'express',
    version: '4.18.2',
    apiName: 'Router',
    isDeprecated: false,
    signature: 'class Router extends EventEmitter',
  };

  const invalidResult: ValidationResult = {
    isValid: false,
    library: 'express',
    version: '3.0.0',
    apiName: 'bodyParser',
    isDeprecated: true,
    deprecationMessage: 'bodyParser is deprecated, use express.json() instead',
    suggestedAlternative: 'express.json()',
    errorMessage: 'API not found in this version',
  };

  assert.strictEqual(validResult.isValid, true);
  assert.strictEqual(validResult.isDeprecated, false);
  assert.strictEqual(invalidResult.isValid, false);
  assert.strictEqual(invalidResult.isDeprecated, true);
});

test('VersionComparison type can represent differences between versions', () => {
  const comparison: VersionComparison = {
    library: 'express',
    version1: '4.17.0',
    version2: '5.0.0',
    addedApis: ['express.json()', 'express.urlencoded()'],
    removedApis: ['bodyParser.json()', 'bodyParser.urlencoded()'],
    changedApis: ['app.listen()'],
    deprecatedApis: ['app.del()'],
    breakingChanges: ['Removed support for Node.js < 18'],
  };

  assert.strictEqual(comparison.library, 'express');
  assert.strictEqual(comparison.version1, '4.17.0');
  assert.strictEqual(comparison.version2, '5.0.0');
  assert.strictEqual(comparison.addedApis.length, 2);
  assert.strictEqual(comparison.removedApis.length, 2);
  assert.strictEqual(comparison.breakingChanges.length, 1);
});

test('Types can be imported from barrel export', async () => {
  // This test verifies that the barrel export (index.ts) works correctly
  const module = await import('../src/index.js');

  // Check that types are exported (TypeScript will verify this at compile time)
  // At runtime, we just verify the module loaded successfully
  assert.ok(module);
});
