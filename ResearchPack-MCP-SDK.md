# 📋 ResearchPack: MCP TypeScript SDK

## Task & Context

**Goal**: Build DAG MCP Server using official Model Context Protocol SDK to expose library documentation via Resources, Tools, and Prompts

**Technology Stack**:
- Language: TypeScript 5.x
- Runtime: Node.js 20.x+
- Framework: MCP SDK (@modelcontextprotocol/sdk)

**Target Library**:
- **Name**: @modelcontextprotocol/sdk
- **Version**: 1.21.0 (latest stable, March 2025)
- **Official Docs**: https://modelcontextprotocol.io/docs
- **GitHub**: https://github.com/modelcontextprotocol/typescript-sdk
- **License**: MIT

---

## 📚 Documentation Summary

### Key APIs

**Context**: The Model Context Protocol (MCP) is an open protocol that standardizes how applications provide context to LLMs. The TypeScript SDK provides official implementation for building MCP servers and clients.

#### Server Initialization

```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Create server instance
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
```
**Source**: https://github.com/modelcontextprotocol/typescript-sdk

#### StdioServerTransport

**Context**: StdioServerTransport enables communication between MCP server and clients (like Claude Code, Cursor) via stdin/stdout. This is the recommended transport for local MCP servers.

```typescript
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Create transport
const transport = new StdioServerTransport();

// Connect server to transport
await server.connect(transport);

// Server now listens on stdin, writes to stdout
console.error('DAG MCP Server running on stdio'); // Use stderr for logs
```

**Source**: https://modelcontextprotocol.io/docs/concepts/transports

#### Resources Primitive

**Context**: Resources expose data (library docs, API signatures) that can be read by LLMs. Resources have URIs and support templates for dynamic content.

**Static Resource**:
```typescript
import { ListResourcesRequestSchema, ReadResourceRequestSchema } from '@modelcontextprotocol/sdk/types.js';

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'docs://redis/5.0.0/overview',
        name: 'Redis v5.0.0 Documentation',
        description: 'Complete API documentation for Redis npm package',
        mimeType: 'text/markdown',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  if (uri === 'docs://redis/5.0.0/overview') {
    return {
      contents: [
        {
          uri,
          mimeType: 'text/markdown',
          text: '# Redis 5.0.0\n\n## API Overview\n\n...',
        },
      ],
    };
  }

  throw new Error(`Resource not found: ${uri}`);
});
```

**Resource Templates** (Dynamic URIs):
```typescript
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'docs://{library}/{version}/api/{apiName}',
        name: 'Library API Documentation',
        description: 'Retrieve specific API documentation by library, version, and API name',
        mimeType: 'text/markdown',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = new URL(request.params.uri);
  const pathParts = uri.pathname.split('/');

  const library = pathParts[1];
  const version = pathParts[2];
  const apiName = pathParts[4];

  // Query vector database for API documentation
  const docs = await qdrantClient.search({
    library,
    version,
    apiName,
  });

  return {
    contents: [
      {
        uri: request.params.uri,
        mimeType: 'text/markdown',
        text: docs.text,
      },
    ],
  };
});
```
**Source**: https://modelcontextprotocol.io/docs/concepts/resources

#### Tools Primitive

**Context**: Tools enable LLMs to take actions. For DAG server, tools search library docs, validate API usage, and compare versions.

```typescript
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'search_library',
        description: 'Search library documentation using semantic and keyword search',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query (e.g., "how to connect to redis")',
            },
            library: {
              type: 'string',
              description: 'Filter by library name (optional)',
            },
            version: {
              type: 'string',
              description: 'Filter by version (optional)',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'validate_api',
        description: 'Check if an API exists in a specific library version and if it is deprecated',
        inputSchema: {
          type: 'object',
          properties: {
            library: { type: 'string' },
            version: { type: 'string' },
            apiName: { type: 'string' },
          },
          required: ['library', 'version', 'apiName'],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'search_library') {
    const results = await hybridSearch({
      query: args.query,
      library: args.library,
      version: args.version,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(results, null, 2),
        },
      ],
    };
  }

  if (name === 'validate_api') {
    const exists = await checkApiExists(args.library, args.version, args.apiName);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            library: args.library,
            version: args.version,
            apiName: args.apiName,
            exists,
            deprecated: exists ? await isDeprecated(args.library, args.version, args.apiName) : null,
          }, null, 2),
        },
      ],
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});
```
**Source**: https://modelcontextprotocol.io/docs/concepts/tools

