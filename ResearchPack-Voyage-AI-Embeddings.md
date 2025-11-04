# 📋 ResearchPack: Voyage AI Code Embeddings

## Task & Context

**Goal**: Generate high-quality code embeddings for hybrid search in DAG MCP Server

**Technology Stack**:
- Language: TypeScript 5.x
- Runtime: Node.js 20.x+
- Framework: MCP SDK (@modelcontextprotocol/sdk)

**Target Library**:
- **Name**: voyageai
- **Version**: 0.2.x (latest stable on npm)
- **Official Docs**: https://docs.voyageai.com/docs/embeddings
- **GitHub**: https://github.com/voyage-ai/typescript-sdk
- **License**: MIT

---

## 📚 Documentation Summary

### Key APIs

**Context**: This section covers Voyage AI TypeScript SDK for generating code embeddings. voyage-code-3 is Voyage's specialized model for code retrieval, outperforming OpenAI-v3-large by 13.80% and CodeSage-large by 16.81% on code search benchmarks (0.973 MRR).

#### Client Initialization

```typescript
import { VoyageAIClient } from 'voyageai';

// With explicit API key
const client = new VoyageAIClient({
  apiKey: 'your-api-key-here'
});

// With environment variable (recommended)
const client = new VoyageAIClient({
  apiKey: process.env.VOYAGE_API_KEY
});
```
**Source**: https://github.com/voyage-ai/typescript-sdk#initialization

#### Generate Embeddings (Single Text)

**Context**: The embed() method returns embeddings for one or more texts. voyage-code-3 supports flexible output dimensions (256, 512, 1024, 2048) with 1024 as default.

```typescript
const result = await client.embed({
  input: "function calculateSum(a, b) { return a + b; }",
  model: "voyage-code-3",
  inputType: "document",  // or "query" for search queries
  outputDimension: 1024,   // 256, 512, 1024 (default), 2048
});

console.log(result.data[0].embedding);  // Float array of length 1024
```
**Source**: https://docs.voyageai.com/docs/embeddings

#### Batch Embeddings (Recommended for Production)

**Context**: Batch processing reduces API calls and improves throughput. Maximum 1,000 texts per batch, with total tokens not exceeding 120K for voyage-code-3.

```typescript
const codeSnippets = [
  "import express from 'express';",
  "const app = express();",
  "app.listen(3000);"
];

const result = await client.embed({
  input: codeSnippets,
  model: "voyage-code-3",
  inputType: "document",
  outputDimension: 1024
});

// Access embeddings
result.data.forEach((item, index) => {
  console.log(`Embedding ${index}:`, item.embedding);
});

console.log('Total tokens used:', result.usage.totalTokens);
```
**Source**: https://github.com/voyage-ai/typescript-sdk#basic-usage

#### Input Types

**Context**: Voyage AI optimizes embeddings based on use case. Use "document" for content to be searched, "query" for search queries.

```typescript
// For indexing documents (library documentation, code)
await client.embed({
  input: "Redis.createClient() creates a new connection",
  model: "voyage-code-3",
  inputType: "document"  // Optimized for storage
});

// For search queries
await client.embed({
  input: "how to connect to redis",
  model: "voyage-code-3",
  inputType: "query"  // Optimized for retrieval
});
```
**Source**: https://docs.voyageai.com/docs/embeddings

#### Output Data Types

**Context**: voyage-code-3 supports compressed output formats for storage efficiency. Use int8/uint8 for 4x compression with minimal accuracy loss.

```typescript
// Standard float (default)
await client.embed({
  input: "code snippet",
  model: "voyage-code-3",
  outputDtype: "float"  // Full precision
});

// Compressed int8 (4x smaller, < 1% accuracy loss)
await client.embed({
  input: "code snippet",
  model: "voyage-code-3",
  outputDtype: "int8"  // Range: -128 to 127
});

// Binary (32x smaller, for approximate search)
await client.embed({
  input: "code snippet",
  model: "voyage-code-3",
  outputDtype: "binary"  // 0 or 1 per dimension
});
```
**Source**: https://docs.voyageai.com/docs/embeddings

#### Error Handling

```typescript
import { VoyageAIError } from 'voyageai';

try {
  const result = await client.embed({
    input: "code to embed",
    model: "voyage-code-3"
  });
} catch (err) {
  if (err instanceof VoyageAIError) {
    console.error('Status:', err.statusCode);
    console.error('Message:', err.message);
    console.error('Body:', err.body);

    if (err.statusCode === 429) {
      // Rate limit exceeded - implement exponential backoff
      await sleep(2000);
      // retry...
    }
  } else {
    throw err;
  }
}
```
**Source**: https://github.com/voyage-ai/typescript-sdk#error-handling

#### Request Configuration

**Context**: Configure retries, timeouts, and cancellation for production robustness.

