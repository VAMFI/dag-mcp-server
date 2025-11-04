# 📋 ResearchPack: TypeScript Monorepo with npm Workspaces

## Task & Context

**Goal**: Structure DAG MCP Server as a TypeScript monorepo with multiple packages (server, indexer, shared, cli) using npm workspaces and TypeScript project references

**Technology Stack**:
- Language: TypeScript 5.x
- Runtime: Node.js 20.x+
- Package Manager: npm 10.x (workspaces feature)
- Build System: TypeScript Compiler (tsc --build)

**Target Pattern**:
- **Name**: npm workspaces + TypeScript project references
- **Introduced**: npm 7.0 (2020), TypeScript 3.0 (2018)
- **Version**: npm 10.x, TypeScript 5.x (2025 best practices)
- **Official Docs**: https://docs.npmjs.com/cli/v10/using-npm/workspaces
- **TypeScript Docs**: https://www.typescriptlang.org/docs/handbook/project-references.html

---

## 📚 Documentation Summary

### Key Concepts

**Context**: npm workspaces manage multiple related packages within a single repository, enabling shared dependencies and cross-package development. TypeScript project references enable incremental builds, reduce memory usage, and provide better editor support.

#### Benefits of Monorepo

1. **Shared Dependencies**: Single `node_modules` at root (no duplication)
2. **Cross-Package Imports**: Import from other packages without publishing
3. **Atomic Commits**: Change multiple packages in one commit
4. **Incremental Builds**: TypeScript rebuilds only changed packages
5. **Better Type-Checking**: TypeScript understands cross-package relationships

#### npm Workspaces Setup

**Root package.json**:
```json
{
  "name": "dag-mcp-server",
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
  }
}
```
**Source**: https://docs.npmjs.com/cli/v10/using-npm/workspaces

#### Package Dependencies

**Individual package.json** (e.g., `packages/server/package.json`):
```json
{
  "name": "@dag/server",
  "version": "1.0.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch"
  },
  "dependencies": {
    "@dag/shared": "*",
    "@modelcontextprotocol/sdk": "^1.21.0"
  },
  "devDependencies": {
    "typescript": "^5.3.0"
  }
}
```

**Key**: Use `"*"` for workspace dependencies (resolved automatically)

**Source**: npm workspaces documentation

#### TypeScript Project References

**Root tsconfig.json**:
```json
{
  "files": [],
  "references": [
    { "path": "./packages/server" },
    { "path": "./packages/indexer" },
    { "path": "./packages/shared" },
    { "path": "./packages/cli" }
  ]
}
```

**Package-level tsconfig.json** (e.g., `packages/server/tsconfig.json`):
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "references": [
    { "path": "../shared" }
  ],
  "include": ["src/**/*"]
}
```

**Base tsconfig.base.json** (shared configuration):
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

**Source**: https://www.typescriptlang.org/docs/handbook/project-references.html

#### Folder Structure

```
dag-mcp-server/
├── package.json                  # Root workspace config
├── tsconfig.json                 # Root TypeScript references
├── tsconfig.base.json            # Shared TypeScript config
├── packages/
│   ├── server/
│   │   ├── package.json          # @dag/server
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── resources.ts
│   │   │   ├── tools.ts
│   │   │   └── prompts.ts
│   │   └── dist/                 # Compiled output
│   │       ├── index.js
│   │       ├── index.d.ts
│   │       └── index.js.map
│   ├── indexer/
│   │   ├── package.json          # @dag/indexer
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── orchestrator.ts
│   │   │   └── services/
│   │   │       ├── qdrant.ts
│   │   │       ├── embedder.ts
│   │   │       ├── ast-parser.ts
│   │   │       ├── npm-crawler.ts
│   │   │       └── chunker.ts
│   │   └── dist/
│   ├── shared/
│   │   ├── package.json          # @dag/shared
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── types/
│   │   │   │   ├── code-chunk.ts
│   │   │   │   ├── library.ts
│   │   │   │   └── index.ts
│   │   │   └── utils/
│   │   │       ├── logger.ts
│   │   │       └── config.ts
│   │   └── dist/
│   └── cli/
│       ├── package.json          # @dag/cli
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts
│       │   ├── commands/
│       │   │   ├── index.ts
│       │   │   ├── search.ts
│       │   │   └── manage.ts
│       │   └── bin/
│       │       └── dag.ts
│       └── dist/
├── node_modules/                 # Shared dependencies (all packages)
├── docker/
│   └── docker-compose.yml
├── docs/
│   ├── setup.md
│   └── architecture.md
└── examples/
    ├── claude-code.mcp.json
    └── cursor.mcp.json