#### Prompts Primitive

**Context**: Prompts provide reusable prompt templates for common tasks. For DAG server, prompts guide LLM in using library APIs correctly.

```typescript
import { GetPromptRequestSchema, ListPromptsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: 'implement_api',
        description: 'Generate code implementing a specific library API',
        arguments: [
          {
            name: 'library',
            description: 'Library name (e.g., "redis")',
            required: true,
          },
          {
            name: 'version',
            description: 'Library version (e.g., "5.0.0")',
            required: true,
          },
          {
            name: 'apiName',
            description: 'API to implement (e.g., "createClient")',
            required: true,
          },
        ],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'implement_api') {
    const docs = await fetchApiDocs(args.library, args.version, args.apiName);

    return {
      description: `Implementing ${args.library}@${args.version} ${args.apiName}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `You are implementing the \`${args.apiName}\` API from ${args.library}@${args.version}.

Here is the official documentation:

${docs}

Generate TypeScript code that:
1. Correctly uses the API with proper parameters
2. Includes error handling
3. Follows best practices from the documentation
4. Includes inline comments explaining usage

Do not hallucinate APIs or parameters not shown in the documentation above.`,
          },
        },
      ],
    };
  }

  throw new Error(`Unknown prompt: ${name}`);
});
```
**Source**: https://modelcontextprotocol.io/docs/concepts/prompts

#### Error Handling

```typescript
import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

// Throw standardized MCP errors
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  try {
    const resource = await fetchResource(request.params.uri);
    return resource;
  } catch (err) {
    throw new McpError(
      ErrorCode.InternalError,
      `Failed to fetch resource: ${err.message}`
    );
  }
});

// Error codes
// - InvalidRequest: Malformed request
// - InternalError: Server error
// - ResourceNotFound: Resource URI not found
// - ToolNotFound: Tool name not found
```
**Source**: https://modelcontextprotocol.io/docs/concepts/architecture

#### Logging

**Context**: MCP servers communicate via stdio, so console.log() would break the protocol. Use stderr for logging.

```typescript
// ❌ Wrong - breaks protocol
console.log('Processing request...');

// ✅ Correct - logs to stderr
console.error('[DAG] Processing request...');

// Use a logger that writes to stderr
import pino from 'pino';
const logger = pino({
  transport: {
    target: 'pino-pretty',
    options: { destination: 2 }, // stderr
  },
});

logger.info('Server started');
```
**Source**: MCP protocol specification

---

## 🔧 Setup & Configuration

### Installation

```bash
npm install @modelcontextprotocol/sdk
# or
pnpm add @modelcontextprotocol/sdk
# or
yarn add @modelcontextprotocol/sdk
```

### TypeScript Configuration

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

### MCP Client Configuration (Claude Code)

**File**: `.mcp.json` (project root or `~/.config/claude-code/mcp.json`)

```json
{
  "mcpServers": {
    "dag": {
      "command": "node",
      "args": ["./build/index.js"],
      "env": {
        "QDRANT_URL": "http://localhost:6333",
        "VOYAGE_API_KEY": "your-api-key"
      }
    }
  }
}
```

### MCP Client Configuration (Cursor)

**File**: `cursor/mcp.json` (project root)

```json
{
  "dag": {
    "command": "node",
    "args": ["./build/index.js"]
  }
}
```

### Platform Support

- ✅ Node.js 18.0.0+
- ✅ TypeScript 5.x
- ✅ ESM (ECMAScript Modules)
- ❌ Browser (stdio transport not supported)

---

## ⚠️ Gotchas & Version-Specific Issues

### 1. Must Use ESM (Not CommonJS)

**Issue**: MCP SDK is ESM-only. Using CommonJS `require()` fails.

**Solution**: Use ESM imports and ensure `package.json` has `"type": "module"`:

```json
{
  "type": "module"
}
```

```typescript
// ✅ Correct (ESM)
import { Server } from '@modelcontextprotocol/sdk/server/index.js';

// ❌ Wrong (CommonJS)
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
```

**Source**: https://github.com/modelcontextprotocol/typescript-sdk

### 2. File Extensions Required in Imports

**Issue**: ESM requires explicit `.js` extensions even for TypeScript files.

```typescript
// ❌ Wrong - TypeScript compiler error
import { Server } from '@modelcontextprotocol/sdk/server/index';

