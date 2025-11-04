# 🏗️ DAG MCP Server - Implementation Plan

## Executive Summary

**Goal**: Build the first multi-ecosystem, version-aware, AST-informed, validation-enabled MCP server for reducing AI code hallucinations by 30%+

**Approach**: Test-Driven Development (TDD) with 12 surgical, reversible steps

**Duration**: ~60-80 minutes (estimated)

**Tech Stack** (finalized from ResearchPacks):
- MCP: @modelcontextprotocol/sdk 1.21.0
- Vector DB: Qdrant 1.15.1 (hybrid search with RRF)
- Embeddings: Voyage AI voyage-code-3 (1024 dimensions)
- AST: tree-sitter 0.25.0
- Registry: npm REST API
- Monorepo: npm workspaces + TypeScript project references

---

## 📁 Project Structure

```
dag-mcp-server/
├── package.json                    # Root workspace config
├── tsconfig.json                   # Root TypeScript references
├── tsconfig.base.json              # Shared compiler options
├── .gitignore
├── LICENSE                         # MIT
├── README.md
├── .mcp.json                       # Claude Code configuration
├── packages/
│   ├── server/                     # MCP server package
│   │   ├── package.json            # @dag/server
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts            # Server entry point + StdioTransport
│   │   │   ├── resources.ts        # Resource handlers (3 resources)
│   │   │   ├── tools.ts            # Tool handlers (3 tools)
│   │   │   ├── prompts.ts          # Prompt handlers (3 prompts)
│   │   │   └── config.ts           # Server configuration
│   │   ├── dist/                   # Compiled output
│   │   └── README.md
│   ├── indexer/                    # Indexing pipeline package
│   │   ├── package.json            # @dag/indexer
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── orchestrator.ts     # Main pipeline coordinator
│   │   │   ├── services/
│   │   │   │   ├── qdrant.service.ts        # Vector DB operations
│   │   │   │   ├── embeddings.service.ts    # Voyage AI wrapper
│   │   │   │   ├── ast-parser.service.ts    # tree-sitter wrapper
│   │   │   │   ├── npm-crawler.service.ts   # Registry fetching
│   │   │   │   └── chunker.service.ts       # Semantic chunking
│   │   │   ├── utils/
│   │   │   │   ├── retry.util.ts            # Exponential backoff
│   │   │   │   └── hash.util.ts             # SHA-256 for dedup
│   │   │   └── config.ts
│   │   ├── dist/
│   │   └── README.md
│   ├── shared/                     # Shared types & utilities
│   │   ├── package.json            # @dag/shared
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── types/
│   │   │   │   ├── code-chunk.ts            # CodeChunk interface
│   │   │   │   ├── library.ts               # Library metadata
│   │   │   │   └── index.ts                 # Barrel export
│   │   │   ├── utils/
│   │   │   │   ├── logger.ts                # stderr-only logging
│   │   │   │   └── config.ts                # Environment variables
│   │   │   └── index.ts
│   │   ├── dist/
│   │   └── README.md
│   └── cli/                        # Command-line tool
│       ├── package.json            # @dag/cli
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts            # CLI entry point
│       │   ├── commands/
│       │   │   ├── index.ts        # Index command (start indexing)
│       │   │   ├── search.ts       # Search command (test queries)
│       │   │   └── manage.ts       # Manage command (list, delete)
│       │   └── bin/
│       │       └── dag.ts          # Shebang executable
│       ├── dist/
│       └── README.md
├── docker/
│   └── docker-compose.yml          # Qdrant + Redis (optional)
├── docs/
│   ├── setup.md                    # Setup instructions
│   ├── architecture.md             # Architecture overview
│   └── api.md                      # MCP primitives documentation
├── examples/
│   ├── claude-code.mcp.json        # Claude Code config
│   └── cursor.mcp.json             # Cursor config
└── tests/
    └── integration/
        └── e2e.test.ts             # End-to-end test
```

---

## 🧩 Data Models

### CodeChunk (Primary Entity)

**Location**: `packages/shared/src/types/code-chunk.ts`