```

#### Building the Monorepo

**Build all packages**:
```bash
npm run build
# or
tsc --build
```

**Watch mode (rebuild on changes)**:
```bash
npm run build:watch
# or
tsc --build --watch
```

**Clean build artifacts**:
```bash
npm run clean
# or
tsc --build --clean
```

**Build specific package**:
```bash
cd packages/server
npm run build
```

**Source**: TypeScript handbook

#### Cross-Package Imports

**From server package importing shared types**:
```typescript
// packages/server/src/index.ts
import { CodeChunk, LibraryVersion } from '@dag/shared';
import { QdrantService } from '@dag/indexer';

const chunk: CodeChunk = {
  id: 'abc123',
  library: 'redis',
  version: '5.0.0',
  // ...
};
```

**TypeScript automatically**:
- Resolves `@dag/shared` to `../shared/dist/index.js`
- Uses `.d.ts` files for type-checking
- Rebuilds `shared` if it changed before building `server`

**Source**: TypeScript project references behavior

#### Running Tests Across Workspaces

**Root package.json**:
```json
{
  "scripts": {
    "test": "npm run test --workspaces",
    "test:server": "npm run test --workspace=@dag/server",
    "test:ci": "npm run test --workspaces --if-present"
  }
}
```

**Individual package test script**:
```json
{
  "scripts": {
    "test": "node --test"
  }
}
```

**Run all tests**:
```bash
npm run test
```

**Source**: npm workspaces documentation

#### Installing Dependencies

**Install in all workspaces**:
```bash
npm install
```

**Install in specific workspace**:
```bash
npm install qdrant --workspace=@dag/indexer
# or shorthand
npm install qdrant -w @dag/indexer
```

**Install dev dependency at root**:
```bash
npm install -D jest --workspace-root
# or shorthand
npm install -D jest -w
```

**Source**: npm CLI documentation

#### Publishing Packages (Optional)

**Individual packages can be published**:
```bash
cd packages/server
npm publish --access public
```

**Or use Lerna/Changesets** for coordinated releases:
```bash
npx lerna publish
```

For internal use only (not publishing), keep `"private": true` in root package.json.

**Source**: npm publishing documentation

---

## 🔧 Setup & Configuration

### Prerequisites

```bash
node --version  # v20.0.0+
npm --version   # v10.0.0+
```

### Initial Setup

```bash
# Create monorepo directory
mkdir dag-mcp-server
cd dag-mcp-server

# Initialize root workspace
npm init -y

# Edit package.json - add workspaces
cat > package.json << 'EOF'
{
  "name": "dag-mcp-server",
  "version": "1.0.0",
  "private": true,
  "workspaces": [
    "packages/*"
  ],
  "scripts": {
    "build": "tsc --build",
    "clean": "tsc --build --clean",
    "test": "npm run test --workspaces"
  }
}
EOF

# Create workspace directories
mkdir -p packages/{server,indexer,shared,cli}/src

# Install TypeScript globally
npm install -D typescript @types/node
```

### Create Base TypeScript Config

```bash
cat > tsconfig.base.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true
  }
}
EOF
```

### Create Root TypeScript References

```bash
cat > tsconfig.json << 'EOF'
{
  "files": [],
  "references": [
    { "path": "./packages/server" },
    { "path": "./packages/indexer" },
    { "path": "./packages/shared" },
    { "path": "./packages/cli" }
  ]
}
EOF
```

### IDE Setup (VS Code)

**.vscode/settings.json**:
```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true
}
```

---

## ⚠️ Gotchas & Version-Specific Issues

### 1. Must Use `composite: true` in Package tsconfig

**Issue**: TypeScript project references require `composite: true`, otherwise incremental builds fail.

```typescript
// ❌ Wrong
{
  "compilerOptions": {
    "outDir": "./dist"
  },
  "references": [{ "path": "../shared" }]
}

// ✅ Correct
{
  "compilerOptions": {
    "composite": true,
    "outDir": "./dist"
  },
  "references": [{ "path": "../shared" }]
}
```

**Source**: TypeScript handbook

### 2. Workspace Dependencies Must Use `"*"` or `workspace:`

**Issue**: Specifying exact versions like `"1.0.0"` for workspace dependencies breaks.

```json
// ❌ Wrong
{
  "dependencies": {
    "@dag/shared": "1.0.0"
  }
}

// ✅ Correct (npm workspaces)
{
  "dependencies": {
    "@dag/shared": "*"
  }
}