// ✅ Correct - include .js extension
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
```

**Source**: TypeScript ESM behavior

### 3. Logging to stdout Breaks Protocol

**Issue**: MCP uses stdio for JSON-RPC communication. Any stdout pollution (console.log) corrupts the protocol.

**Solution**: Log to stderr only:

```typescript
// ❌ Breaks protocol
console.log('Request received');

// ✅ Safe
console.error('Request received');
```

**Source**: MCP protocol specification

### 4. Request Handlers Are Async

**Issue**: All request handlers must return Promises, even if they complete synchronously.

```typescript
// ❌ Wrong - synchronous return
server.setRequestHandler(ListToolsRequestSchema, () => {
  return { tools: [] };
});

// ✅ Correct - async
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: [] };
});
```

**Source**: MCP SDK API

### 5. Resource URIs Must Be Valid URLs

**Issue**: Resource URIs must follow URI format. Plain strings like `"redis-docs"` fail.

```typescript
// ❌ Wrong
uri: 'redis-docs'

// ✅ Correct - use scheme
uri: 'docs://redis/5.0.0'
```

**Source**: MCP resources specification

### 6. Tool inputSchema Uses JSON Schema

**Issue**: Tool input schemas follow JSON Schema, not TypeScript types.

```typescript
// ❌ Wrong - TypeScript syntax
inputSchema: {
  query: string;
  limit?: number;
}

// ✅ Correct - JSON Schema
inputSchema: {
  type: 'object',
  properties: {
    query: { type: 'string' },
    limit: { type: 'number' }
  },
  required: ['query']
}
```

**Source**: JSON Schema specification

---

## 💻 Minimal Working Example

**Context**: Complete MCP server demonstrating Resources, Tools, and Prompts with StdioServerTransport.

```typescript
#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

// Create server
const server = new Server(
  {
    name: 'example-mcp-server',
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

// Sample in-memory data store
const docs = {
  'redis-5.0.0': {
    overview: '# Redis 5.0.0\n\nRedis is an in-memory data structure store...',
    createClient: '## createClient()\n\nCreates a new Redis client instance...',
  },
};

// RESOURCES: Expose documentation
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'docs://redis/5.0.0/overview',
        name: 'Redis 5.0.0 Overview',
        description: 'High-level overview of Redis package',
        mimeType: 'text/markdown',
      },
      {
        uri: 'docs://redis/5.0.0/createClient',
        name: 'Redis createClient API',
        description: 'Documentation for createClient() method',
        mimeType: 'text/markdown',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  if (uri === 'docs://redis/5.0.0/overview') {
    return {
      contents: [
        {
          uri,
          mimeType: 'text/markdown',
          text: docs['redis-5.0.0'].overview,
        },
      ],
    };
  }

  if (uri === 'docs://redis/5.0.0/createClient') {
    return {
      contents: [
        {
          uri,
          mimeType: 'text/markdown',
          text: docs['redis-5.0.0'].createClient,
        },
      ],
    };
  }

  throw new Error(`Resource not found: ${uri}`);
});

// TOOLS: Enable actions
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'search_docs',
        description: 'Search Redis documentation',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query',
            },
          },
          required: ['query'],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'search_docs') {
    const query = args.query.toLowerCase();
    const results = [];

    // Simple search
    for (const [key, content] of Object.entries(docs['redis-5.0.0'])) {
      if (content.toLowerCase().includes(query)) {
        results.push({ key, preview: content.substring(0, 100) });
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(results, null, 2),
        },
      ],
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});