```typescript
export interface CodeChunk {
  // Identity
  id: string;                       // UUID v4
  contentHash: string;              // SHA-256 of content (for deduplication)

  // Library Metadata
  library: string;                  // Package name (e.g., "redis")
  ecosystem: string;                // "npm" (future: "pypi", "cargo", "pub")
  version: string;                  // Semver (e.g., "5.0.0")

  // Content
  type: "docs" | "code" | "example" | "signature";
  content: string;                  // Actual text content
  language: string;                 // "javascript", "typescript", "markdown"

  // Vector Search
  embedding: number[];              // 1024-dim from voyage-code-3

  // AST Information (optional, for code chunks)
  ast?: {
    type: string;                   // "function_declaration", "class_declaration"
    name: string;                   // API name (e.g., "createClient")
    parameters?: string[];          // Parameter names
    signature?: string;             // Full signature
  };

  // File Metadata
  metadata: {
    filePath: string;               // Relative path in package
    startLine: number;              // Start line in source file
    endLine: number;                // End line in source file
    apiName?: string;               // Primary API name (if applicable)
    deprecated?: boolean;           // Deprecation status
    addedIn?: string;               // Version added (e.g., "4.0.0")
    removedIn?: string;             // Version removed (if deprecated)
    sourceUrl?: string;             // Link to GitHub/npm
  };

  // Indexing Metadata
  indexedAt: string;                // ISO 8601 timestamp
  qualityScore?: number;            // 0-1 confidence score
}
```

### LibraryMetadata

**Location**: `packages/shared/src/types/library.ts`

```typescript
export interface LibraryMetadata {
  name: string;                     // Package name
  ecosystem: string;                // "npm"
  versions: string[];               // All indexed versions (sorted semver)
  latestVersion: string;            // Latest stable version
  description: string;              // Package description
  homepage?: string;                // Homepage URL
  repository?: string;              // Git repository URL
  totalChunks: number;              // Total chunks indexed
  lastIndexed: string;              // ISO 8601 timestamp
}
```

### QdrantCollectionSchema

**Location**: `packages/indexer/src/services/qdrant.service.ts`

```typescript
// Collection name: "code_chunks"
// Vector config:
{
  vectors: {
    dense_vector: {
      size: 1024,              // voyage-code-3 default
      distance: "Cosine"
    }
  },
  sparse_vectors: {
    bm25_sparse_vector: {
      modifier: "idf"          // Inverse Document Frequency
    }
  }
}

// Payload schema (stored as JSON in Qdrant):
// - All fields from CodeChunk except `embedding` (stored as vector)
```

---

## 🔢 Implementation Steps (12 Total)

### Step 1: Repository Scaffolding (5 minutes)

**Goal**: Initialize monorepo structure with workspaces and TypeScript project references

**Files to Create**:
- `package.json` (root workspace)
- `tsconfig.json` (root references)
- `tsconfig.base.json` (shared config)
- `.gitignore`
- `LICENSE` (MIT)

**Commands**:
```bash
mkdir dag-mcp-server && cd dag-mcp-server
npm init -y
mkdir -p packages/{server,indexer,shared,cli}/src
mkdir -p docker docs examples tests/integration
```

**Root package.json**:
```json
{
  "name": "dag-mcp-server",
  "version": "1.0.0",
  "private": true,
  "workspaces": [
    "packages/server",
    "packages/indexer",
    "packages/shared",
    "packages/cli"
  ],
  "scripts": {
    "build": "tsc --build",
    "build:watch": "tsc --build --watch",
    "clean": "tsc --build --clean",
    "test": "npm run test --workspaces"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "@types/node": "^20.10.0"
  },
  "engines": {
    "node": ">=20.0.0",
    "npm": ">=10.0.0"
  }
}
```

**Tests (TDD)**:
- No tests for scaffolding (structural only)

**Success Criteria**:
- ✅ All directories created
- ✅ `npm install` succeeds
- ✅ `npm run build` runs (even with empty packages)

**Rollback**:
```bash
rm -rf dag-mcp-server
```

---

### Step 2: Shared Package - Types & Interfaces (10 minutes)

**Goal**: Define all shared types used across packages