// ✅ Correct (pnpm/yarn alternative)
{
  "dependencies": {
    "@dag/shared": "workspace:*"
  }
}
```

**Source**: npm workspaces specification

### 3. Build Order Matters

**Issue**: TypeScript builds packages in dependency order. If `shared` changes, `server` (which depends on it) must rebuild.

**Solution**: Use `tsc --build` (not plain `tsc`) at root:

```bash
# ❌ Wrong - doesn't rebuild dependencies
cd packages/server && tsc

# ✅ Correct - rebuilds dependencies first
tsc --build
```

**Source**: TypeScript project references

### 4. VS Code May Not Detect Changes

**Issue**: After changing a package, VS Code's TypeScript server may not reflect updates.

**Solution**: Restart TS server:
- Cmd+Shift+P → "TypeScript: Restart TS Server"
- Or open the `.d.ts` file in the dependent package to force reload

**Source**: Community best practices

### 5. Import Paths Must Match `exports` Field

**Issue**: If `package.json` has `exports` field, imports must match exactly.

```json
// package.json
{
  "exports": {
    ".": "./dist/index.js",
    "./types": "./dist/types/index.js"
  }
}
```

```typescript
// ❌ Wrong - doesn't match exports
import { Foo } from '@dag/shared/dist/types';

// ✅ Correct - matches exports
import { Foo } from '@dag/shared/types';
```

**Source**: Node.js ESM specification

### 6. `tsc --build` Requires `declaration: true`

**Issue**: Project references need `.d.ts` files to work. Without `declaration: true`, TypeScript can't understand cross-package types.

```json
// ❌ Wrong - breaks project references
{
  "compilerOptions": {
    "composite": true,
    "declaration": false
  }
}

// ✅ Correct
{
  "compilerOptions": {
    "composite": true,
    "declaration": true
  }
}
```

**Source**: TypeScript compiler requirements

---

## 💻 Minimal Working Example

**Context**: Complete monorepo setup with 2 packages demonstrating workspace dependencies and project references.

### Step 1: Create Structure

```bash
mkdir example-monorepo
cd example-monorepo

# Root package.json
cat > package.json << 'EOF'
{
  "name": "example-monorepo",
  "private": true,
  "workspaces": [
    "packages/shared",
    "packages/app"
  ],
  "scripts": {
    "build": "tsc --build",
    "clean": "tsc --build --clean"
  },
  "devDependencies": {
    "typescript": "^5.3.0"
  }
}
EOF

# Root tsconfig
cat > tsconfig.json << 'EOF'
{
  "files": [],
  "references": [
    { "path": "./packages/shared" },
    { "path": "./packages/app" }
  ]
}
EOF

# Base tsconfig
cat > tsconfig.base.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "declaration": true,
    "strict": true,
    "esModuleInterop": true
  }
}
EOF

# Create directories
mkdir -p packages/shared/src packages/app/src
```

### Step 2: Shared Package

**packages/shared/package.json**:
```json
{
  "name": "@example/shared",
  "version": "1.0.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts"
}
```

**packages/shared/tsconfig.json**:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

**packages/shared/src/index.ts**:
```typescript
export interface User {
  id: string;
  name: string;
}

export function greet(user: User): string {
  return `Hello, ${user.name}!`;
}
```

### Step 3: App Package (Depends on Shared)

**packages/app/package.json**:
```json
{
  "name": "@example/app",
  "version": "1.0.0",
  "type": "module",
  "main": "./dist/index.js",
  "dependencies": {
    "@example/shared": "*"
  }
}
```

**packages/app/tsconfig.json**:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "references": [
    { "path": "../shared" }
  ],
  "include": ["src/**/*"]
}
```

**packages/app/src/index.ts**:
```typescript
import { User, greet } from '@example/shared';

const user: User = {
  id: '123',
  name: 'Alice',
};

console.log(greet(user));  // "Hello, Alice!"
```

### Step 4: Build and Run

```bash
# Install dependencies
npm install

# Build all packages (builds shared first, then app)
npm run build

# Run the app
node packages/app/dist/index.js
# Output: Hello, Alice!

# Clean build artifacts
npm run clean
```

**Result**: TypeScript compiles both packages, resolving cross-package dependencies automatically.

**Source**: Synthesized from official documentation

---

## ✅ Implementation Checklist

### Files to Create

