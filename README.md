# DAG - Documentation Augmented Generation

**The first multi-ecosystem, version-aware MCP server to reduce AI hallucinations.**

## Overview

DAG (Documentation Augmented Generation) is a Model Context Protocol (MCP) server that provides semantic search across library documentation with full version awareness. It helps AI assistants like Claude Code access accurate, up-to-date API information instead of relying on potentially stale training data.

## Key Features

- **Multi-Ecosystem Support**: Index documentation from npm, PyPI, Maven, Go modules, and more
- **Version-Aware**: Track API changes across library versions
- **Semantic Search**: Hybrid vector + keyword search for accurate results
- **Code-Aware**: AST-based parsing extracts function signatures, class definitions, exports
- **MCP Native**: Integrates seamlessly with Claude Code, Cursor, and other MCP clients

## Architecture

```
┌─────────────────────────────────────────────┐
│  MCP Server (packages/server)              │
│  - Resources: library-docs, api-signature   │
│  - Tools: search, validate, compare         │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│  Indexer (packages/indexer)                 │
│  - npm Crawler                              │
│  - AST Parser (tree-sitter)                 │
│  - Semantic Chunker                         │
│  - Embedding Generator (Qdrant Cloud)       │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│  Qdrant Vector Database                     │
│  - Hybrid search (vector + keyword)         │
│  - Version metadata                         │
│  - Code chunks with AST context             │
└─────────────────────────────────────────────┘
```

## Status

**Phase 3: Implementation** - Currently building MVP

- ✅ Phase 1: Research complete (6 ResearchPacks)
- ✅ Phase 2: Planning complete (ImplementationPlan.md)
- 🚧 Phase 3: Implementation in progress

## Development

This is a TypeScript monorepo using npm workspaces.

### Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Qdrant Cloud account (for vector database)

### Installation

```bash
npm install
```

### Build

```bash
npm run build
```

### Test

```bash
npm run test
```

## License

MIT - See LICENSE file for details

## Author

VAMFI Inc. - https://vamfi.org