**Files to Create**:
- `packages/shared/package.json`
- `packages/shared/tsconfig.json`
- `packages/shared/src/types/code-chunk.ts`
- `packages/shared/src/types/library.ts`
- `packages/shared/src/types/index.ts`
- `packages/shared/src/utils/logger.ts`
- `packages/shared/src/utils/config.ts`
- `packages/shared/src/index.ts`

**Key Implementation**:

**`code-chunk.ts`**: Full CodeChunk interface (see Data Models above)

**`logger.ts`**:
```typescript
// MCP servers use stdio, so must log to stderr
export const logger = {
  info: (...args: any[]) => console.error('[INFO]', ...args),
  error: (...args: any[]) => console.error('[ERROR]', ...args),
  warn: (...args: any[]) => console.error('[WARN]', ...args),
  debug: (...args: any[]) => console.error('[DEBUG]', ...args),
};
```

**`config.ts`**:
```typescript
import * as dotenv from 'dotenv';
dotenv.config();

export const config = {
  qdrant: {
    url: process.env.QDRANT_URL || 'http://127.0.0.1:6333',
    apiKey: process.env.QDRANT_API_KEY,
  },
  voyage: {
    apiKey: process.env.VOYAGE_API_KEY || '',
  },
  npm: {
    registryUrl: process.env.NPM_REGISTRY_URL || 'https://registry.npmjs.org',
  },
};
```

**Tests (TDD)**:
```typescript
// packages/shared/src/types/code-chunk.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert';
import type { CodeChunk } from './code-chunk';

describe('CodeChunk', () => {
  it('should have required fields', () => {
    const chunk: CodeChunk = {
      id: 'abc123',
      contentHash: 'hash',
      library: 'redis',
      ecosystem: 'npm',
      version: '5.0.0',
      type: 'code',
      content: 'const x = 1;',
      language: 'typescript',
      embedding: new Array(1024).fill(0),
      metadata: {
        filePath: 'src/index.ts',
        startLine: 1,
        endLine: 1,
      },
      indexedAt: new Date().toISOString(),
    };

    assert.strictEqual(chunk.library, 'redis');
  });
});
```

**Success Criteria**:
- ✅ All TypeScript compiles without errors
- ✅ Types exported correctly
- ✅ Logger writes to stderr
- ✅ Tests pass

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 3: Qdrant Service (15 minutes)

**Goal**: Integrate Qdrant vector database with hybrid search support

**Files to Create**:
- `packages/indexer/src/services/qdrant.service.ts`
- `packages/indexer/src/services/qdrant.service.test.ts`

**Key APIs**:
```typescript
export class QdrantService {
  private client: QdrantClient;

  constructor(url: string, apiKey?: string);

  async createCollection(): Promise<void>;
  async upsertChunks(chunks: CodeChunk[]): Promise<void>;
  async hybridSearch(params: SearchParams): Promise<SearchResult[]>;
  async deleteChunks(filter: Filter): Promise<void>;
  async getCollectionInfo(): Promise<CollectionInfo>;
}

interface SearchParams {
  query: string;
  library?: string;
  version?: string;
  limit?: number;
}

interface SearchResult {
  chunk: CodeChunk;
  score: number;
}
```

**Implementation Details**:
- Use abbreviated metadata format (`Accept: application/vnd.npm.install-v1+json`)
- Batch upserts (100-1000 points per request)
- RRF fusion for hybrid search
- Error handling with retry logic (3 attempts, exponential backoff)

**Tests (TDD)**:
- Write tests FIRST (before implementation)
- Mock Qdrant client responses
- Test: createCollection, upsertChunks (single + batch), hybridSearch, deleteChunks
- Test error scenarios (connection failure, invalid data)

**Success Criteria**:
- ✅ Collection created with correct schema
- ✅ Chunks upserted successfully
- ✅ Hybrid search returns results ranked by RRF
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 4: npm Crawler Service (12 minutes)

**Goal**: Fetch package metadata and download/extract tarballs

**Files to Create**:
- `packages/indexer/src/services/npm-crawler.service.ts`
- `packages/indexer/src/services/npm-crawler.service.test.ts`