// PROMPTS: Guide LLM
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: 'explain_api',
        description: 'Explain how to use a Redis API',
        arguments: [
          {
            name: 'apiName',
            description: 'Name of the API (e.g., "createClient")',
            required: true,
          },
        ],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'explain_api') {
    const apiDocs = docs['redis-5.0.0'][args.apiName] || 'API not found';

    return {
      description: `Explaining ${args.apiName} API`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Explain how to use the ${args.apiName} API from Redis based on this documentation:\n\n${apiDocs}`,
          },
        },
      ],
    };
  }

  throw new Error(`Unknown prompt: ${name}`);
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('Example MCP Server running on stdio');
}

main().catch((err) => {
  console.error('Server error:', err);
  process.exit(1);
});
```

**Usage**:
1. Save as `index.ts`
2. Compile: `tsc`
3. Add to `.mcp.json`:
   ```json
   {
     "mcpServers": {
       "example": {
         "command": "node",
         "args": ["./build/index.js"]
       }
     }
   }
   ```
4. Claude Code will discover Resources, Tools, and Prompts automatically

**Source**: Synthesized from official MCP documentation

---

## ✅ Implementation Checklist

### Files to Create

- [ ] `/packages/server/src/index.ts` - Main server entry point
- [ ] `/packages/server/src/resources.ts` - Resource handlers (list, read)
- [ ] `/packages/server/src/tools.ts` - Tool handlers (search, validate, compare)
- [ ] `/packages/server/src/prompts.ts` - Prompt handlers (implementation guidance)
- [ ] `/packages/server/package.json` - Package config with `"type": "module"`
- [ ] `/.mcp.json` - Claude Code configuration

### Implementation Steps (in order)

1. [ ] Install package: `pnpm add @modelcontextprotocol/sdk`
2. [ ] Create Server instance with DAG metadata
3. [ ] Setup StdioServerTransport
4. [ ] Implement ListResourcesRequestSchema handler (return all indexed libraries)
5. [ ] Implement ReadResourceRequestSchema handler (fetch from Qdrant)
6. [ ] Implement ListToolsRequestSchema handler (search, validate, compare tools)
7. [ ] Implement CallToolRequestSchema handler (execute tools)
8. [ ] Implement ListPromptsRequestSchema handler (coding prompts)
9. [ ] Implement GetPromptRequestSchema handler (generate prompts with docs)
10. [ ] Add error handling with McpError
11. [ ] Add logging to stderr only
12. [ ] Write unit tests for each handler
13. [ ] Write integration tests with mock MCP client

### Edge Cases to Handle

- [ ] What if Qdrant is unavailable? → Return McpError(InternalError), log to stderr
- [ ] How to handle invalid resource URIs? → Throw McpError(ResourceNotFound)
- [ ] What if tool arguments are missing? → Validate with JSON Schema, return clear error
- [ ] How to paginate large resource lists? → Use cursor-based pagination in resource templates
- [ ] What if vector search returns no results? → Return empty array with helpful message
- [ ] How to rate limit tools? → Track request counts, throttle if needed

---

## 🔗 Authoritative Sources

1. **MCP Official Documentation** - https://modelcontextprotocol.io/docs
   - Section: Concepts (Architecture, Resources, Tools, Prompts, Transports)
   - Version: Latest (2025)

2. **MCP TypeScript SDK GitHub** - https://github.com/modelcontextprotocol/typescript-sdk
   - Section: README, examples, API reference
   - Version: 1.21.0

3. **MCP Specification** - https://spec.modelcontextprotocol.io/
   - Section: JSON-RPC protocol, message formats, lifecycle
   - Version: 2024-11-05

4. **MCP SDK npm Package** - https://www.npmjs.com/package/@modelcontextprotocol/sdk
   - Section: Installation, versioning
   - Version: 1.21.0

5. **MCP Server Examples** - https://github.com/modelcontextprotocol/servers
   - Section: Official reference implementations
   - Version: Latest

**Confidence Level**: **HIGH**
- ✅ Official documentation from Anthropic
- ✅ Active development (updated March 2025)
- ✅ Production-ready (used by Claude Code, Cursor, Windsurf)
- ✅ TypeScript-first with complete type definitions

---

## ❓ Open Questions

### For User

- [ ] **Resource granularity**: Expose entire documentation files or individual API chunks?
  - Entire files: Simpler, but large responses
  - Individual chunks: Precise, but more resource URIs

- [ ] **Tool rate limiting**: Should search_library tool be rate-limited?
  - Yes: Prevents abuse, but may frustrate users
  - No: Better UX, but potential for overload

### For Planner

- [ ] **Error handling strategy**: Return partial results or fail completely on errors?
  - Partial: Better UX, but may mislead
  - Complete: Safer, but less forgiving

- [ ] **Prompt templates**: How many pre-built prompts to include?
  - Many: Comprehensive, but overwhelming
  - Few: Simple, but may miss common use cases

- [ ] **Resource caching**: Cache resource responses in server?
  - Yes: Faster, but stale data risk
  - No: Always fresh, but slower

---

## 📊 Research Metadata

- **Started**: 2025-11-04 16:25
- **Completed**: 2025-11-04 16:30
- **Duration**: ~5 minutes
- **Sources Consulted**: 5 official sources
- **Agent**: chief-architect

---

✅ **Research complete** - Ready for @implementation-planner

**Next Steps**:
1. Integrate with Qdrant for resource data
2. Integrate with Voyage AI for search tool
3. Create ImplementationPlan.md combining all ResearchPacks