- [ ] `/package.json` - Root workspace configuration
- [ ] `/tsconfig.json` - Root TypeScript references
- [ ] `/tsconfig.base.json` - Shared TypeScript config
- [ ] `/packages/server/package.json` - MCP server package
- [ ] `/packages/server/tsconfig.json` - Server TypeScript config
- [ ] `/packages/indexer/package.json` - Indexing pipeline package
- [ ] `/packages/indexer/tsconfig.json` - Indexer TypeScript config
- [ ] `/packages/shared/package.json` - Shared types package
- [ ] `/packages/shared/tsconfig.json` - Shared TypeScript config
- [ ] `/packages/cli/package.json` - CLI tool package
- [ ] `/packages/cli/tsconfig.json` - CLI TypeScript config

### Implementation Steps (in order)

1. [ ] Create root directory and initialize npm workspace
2. [ ] Add `workspaces` field to root `package.json`
3. [ ] Create `tsconfig.base.json` with shared compiler options
4. [ ] Create root `tsconfig.json` with package references
5. [ ] Create `packages/` directory structure
6. [ ] Initialize each package with `package.json`
7. [ ] Add workspace dependencies (e.g., `@dag/shared: "*"`)
8. [ ] Create package-level `tsconfig.json` with `composite: true`
9. [ ] Add build scripts to root `package.json`
10. [ ] Test build with `npm run build`
11. [ ] Verify cross-package imports work
12. [ ] Setup VS Code workspace settings

### Edge Cases to Handle

- [ ] What if packages have circular dependencies? → Avoid circular deps, restructure if needed
- [ ] How to handle different TypeScript versions? → Use single version at root
- [ ] What if build fails midway? → Use `tsc --build --clean` to reset state
- [ ] How to debug TypeScript resolution? → Use `tsc --traceResolution`
- [ ] What about ESM vs CommonJS? → Enforce ESM with `"type": "module"` in all packages
- [ ] How to share configs (ESLint, Prettier)? → Store at root, extend in packages

---

## 🔗 Authoritative Sources

1. **npm Workspaces Documentation** - https://docs.npmjs.com/cli/v10/using-npm/workspaces
   - Section: Configuration, commands, best practices
   - Version: npm 10.x (2025)

2. **TypeScript Project References Handbook** - https://www.typescriptlang.org/docs/handbook/project-references.html
   - Section: Composite projects, build mode, configuration
   - Version: TypeScript 5.x

3. **Simple Monorepos Guide (2ality)** - https://2ality.com/2021/07/simple-monorepos.html
   - Section: Practical setup, folder structure, common issues
   - Version: 2021 (still relevant in 2025)

4. **Monorepo Tools** - https://monorepo.tools/typescript
   - Section: TypeScript monorepo comparison, patterns
   - Version: Latest

5. **Medium: TypeScript Monorepo Setup** - https://medium.com/@cecylia.borek/setting-up-a-monorepo-using-npm-workspaces-and-typescript-project-references-307841e0ba4a
   - Section: Step-by-step guide with examples
   - Version: December 2024

**Confidence Level**: **HIGH**
- ✅ Official npm and TypeScript documentation
- ✅ Battle-tested pattern (used by large projects)
- ✅ Active community support
- ✅ Clear migration path from older approaches

---

## ❓ Open Questions

### For User

- [ ] **Package manager**: Use npm, pnpm, or yarn?
  - npm: Native, simple, already installed
  - pnpm: Faster, disk-efficient (symlinks)
  - yarn: Berry modern, Plug'n'Play support

- [ ] **Publish packages**: Publish to npm or keep private?
  - Publish: Community can use individual packages
  - Private: Simpler, no version management

### For Planner

- [ ] **Shared package scope**: How much to share?
  - Minimal: Only types (smaller dependency graph)
  - Extensive: Types + utilities + configs (more reuse, but coupling)

- [ ] **Build orchestration**: Use `tsc --build` or add Turborepo/Nx?
  - `tsc --build`: Simple, built-in
  - Turborepo/Nx: Caching, parallelism (overkill for 4 packages?)

- [ ] **Testing strategy**: Test each package independently or integrate?
  - Independent: Isolated, faster CI
  - Integrated: More realistic, catches integration bugs

---

## 📊 Research Metadata

- **Started**: 2025-11-04 16:32
- **Completed**: 2025-11-04 16:38
- **Duration**: ~6 minutes
- **Sources Consulted**: 5 official sources
- **Agent**: chief-architect

---

✅ **Research complete** - Ready for @implementation-planner

**Next Steps**:
1. Apply monorepo structure to DAG project
2. Configure build scripts for all packages
3. Create ImplementationPlan.md combining all 6 ResearchPacks