**Key APIs**:
```typescript
export class NpmCrawlerService {
  async getPackageMetadata(packageName: string): Promise<PackageMetadata>;
  async getLatestVersion(packageName: string): Promise<string>;
  async getAllVersions(packageName: string): Promise<string[]>;
  async downloadTarball(tarballUrl: string, outputPath: string): Promise<void>;
  async extractTarball(tarballPath: string, extractTo: string): Promise<void>;
  async getPackageFiles(extractedPath: string): Promise<string[]>;
}
```

**Implementation Details**:
- Use `fetch()` with abbreviated format header
- Handle scoped packages (`encodeURIComponent("@types/node")`)
- Stream tarball downloads (don't load entire file in memory)
- Extract with `tar` package (`strip: 1` to remove `package/` prefix)
- Filter files: only `.js`, `.ts`, `.md` (exclude tests, build artifacts)

**Tests (TDD)**:
- Mock npm registry responses
- Test: getPackageMetadata, downloadTarball, extractTarball
- Test scoped packages (@types/node)
- Test 404 handling (package not found)

**Success Criteria**:
- ✅ Metadata fetched successfully
- ✅ Tarball downloaded and extracted
- ✅ Source files filtered correctly
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 5: AST Parser Service (15 minutes)

**Goal**: Parse JavaScript/TypeScript code to extract API signatures

**Files to Create**:
- `packages/indexer/src/services/ast-parser.service.ts`
- `packages/indexer/src/services/ast-parser.service.test.ts`

**Key APIs**:
```typescript
export class AstParserService {
  async parseFile(filePath: string): Promise<AstParseResult>;
  async extractFunctions(tree: Parser.Tree): Promise<FunctionInfo[]>;
  async extractClasses(tree: Parser.Tree): Promise<ClassInfo[]>;
  async extractExports(tree: Parser.Tree): Promise<ExportInfo[]>;
}

interface FunctionInfo {
  name: string;
  parameters: string[];
  startLine: number;
  endLine: number;
  signature: string;
}
```

**Implementation Details**:
- Use tree-sitter with JavaScript/TypeScript grammars
- Detect file extension (.js, .ts, .tsx) → select appropriate grammar
- Extract only exported APIs (check for `export` keyword)
- Handle errors gracefully (syntax errors in source code)

**Tests (TDD)**:
- Test sample JavaScript and TypeScript files
- Test function extraction, class extraction, export detection
- Test error handling (invalid syntax)

**Success Criteria**:
- ✅ Functions and classes extracted correctly
- ✅ Signatures parsed accurately
- ✅ Only exports returned (private APIs filtered)
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 6: Embedding Generator Service (12 minutes)

**Goal**: Generate code embeddings using Voyage AI

**Files to Create**:
- `packages/indexer/src/services/embeddings.service.ts`
- `packages/indexer/src/services/embeddings.service.test.ts`

**Key APIs**:
```typescript
export class EmbeddingsService {
  async embedDocuments(texts: string[]): Promise<number[][]>;
  async embedQuery(text: string): Promise<number[]>;
}
```

**Implementation Details**:
- Use `voyageai` SDK with voyage-code-3 model
- Batch embeddings (100 texts per request, respect 120K token limit)
- inputType: "document" for indexing, "query" for search
- outputDimension: 1024 (default)
- Retry on 429 (rate limit) with exponential backoff

**Tests (TDD)**:
- Mock Voyage AI API responses
- Test: embedDocuments (single + batch), embedQuery
- Test rate limit handling (429 error)
- Test token limit exceeded

**Success Criteria**:
- ✅ Embeddings generated correctly (1024 dimensions)
- ✅ Batching works for large inputs
- ✅ Rate limits handled gracefully
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 7: Semantic Chunker (10 minutes)

**Goal**: Chunk documentation and code into semantic units

**Files to Create**:
- `packages/indexer/src/services/chunker.service.ts`
- `packages/indexer/src/services/chunker.service.test.ts`

**Key APIs**:
```typescript
export class ChunkerService {
  chunkMarkdownDocs(markdown: string): Chunk[];
  chunkCodeByAst(code: string, ast: AstParseResult): Chunk[];
}

interface Chunk {
  content: string;
  type: "docs" | "code" | "example" | "signature";
  metadata: ChunkMetadata;
}
```

**Chunking Strategy**:
- **Markdown**: Split by headers (## API Name) → each section = 1 chunk
- **Code**: Split by functions/classes (from AST) → each API = 1 chunk
- **Examples**: Detect code blocks in markdown → separate chunks
- **Max chunk size**: 500 tokens (leave room for context)

**Tests (TDD)**:
- Test markdown chunking (split by headers)
- Test code chunking (use AST boundaries)
- Test example extraction
- Test max chunk size enforcement

**Success Criteria**:
- ✅ Markdown split by semantic boundaries
- ✅ Code split by function/class
- ✅ Chunks under 500 tokens
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 8: Indexing Orchestrator (15 minutes)

**Goal**: Coordinate full pipeline (crawl → parse → chunk → embed → store)

**Files to Create**:
- `packages/indexer/src/orchestrator.ts`
- `packages/indexer/src/orchestrator.test.ts`

**Key APIs**:
```typescript
export class IndexingOrchestrator {
  async indexPackage(packageName: string, version?: string): Promise<IndexResult>;
  async indexMultiple(packages: string[]): Promise<IndexResult[]>;
}

interface IndexResult {
  library: string;
  version: string;
  chunksIndexed: number;
  duration: number;
  errors: string[];
}
```

**Pipeline Steps**:
1. Fetch package metadata (npm)
2. Download and extract tarball
3. Parse source files (AST)
4. Chunk code and docs
5. Generate embeddings (batch)
6. Upsert to Qdrant

**Error Handling**:
- Retry failed steps 3x with exponential backoff
- Log errors to stderr
- Continue with next package on failure
- Return partial results

**Tests (TDD)**:
- Mock all service dependencies
- Test full pipeline end-to-end
- Test error recovery (retry logic)
- Test partial success (some files fail)

**Success Criteria**:
- ✅ Complete pipeline executes successfully
- ✅ Errors handled gracefully
- ✅ Results returned with metrics
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 9: MCP Server Skeleton (10 minutes)

**Goal**: Initialize MCP server with StdioServerTransport

**Files to Create**:
- `packages/server/src/index.ts`
- `packages/server/src/config.ts`
- `packages/server/package.json`
- `packages/server/tsconfig.json`

**Implementation**:
```typescript
#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { logger } from '@dag/shared';

const server = new Server(
  {
    name: 'dag-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      resources: {},
      tools: {},
      prompts: {},
    },
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info('DAG MCP Server running on stdio');
}

main().catch((err) => {
  logger.error('Server failed to start:', err);
  process.exit(1);
});
```

**Tests (TDD)**:
- Test server starts without errors
- Test connection to transport
- Test logging to stderr only

**Success Criteria**:
- ✅ Server starts successfully
- ✅ StdioServerTransport connected
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 10: MCP Resources Primitive (15 minutes)

**Goal**: Expose library documentation via Resources

**Files to Create**:
- `packages/server/src/resources.ts`
- `packages/server/src/resources.test.ts`

**Resources to Implement**:
1. **List Resources**: Return all available docs
2. **Read Resource**: Fetch specific doc from Qdrant

**URIs**:
- `docs://{library}/{version}/overview`
- `docs://{library}/{version}/api/{apiName}`
- `docs://{library}/{version}/examples`

**Implementation**:
```typescript
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  // Query Qdrant for all indexed libraries
  const libraries = await qdrantService.getLibraries();

  return {
    resources: libraries.map(lib => ({
      uri: `docs://${lib.name}/${lib.version}/overview`,
      name: `${lib.name} v${lib.version}`,
      description: lib.description,
      mimeType: 'text/markdown',
    })),
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = new URL(request.params.uri);
  const [, library, version, type, apiName] = uri.pathname.split('/');

  // Query Qdrant
  const chunks = await qdrantService.getChunks({ library, version, apiName });

  return {
    contents: [{
      uri: request.params.uri,
      mimeType: 'text/markdown',
      text: chunks.map(c => c.content).join('\n\n'),
    }],
  };
});
```

**Tests (TDD)**:
- Mock Qdrant service
- Test list resources (returns all libraries)
- Test read resource (returns specific docs)
- Test invalid URI (throws error)

**Success Criteria**:
- ✅ Resources listed correctly
- ✅ Resources fetched from Qdrant
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 11: MCP Tools Primitive (15 minutes)

**Goal**: Enable actions (search, validate, compare)

**Files to Create**:
- `packages/server/src/tools.ts`
- `packages/server/src/tools.test.ts`

**Tools to Implement**:
1. **search_library**: Hybrid search
2. **validate_api**: Check if API exists/deprecated
3. **compare_versions**: Show API diffs

**Implementation**:
```typescript
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'search_library',
        description: 'Search library documentation using hybrid semantic + keyword search',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query' },
            library: { type: 'string', description: 'Filter by library name (optional)' },
            version: { type: 'string', description: 'Filter by version (optional)' },
            limit: { type: 'number', description: 'Max results (default: 5)' },
          },
          required: ['query'],
        },
      },
      // ... validate_api, compare_versions
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'search_library') {
    const results = await qdrantService.hybridSearch({
      query: args.query,
      library: args.library,
      version: args.version,
      limit: args.limit || 5,
    });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(results, null, 2),
      }],
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});
```

**Tests (TDD)**:
- Mock Qdrant service
- Test search_library tool
- Test validate_api tool
- Test compare_versions tool
- Test invalid tool name

**Success Criteria**:
- ✅ All tools execute correctly
- ✅ Results formatted as JSON
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

### Step 12: Integration Tests & Documentation (20 minutes)

**Goal**: End-to-end testing and complete documentation

**Files to Create**:
- `tests/integration/e2e.test.ts`
- `README.md`
- `docs/setup.md`
- `docs/architecture.md`
- `docs/api.md`
- `examples/claude-code.mcp.json`
- `examples/cursor.mcp.json`
- `docker/docker-compose.yml`

**E2E Test Workflow**:
1. Start Qdrant via Docker
2. Index 1 sample package (e.g., "express")
3. Start MCP server
4. Test Resources (list, read)
5. Test Tools (search, validate, compare)
6. Test Prompts (implement_api)
7. Verify results match expectations
8. Cleanup (stop services, delete data)

**Documentation**:

**README.md**:
```markdown
# DAG MCP Server