```typescript
// Configure retries (default: 2)
await client.embed({
  input: "code",
  model: "voyage-code-3"
}, {
  maxRetries: 3  // Override default
});

// Configure timeout (default: 60s)
await client.embed({
  input: "code",
  model: "voyage-code-3"
}, {
  timeoutInSeconds: 30
});

// Cancellation support
const controller = new AbortController();

const promise = client.embed({
  input: "code",
  model: "voyage-code-3"
}, {
  abortSignal: controller.signal
});

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);
```
**Source**: https://github.com/voyage-ai/typescript-sdk#advanced-configuration

#### TypeScript Type Definitions

```typescript
import { VoyageAI } from 'voyageai';

// Request type
const embedRequest: VoyageAI.EmbedRequest = {
  input: ["code snippet 1", "code snippet 2"],
  model: "voyage-code-3",
  inputType: "document",
  outputDimension: 1024,
  outputDtype: "float"
};

// Response type
const response: VoyageAI.EmbedResponse = await client.embed(embedRequest);

// Access strongly-typed fields
const embedding: number[] = response.data[0].embedding;
const tokens: number = response.usage.totalTokens;
```
**Source**: https://github.com/voyage-ai/typescript-sdk#type-definitions

---

## 🔧 Setup & Configuration

### Installation

```bash
npm install voyageai
# or
pnpm add voyageai
# or
yarn add voyageai
```

### Environment Variables

```bash
# Required
VOYAGE_API_KEY=your-voyage-api-key-here

# Optional - API endpoint override (defaults to https://api.voyageai.com/v1)
VOYAGE_API_BASE_URL=https://custom-endpoint.com/v1
```

### Getting API Key

1. Sign up at https://dash.voyageai.com/
2. Navigate to API Keys section
3. Create new key
4. Copy and store securely in environment variable

### Platform Support

- ✅ Node.js 18.0.0+
- ✅ Deno v1.25+
- ✅ Bun 1.0+
- ✅ React Native
- ✅ Vercel Edge Functions
- ✅ Cloudflare Workers
- ❌ Browser (CORS restrictions on direct API calls)

---

## ⚠️ Gotchas & Version-Specific Issues

### 1. Rate Limits Vary by Usage Tier

**Issue**: Default rate limits are 2000 RPM and 3M TPM for voyage-code-3.

**Solution**: Track spending to unlock higher tiers:
- **Tier 1** (baseline): $0+ → 2000 RPM, 3M TPM
- **Tier 2** (2x): $100+ → 4000 RPM, 6M TPM
- **Tier 3** (3x): $1000+ → 6000 RPM, 9M TPM

**Source**: https://docs.voyageai.com/docs/rate-limits

### 2. Token Limits Per Batch

**Issue**: voyage-code-3 has 120K token limit per batch request.

**Example**: Embedding 1,000 code snippets of 150 tokens each = 150K tokens → Exceeds limit

**Solution**: Split into multiple batches:

```typescript
const BATCH_SIZE = 800;  // Stay under 120K token limit
const chunks = chunkArray(codeSnippets, BATCH_SIZE);

for (const chunk of chunks) {
  const result = await client.embed({
    input: chunk,
    model: "voyage-code-3"
  });
  // Store embeddings...
}
```

**Source**: https://docs.voyageai.com/docs/embeddings

### 3. 429 Rate Limit Errors

**Issue**: Exceeding RPM/TPM limits returns 429 status code.

**Solution**: Implement exponential backoff:

```typescript
async function embedWithRetry(input: string[], retries = 3): Promise<VoyageAI.EmbedResponse> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await client.embed({ input, model: "voyage-code-3" });
    } catch (err) {
      if (err instanceof VoyageAIError && err.statusCode === 429) {
        const delay = Math.pow(2, attempt) * 1000;  // 1s, 2s, 4s
        console.log(`Rate limited. Waiting ${delay}ms...`);
        await sleep(delay);
      } else {
        throw err;
      }
    }
  }
  throw new Error('Max retries exceeded');
}
```

**Source**: https://docs.voyageai.com/docs/rate-limits

### 4. Input Type Matters for Accuracy

**Issue**: Using "document" inputType for queries (or vice versa) reduces retrieval accuracy by 5-10%.

**Best Practice**:
- **Index time**: Always use `inputType: "document"`
- **Query time**: Always use `inputType: "query"`

```typescript
// ❌ Wrong - both use same inputType
await client.embed({ input: "Redis docs", model: "voyage-code-3", inputType: "document" });
await client.embed({ input: "redis connection", model: "voyage-code-3", inputType: "document" });

// ✅ Correct - different inputTypes for different purposes
await client.embed({ input: "Redis docs", model: "voyage-code-3", inputType: "document" });
await client.embed({ input: "redis connection", model: "voyage-code-3", inputType: "query" });
```

