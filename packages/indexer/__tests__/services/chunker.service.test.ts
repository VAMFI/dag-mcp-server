/**
 * Tests for Semantic Chunker Service
 *
 * TDD RED phase: Write failing tests first
 * Tests cover: documentation chunking, code chunking, metadata generation
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { ChunkerService } from '../../src/services/chunker.service.js';
import { ASTParserService } from '../../src/services/ast-parser.service.js';

const sampleMarkdown = `
# API Documentation

This is the main documentation for our API.

## Authentication

You need an API key to authenticate.

### Getting an API Key

Visit the dashboard to get your key.

## Endpoints

### GET /users

Returns a list of users.

### POST /users

Creates a new user.
`;

const sampleTypeScriptCode = `
export function authenticate(apiKey: string): boolean {
  return apiKey.length > 0;
}

export class UserService {
  async getUsers(): Promise<User[]> {
    return [];
  }

  async createUser(data: CreateUserInput): Promise<User> {
    return { id: 1, ...data };
  }
}
`;

test('ChunkerService can be instantiated', () => {
  const service = new ChunkerService();
  assert.ok(service);
  assert.strictEqual(service instanceof ChunkerService, true);
});

test('chunkDocumentation() splits markdown by headers', () => {
  const service = new ChunkerService();

  const chunks = service.chunkDocumentation(sampleMarkdown);

  assert.ok(Array.isArray(chunks));
  assert.ok(chunks.length >= 3); // Main, Authentication, Endpoints sections

  // Check that chunks have content
  chunks.forEach((chunk) => {
    assert.ok(chunk.content.length > 0);
  });

  // Check that some chunks have headers
  const chunksWithHeaders = chunks.filter((c) => c.header);
  assert.ok(chunksWithHeaders.length > 0);
});

test('chunkDocumentation() preserves header hierarchy', () => {
  const service = new ChunkerService();

  const chunks = service.chunkDocumentation(sampleMarkdown);

  // Find authentication section
  const authChunk = chunks.find((c) => c.header?.includes('Authentication'));
  assert.ok(authChunk);

  // Find API key subsection
  const apiKeyChunk = chunks.find((c) => c.header?.includes('Getting an API Key'));
  assert.ok(apiKeyChunk);

  // Verify hierarchy
  assert.ok(authChunk.level && authChunk.level < (apiKeyChunk.level || 0));
});

test('chunkCode() splits code by functions', async () => {
  const service = new ChunkerService();
  const parser = new ASTParserService();

  const ast = await parser.parseFile(sampleTypeScriptCode, 'typescript');
  const chunks = service.chunkCode(ast, 'src/auth.ts');

  assert.ok(Array.isArray(chunks));
  assert.ok(chunks.length >= 1); // At least authenticate function

  // Find authenticate function chunk
  const authChunk = chunks.find((c) => c.name?.includes('authenticate'));
  assert.ok(authChunk);
  assert.ok(authChunk.content.includes('authenticate'));
  assert.strictEqual(authChunk.astNodeType, 'function');
});

test('chunkCode() splits code by classes', async () => {
  const service = new ChunkerService();
  const parser = new ASTParserService();

  const ast = await parser.parseFile(sampleTypeScriptCode, 'typescript');
  const chunks = service.chunkCode(ast, 'src/users.ts');

  assert.ok(Array.isArray(chunks));

  // Find UserService class chunk
  const classChunk = chunks.find((c) => c.name?.includes('UserService'));
  assert.ok(classChunk);
  assert.ok(classChunk.content.includes('UserService'));
  assert.strictEqual(classChunk.astNodeType, 'class');
});

test('createCodeChunk() generates complete metadata', () => {
  const service = new ChunkerService();

  const chunk = service.createCodeChunk({
    content: 'function test() { return 42; }',
    contentType: 'code',
    language: 'typescript',
    library: 'test-lib',
    version: '1.0.0',
    filePath: 'src/test.ts',
    astNodeType: 'function',
    functionName: 'test',
    startLine: 1,
    endLine: 3,
    embedding: new Array(1536).fill(0.1),
    metadata: { exported: true },
  });

  assert.ok(chunk);
  assert.ok(chunk.id); // Should generate UUID
  assert.strictEqual(chunk.library, 'test-lib');
  assert.strictEqual(chunk.version, '1.0.0');
  assert.strictEqual(chunk.contentType, 'code');
  assert.strictEqual(chunk.functionName, 'test');
  assert.ok(chunk.indexedAt instanceof Date);
});

test('chunkDocumentation() handles empty markdown', () => {
  const service = new ChunkerService();

  const chunks = service.chunkDocumentation('');

  assert.ok(Array.isArray(chunks));
  assert.strictEqual(chunks.length, 0);
});

test('chunkCode() handles code without functions or classes', async () => {
  const service = new ChunkerService();
  const parser = new ASTParserService();

  const simpleCode = `
const x = 10;
const y = 20;
`;

  const ast = await parser.parseFile(simpleCode, 'typescript');
  const chunks = service.chunkCode(ast, 'src/constants.ts');

  assert.ok(Array.isArray(chunks));
  // May return empty or a single chunk for the whole file
  // Behavior depends on implementation strategy
});

test('chunkDocumentation() preserves code blocks in markdown', () => {
  const service = new ChunkerService();

  const markdownWithCode = `
# Example

Here's how to use it:

\`\`\`typescript
function example() {
  return 'hello';
}
\`\`\`
`;

  const chunks = service.chunkDocumentation(markdownWithCode);

  assert.ok(Array.isArray(chunks));
  assert.ok(chunks.length > 0);

  // Find chunk with the Example header
  const exampleChunk = chunks.find((c) => c.header?.includes('Example'));
  assert.ok(exampleChunk);
  assert.ok(exampleChunk.content.includes('```typescript'));
  assert.ok(exampleChunk.content.includes('function example'));
});