Documentation Augmented Generation MCP Server - The first multi-ecosystem, version-aware MCP server for reducing AI code hallucinations.

## Features

- 🔍 Hybrid search (semantic + keyword)
- 📚 AST-informed code understanding
- ✅ Pre/post generation validation
- 🌐 Multi-ecosystem support (npm, PyPI, cargo, pub.dev)
- 📈 30%+ reduction in AI hallucinations

## Quick Start

\`\`\`bash
# Install dependencies
npm install

# Start Qdrant
docker compose -f docker/docker-compose.yml up -d

# Index sample packages
npm run cli index express redis

# Start MCP server
npm run server

# Add to Claude Code
cp examples/claude-code.mcp.json .mcp.json
\`\`\`

## Documentation

- [Setup Guide](docs/setup.md)
- [Architecture](docs/architecture.md)
- [API Reference](docs/api.md)

## License

MIT
```

**Claude Code Config** (`.mcp.json`):
```json
{
  "mcpServers": {
    "dag": {
      "command": "node",
      "args": ["./packages/server/dist/index.js"],
      "env": {
        "QDRANT_URL": "http://localhost:6333",
        "VOYAGE_API_KEY": "your-api-key"
      }
    }
  }
}
```

**Tests (TDD)**:
- E2E test with real services
- Test all MCP primitives
- Validate API accuracy (does retrieved API exist?)