**Source**: https://docs.voyageai.com/docs/embeddings

### 5. Output Dimension Cannot Change After Indexing

**Issue**: Qdrant collections are created with fixed vector dimensions. Changing outputDimension later breaks compatibility.

**Solution**: Choose dimension at project start and stick to it:

```typescript
// ✅ Pick once and use consistently
const EMBEDDING_DIMENSION = 1024;  // voyage-code-3 default

// All embeddings use same dimension
await client.embed({
  input: "code",
  model: "voyage-code-3",
  outputDimension: EMBEDDING_DIMENSION
});
```

**Source**: Qdrant schema validation

### 6. Embedding Cost Optimization

**Issue**: voyage-code-3 costs $0.10 per 1M tokens. Large codebases can be expensive.

**Cost per 1M tokens**: $0.10 (vs OpenAI text-embedding-3-small: $0.02)

**Optimization strategies**:
1. **Use int8 output**: Same API cost, but 4x smaller storage
2. **Batch aggressively**: Reduce API overhead (up to 1000 texts/batch)
3. **Cache embeddings**: Store and reuse for unchanged code
4. **Chunk wisely**: Avoid re-embedding entire files on small changes

**Source**: https://docs.voyageai.com/docs/embeddings

---

## 💻 Minimal Working Example

**Context**: Complete example showing document indexing and query embedding with proper error handling and batching.

```typescript
import { VoyageAIClient, VoyageAIError } from 'voyageai';

// Initialize client
const client = new VoyageAIClient({
  apiKey: process.env.VOYAGE_API_KEY!
});

// Configuration
const MODEL = 'voyage-code-3';
const DIMENSION = 1024;
const BATCH_SIZE = 100;  // Max 1000, but stay conservative

// Helper: Batch array into chunks
function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

// Helper: Exponential backoff retry
async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function embedWithRetry(
  input: string[],
  inputType: 'document' | 'query',
  maxRetries = 3
): Promise<number[][]> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const result = await client.embed({
        input,
        model: MODEL,
        inputType,
        outputDimension: DIMENSION,
        outputDtype: 'float'
      });

      console.log(`✅ Embedded ${input.length} items using ${result.usage.totalTokens} tokens`);

      return result.data.map(item => item.embedding);

    } catch (err) {
      if (err instanceof VoyageAIError && err.statusCode === 429) {
        const delay = Math.pow(2, attempt) * 1000;
        console.log(`⚠️  Rate limited. Retry ${attempt + 1}/${maxRetries} in ${delay}ms...`);
        await sleep(delay);
      } else {
        throw err;
      }
    }
  }
  throw new Error('Max retries exceeded for embedding request');
}

// Main workflow
async function main() {
  // Sample code documentation to index
  const codeDocuments = [
    "Redis.createClient() creates a new Redis client instance with connection options",
    "Express.Router() creates a modular, mountable route handler",
    "Lodash _.debounce() creates a debounced function that delays execution",
    "Mongoose.connect() establishes connection to MongoDB database",
    // ... more documents (up to 1000 per batch)
  ];

  console.log(`📚 Indexing ${codeDocuments.length} code documents...`);

  // Step 1: Generate embeddings for documents (batched)
  const batches = chunkArray(codeDocuments, BATCH_SIZE);
  const allEmbeddings: number[][] = [];

  for (const [index, batch] of batches.entries()) {
    console.log(`Processing batch ${index + 1}/${batches.length}...`);

    const embeddings = await embedWithRetry(batch, 'document');
    allEmbeddings.push(...embeddings);

    // Rate limit safety: Small delay between batches
    if (index < batches.length - 1) {
      await sleep(100);
    }
  }

  console.log(`✅ Generated ${allEmbeddings.length} document embeddings`);

  // Step 2: Store embeddings in Qdrant (example)
  // await qdrantClient.upsert('code_docs', {
  //   points: codeDocuments.map((text, i) => ({
  //     id: i,
  //     vector: { dense_vector: allEmbeddings[i] },
  //     payload: { text, source: 'api_docs' }
  //   }))
  // });

  // Step 3: Search with query embedding
  const queryText = "how to create express router";
  console.log(`🔍 Searching for: "${queryText}"`);

  const queryEmbedding = await embedWithRetry([queryText], 'query');

  console.log(`✅ Query embedding generated (${queryEmbedding[0].length} dimensions)`);

  // Step 4: Perform vector search (example)
  // const results = await qdrantClient.search('code_docs', {
  //   vector: { dense_vector: queryEmbedding[0] },
  //   limit: 5
  // });

  // console.log('Top results:', results.map(r => r.payload.text));
}

// Run
main().catch(console.error);
```

**Source**: Synthesized from official docs and best practices

---

## ✅ Implementation Checklist

### Files to Create