**Success Criteria**:
- ✅ E2E test passes
- ✅ Documentation complete
- ✅ Works with Claude Code
- ✅ All tests passing

**Rollback**:
```bash
git reset --hard HEAD^
```

---

## 🧪 Testing Strategy

### Test-Driven Development (TDD)

**Enforce RED-GREEN-REFACTOR cycle**:

1. **RED**: Write failing test
2. **GREEN**: Write minimal code to pass
3. **REFACTOR**: Improve code quality

**Test Coverage Target**: 80%+

### Test Types

**Unit Tests** (packages/*/src/**/*.test.ts):
- Test individual functions and classes
- Mock external dependencies
- Fast execution (< 1s per test)

**Integration Tests** (tests/integration/):
- Test service interactions
- Use real Qdrant instance (Docker)
- Slower execution (< 30s total)

**E2E Tests** (tests/integration/e2e.test.ts):
- Test complete workflow
- Start MCP server
- Index sample package
- Execute all primitives
- Validate results

### Test Runner

Use Node.js built-in test runner (no external deps):

```bash
npm run test
# or
node --test packages/*/src/**/*.test.ts
```

---

## 🔄 Rollback Procedure

Each step is a git commit. To rollback:

```bash
# View commit history
git log --oneline

# Find the commit to rollback to
# Example: c668c02 feat: Step 8 complete

# Rollback to that commit (discard all changes after)
git reset --hard c668c02

# Or rollback just one commit
git reset --hard HEAD^

# Or create a revert commit (safer, preserves history)
git revert HEAD
```

---

## ⚠️ Risk Assessment

### High Risks

1. **Voyage AI Rate Limits**
   - **Risk**: Exceed 2000 RPM during batch indexing
   - **Mitigation**: Batch embeddings (100 texts/request), add delays between batches
   - **Fallback**: Use Qdrant cloud inference (slower, but no API key)

2. **Qdrant Connection Failures**
   - **Risk**: Vector DB unavailable during queries
   - **Mitigation**: Retry logic (3 attempts, exponential backoff)
   - **Fallback**: Return McpError(InternalError), log to stderr

3. **Large Packages (10,000+ files)**
   - **Risk**: Memory exhaustion, slow indexing
   - **Mitigation**: Stream processing, index only `/lib` and `/src` directories
   - **Fallback**: Skip tests, examples, docs (focus on core code)

### Medium Risks

4. **npm Registry Rate Limits**
   - **Risk**: Throttled during batch indexing
   - **Mitigation**: Respect `X-RateLimit-*` headers, add delays
   - **Fallback**: Cache metadata in Redis

5. **AST Parsing Errors (Syntax Errors)**
   - **Risk**: Malformed source code breaks parser
   - **Mitigation**: Try-catch around parse(), log warning, skip file
   - **Fallback**: Index docs only (skip code if AST fails)

6. **Embedding Cost**
   - **Risk**: $0.10/1M tokens → $10 for 100M tokens
   - **Mitigation**: Cache embeddings, use int8 output (4x storage reduction)
   - **Fallback**: Use smaller model or reduce chunk count

### Low Risks

7. **TypeScript Compilation Issues**
   - **Risk**: Type errors due to complex monorepo setup
   - **Mitigation**: Use strict TypeScript config, test builds frequently
   - **Fallback**: Fix types as discovered

8. **MCP Protocol Changes**
   - **Risk**: SDK version mismatch breaks server
   - **Mitigation**: Pin exact version (@modelcontextprotocol/sdk@1.21.0)
   - **Fallback**: Update to latest SDK

---

## ✅ Success Criteria

### Functional Requirements

- ✅ **Indexing**: Successfully index 10 npm packages
- ✅ **Search**: Hybrid search returns relevant results (< 2s latency p95)
- ✅ **Validation**: validate_api correctly identifies API existence
- ✅ **Accuracy**: 95%+ of retrieved APIs exist in official docs
- ✅ **MCP Compliance**: Works with Claude Code and Cursor

### Non-Functional Requirements

- ✅ **Performance**: Search latency < 2s (p95)
- ✅ **Reliability**: 99%+ uptime (no crashes)
- ✅ **Code Quality**: 80%+ test coverage
- ✅ **Documentation**: Complete setup guide, API docs, architecture overview
- ✅ **Open Source**: MIT license, GitHub ready

### Quality Gates

**Gate 1: After Step 8 (Orchestrator)**
- All unit tests passing
- Can index 1 sample package end-to-end
- Data persisted in Qdrant

**Gate 2: After Step 11 (Tools)**
- All MCP primitives implemented
- Integration tests passing
- Works with mock MCP client

**Gate 3: After Step 12 (E2E)**
- E2E test passing
- Works with Claude Code
- Documentation complete
- Ready for open-source launch

---