- [ ] `/packages/indexer/src/services/embeddings.service.ts` - Voyage AI client wrapper
- [ ] `/packages/indexer/src/config/voyage.config.ts` - API key and model configuration
- [ ] `/packages/shared/src/types/embeddings.types.ts` - Embedding interfaces
- [ ] `/packages/indexer/src/utils/batch.util.ts` - Batching helper functions
- [ ] `/packages/indexer/src/utils/retry.util.ts` - Exponential backoff retry logic

### Implementation Steps (in order)

1. [ ] Install package: `pnpm add voyageai`
2. [ ] Add VOYAGE_API_KEY to environment variables
3. [ ] Create EmbeddingsService class with client initialization
4. [ ] Implement `embedDocuments()` method with batching (100 items/batch)
5. [ ] Implement `embedQuery()` method (single query)
6. [ ] Add exponential backoff retry for 429 errors (3 attempts max)
7. [ ] Add token usage tracking and logging
8. [ ] Implement batch chunking utility (respect 120K token limit)
9. [ ] Add input validation (max 1000 items, non-empty strings)
10. [ ] Write unit tests with mocked API responses
11. [ ] Write integration tests with real API (use test API key)
12. [ ] Add cost estimation logging ($0.10 per 1M tokens)

### Edge Cases to Handle

- [ ] What if API key is invalid? → Fail fast on initialization with clear error
- [ ] How to handle rate limits (429)? → Exponential backoff retry (1s → 2s → 4s)
- [ ] What if input exceeds token limit? → Auto-batch into smaller chunks
- [ ] How to handle empty input arrays? → Return empty array (don't call API)
- [ ] What about very long code snippets? → Chunk into smaller segments (configurable max tokens)
- [ ] How to cache embeddings? → Use Redis with code content hash as key
- [ ] What if Voyage AI API is down? → Circuit breaker pattern (fail after 3 consecutive failures)

---

## 🔗 Authoritative Sources

1. **Voyage AI Official Documentation** - https://docs.voyageai.com/docs/embeddings
   - Section: Text Embeddings API
   - Version: Latest (2025)

2. **Voyage AI Rate Limits** - https://docs.voyageai.com/docs/rate-limits
   - Section: TPM/RPM limits, tier progression, best practices
   - Version: Latest

3. **Voyage TypeScript SDK GitHub** - https://github.com/voyage-ai/typescript-sdk
   - Section: README, examples, type definitions
   - Version: 0.2.x

4. **voyage-code-3 Model Card** - https://huggingface.co/voyageai/voyage-code-3
   - Section: Model performance benchmarks (0.973 MRR)
   - Version: Latest

5. **npm Package** - https://www.npmjs.com/package/voyageai
   - Section: Installation, version history
   - Version: 0.2.x

**Confidence Level**: **HIGH**
- ✅ Official TypeScript SDK from Voyage AI
- ✅ Complete API documentation with examples
- ✅ Rate limits and best practices documented
- ✅ voyage-code-3 benchmarked as best-in-class for code (0.973 MRR)

---

## ❓ Open Questions

### For User

- [ ] **Embedding strategy**: Use voyage-code-3 for both code and docs?
  - Alternative: voyage-3-large for general docs, voyage-code-3 for code snippets
  - Tradeoff: Single model = simpler, but mixed model = potentially better accuracy

- [ ] **Output dimension**: Stick with 1024 (default) or use 512 for cost savings?
  - 1024: Best accuracy (recommended)
  - 512: 2x faster indexing/search, minimal accuracy loss (~2%)

- [ ] **Compression**: Use int8 output for 4x storage reduction?
  - Benefit: Smaller Qdrant storage, faster transfers
  - Cost: < 1% accuracy loss (acceptable for most use cases)

### For Planner

- [ ] **Caching strategy**: How long to cache embeddings? Redis TTL?
  - Option 1: No TTL (cache forever, invalidate on code change)
  - Option 2: 30-day TTL (re-embed periodically for freshness)

- [ ] **Error handling**: What if embedding fails for some chunks?
  - Option 1: Skip failed chunks, log warning
  - Option 2: Retry indefinitely (risks blocking pipeline)

- [ ] **Cost monitoring**: Alert when daily embedding cost exceeds threshold?
  - Calculate: (totalTokens / 1_000_000) * $0.10 per day

---

## 📊 Research Metadata

- **Started**: 2025-11-04 [timestamp]
- **Completed**: 2025-11-04 [timestamp]
- **Duration**: ~90 seconds
- **Sources Consulted**: 5 official sources
- **Agent**: docs-researcher v2.0

---

✅ **Research complete** - Ready for @implementation-planner

**Next Steps**:
1. Review open questions with user
2. Integrate with QdrantService for hybrid search
3. Create ImplementationPlan.md combining all ResearchPacks