## 📊 Estimated Duration

| Phase | Steps | Duration |
|-------|-------|----------|
| Phase 1: Setup | 1-2 | 15 min |
| Phase 2: Services | 3-8 | 79 min |
| Phase 3: MCP Server | 9-11 | 40 min |
| Phase 4: Integration | 12 | 20 min |
| **Total** | **12** | **154 min (~2.5 hours)** |

**Note**: With TDD cycle (write tests first), actual duration may extend to ~3 hours. This is ACCEPTABLE and EXPECTED for production-quality code.

---

## 🎯 Next Steps After MVP

### Phase 2 Features (Post-MVP)

1. **Multi-Ecosystem Support**: Add PyPI, cargo, pub.dev indexers
2. **Incremental Indexing**: Detect package updates, re-index only changed files
3. **Comparison API**: Show API diffs between versions
4. **Deprecation Tracking**: Mark deprecated APIs with notices
5. **Quality Scoring**: Confidence scores for each chunk
6. **Caching Layer**: Redis for frequently accessed docs
7. **CLI Enhancements**: Interactive mode, progress bars
8. **Monitoring**: Prometheus metrics, Grafana dashboards

### Production Deployment

1. **Docker Images**: Containerize server + indexer
2. **Kubernetes Manifests**: Deploy to k8s
3. **CI/CD**: GitHub Actions for automated testing and releases
4. **Hosted Service**: Deploy to cloud (AWS, GCP)
5. **API Rate Limiting**: Prevent abuse
6. **Analytics**: Track search queries, popular libraries

---

## 📝 Implementation Notes

### Key Architectural Decisions

1. **Monorepo Structure**: 4 packages (server, indexer, shared, cli)
   - Rationale: Clean separation, shared code reuse
   - Alternative: Single package (rejected - too monolithic)

2. **Data Model**: CodeChunk with contentHash, ast, and quality scoring
   - Rationale: Enables deduplication, version tracking, validation
   - Alternative: Simpler model (rejected - insufficient metadata)

3. **Search Algorithm**: 70% semantic, 30% keyword (RRF fusion)
   - Rationale: voyage-code-3 optimized for code, keywords catch exact APIs
   - Alternative: Equal weight (rejected - benchmarks show semantic bias better)

4. **Indexing Strategy**: Sequential pipeline (not parallel workers)
   - Rationale: MVP simplicity over speed
   - Alternative: Queue-based parallel (deferred to Phase 2)

5. **MCP Primitives**: 3 Resources, 3 Tools, 3 Prompts
   - Rationale: Comprehensive coverage of common use cases
   - Alternative: Fewer primitives (rejected - incomplete feature set)

### Dependencies

**Production Dependencies**:
- @modelcontextprotocol/sdk@1.21.0
- @qdrant/js-client-rest@1.15.1
- voyageai@0.2.x
- tree-sitter@0.25.0
- tree-sitter-javascript@0.23.0
- tree-sitter-typescript@0.23.1
- tar@7.4.x
- semver@7.6.x

**Dev Dependencies**:
- typescript@5.3.0
- @types/node@20.10.0

**Total npm packages**: ~10 (minimal, no bloat)

---

✅ **Implementation Plan Complete - Ready for @code-implementer**

**Recommendation**: Review open questions below before proceeding to implementation.

## ❓ Open Questions for User

1. **Voyage AI API Key**: Do you have a Voyage AI API key? (Required for embeddings)
   - If not: Use Qdrant cloud inference (slower, but no key needed)

2. **Indexing Scope**: Index all npm packages or start with top 100?
   - All: Complete, but slow (days of indexing)
   - Top 100: Fast MVP (hours), expand later

3. **Qdrant Deployment**: Local Docker or managed cloud?
   - Local: Free, full control, requires Docker
   - Cloud: $25/month, easier, no setup

4. **Open Source Launch**: Publish to GitHub immediately or after testing?
   - Immediate: Faster feedback, community contributions
   - After testing: More polished, fewer initial issues

**Default Assumptions** (if no response):
- Use Voyage AI (require API key)
- Index top 10 popular packages for MVP
- Local Qdrant via Docker
- Publish to GitHub after E2E test passes
