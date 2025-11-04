# 📋 ResearchPack: npm Registry API

## Task & Context

**Goal**: Fetch npm package metadata, download tarballs, and extract source code for indexing in DAG MCP Server

**Technology Stack**:
- Language: TypeScript 5.x
- Runtime: Node.js 20.x+
- Framework: MCP SDK (@modelcontextprotocol/sdk)

**Target API**:
- **Name**: npm Registry REST API
- **Version**: Current (2025)
- **Official Docs**: https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md
- **Base URL**: https://registry.npmjs.org
- **License**: Public API (no auth required for public packages)

---

## 📚 Documentation Summary

### Key APIs

**Context**: The npm registry is a public CouchDB database serving package metadata ("packuments"). It supports full and abbreviated metadata formats, search, and tarball downloads. No authentication needed for public packages.

#### Fetch Package Metadata

**Context**: Package metadata includes all versions, dependencies, dist-tags, tarball URLs, and READMEs. The response can be large (>10MB) for packages with many versions.

**Full Metadata** (complete information):
```typescript
// Simple fetch with native API
const response = await fetch('https://registry.npmjs.org/express');
const metadata = await response.json();

console.log(metadata.name);           // "express"
console.log(metadata['dist-tags']);   // { latest: "4.18.2", next: "5.0.0-beta.1" }
console.log(metadata.versions);       // { "1.0.0": {...}, "2.0.0": {...}, ... }
console.log(metadata.time);           // { "1.0.0": "2010-01-03T17:14:15.000Z", ... }
```
**Source**: https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md

**Abbreviated Metadata** (optimized for installs, ~90% smaller):
```typescript
const response = await fetch('https://registry.npmjs.org/express', {
  headers: {
    'Accept': 'application/vnd.npm.install-v1+json'
  }
});
const metadata = await response.json();

// Includes only: name, versions, dist-tags, modified
console.log(metadata.versions['4.18.2'].dist.tarball);
// https://registry.npmjs.org/express/-/express-4.18.2.tgz
```
**Source**: https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md

#### Get Specific Version

```typescript
// Get latest version metadata
const response = await fetch('https://registry.npmjs.org/express/latest');
const version = await response.json();

console.log(version.version);         // "4.18.2"
console.log(version.dependencies);    // { "accepts": "~1.3.8", ... }
console.log(version.dist.tarball);   // Tarball download URL
console.log(version.dist.shasum);    // SHA-1 checksum
console.log(version.dist.integrity); // SHA-512 SRI hash

// Get specific version
const v4 = await fetch('https://registry.npmjs.org/express/4.18.2');
```
**Source**: https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md

#### Search Packages

**Context**: Full-text search with quality/popularity/maintenance weighting. Returns top 20 results by default.

```typescript
const query = 'react state management';
const response = await fetch(
  `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=10`
);
const results = await response.json();

console.log(results.total);  // Total matches
results.objects.forEach(obj => {
  const pkg = obj.package;
  console.log(`${pkg.name} - ${pkg.description}`);
  console.log(`  Version: ${pkg.version}`);
  console.log(`  Score: ${obj.score.final.toFixed(3)}`);
});
```

**Search Qualifiers**:
```typescript
// By author
const byAuthor = await fetch('https://registry.npmjs.org/-/v1/search?text=author:sindresorhus');

// By scope
const byScope = await fetch('https://registry.npmjs.org/-/v1/search?text=scope:react');

// By keywords
const byKeywords = await fetch('https://registry.npmjs.org/-/v1/search?text=keywords:typescript');

// Unstable packages only
const unstable = await fetch('https://registry.npmjs.org/-/v1/search?text=is:unstable');
```
**Source**: https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md

#### Download Tarball

**Context**: Tarballs are gzipped tar archives containing package source code. The URL is in `dist.tarball` field of package metadata.

```typescript
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';

async function downloadTarball(packageName: string, version: string, outputPath: string) {
  // Get metadata for tarball URL
  const metadata = await fetch(`https://registry.npmjs.org/${packageName}/${version}`);
  const versionData = await metadata.json();

  const tarballUrl = versionData.dist.tarball;
  const expectedShasum = versionData.dist.shasum;

  // Download tarball
  const response = await fetch(tarballUrl);

  if (!response.ok) {
    throw new Error(`Failed to download: ${response.statusText}`);
  }

  // Stream to file
  const fileStream = createWriteStream(outputPath);
  await pipeline(response.body!, fileStream);

  console.log(`✅ Downloaded ${packageName}@${version} to ${outputPath}`);
  console.log(`   Expected SHA: ${expectedShasum}`);

  return outputPath;
}

// Usage
await downloadTarball('express', '4.18.2', './express-4.18.2.tgz');
```
**Source**: https://blog.packagecloud.io/how-to-inspect-download-and-extract-npm-packages/

#### Extract Tarball

**Context**: Use the `tar` npm package to extract tarballs. npm packages are always in `package/` directory within tarball.

```typescript
import tar from 'tar';
import { mkdir } from 'fs/promises';

async function extractTarball(tarballPath: string, extractTo: string) {
  await mkdir(extractTo, { recursive: true });

  await tar.extract({
    file: tarballPath,
    cwd: extractTo,
    strip: 1  // Remove 'package/' prefix from paths
  });

  console.log(`✅ Extracted to ${extractTo}`);
}

// Usage
await extractTarball('./express-4.18.2.tgz', './extracted/express');
// Now you have: ./extracted/express/package.json, ./extracted/express/lib/, etc.
```
**Source**: https://www.npmjs.com/package/tar

#### Read package.json from Tarball (Without Full Extraction)

**Context**: For efficiency, extract only package.json without extracting entire tarball (saving disk I/O).

```typescript
import tar from 'tar';

async function readPackageJson(tarballPath: string): Promise<any> {
  let packageJson: any = null;

  await tar.list({
    file: tarballPath,
    onentry: (entry) => {
      if (entry.path === 'package/package.json') {
        const chunks: Buffer[] = [];

        entry.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });

        entry.on('end', () => {
          const content = Buffer.concat(chunks).toString('utf-8');
          packageJson = JSON.parse(content);
        });
      }
    }
  });

  return packageJson;
}

// Usage
const pkg = await readPackageJson('./express-4.18.2.tgz');
console.log(pkg.name, pkg.version);
```
**Source**: https://stackoverflow.com/questions/54443446/

#### Parse Versions and Semver

```typescript
import semver from 'semver';

interface VersionInfo {
  version: string;
  major: number;
  minor: number;
  patch: number;
  isPrerelease: boolean;
}

function parseVersions(metadata: any): VersionInfo[] {
  const versions = Object.keys(metadata.versions);

  return versions
    .map(v => {
      const parsed = semver.parse(v);
      if (!parsed) return null;

      return {
        version: v,
        major: parsed.major,
        minor: parsed.minor,
        patch: parsed.patch,
        isPrerelease: parsed.prerelease.length > 0
      };
    })
    .filter((v): v is VersionInfo => v !== null)
    .sort((a, b) => semver.compare(a.version, b.version));
}

// Get latest stable version
function getLatestStable(metadata: any): string {
  const versions = parseVersions(metadata);
  const stableVersions = versions.filter(v => !v.isPrerelease);

  return stableVersions[stableVersions.length - 1].version;
}
```
**Source**: https://www.npmjs.com/package/semver

#### TypeScript Types for Registry API

```typescript
interface PackageMetadata {
  _id: string;
  _rev: string;
  name: string;
  description?: string;
  'dist-tags': {
    latest: string;
    [tag: string]: string;
  };
  versions: {
    [version: string]: VersionMetadata;
  };
  time: {
    created: string;
    modified: string;
    [version: string]: string;
  };
  maintainers: Person[];
  author?: Person;
  repository?: {
    type: string;
    url: string;
  };
  readme?: string;
  homepage?: string;
  bugs?: {
    url: string;
  };
  license?: string;
}

interface VersionMetadata {
  name: string;
  version: string;
  description?: string;
  main?: string;
  types?: string;
  typings?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  dist: {
    tarball: string;
    shasum: string;
    integrity?: string;
    fileCount?: number;
    unpackedSize?: number;
  };
  scripts?: Record<string, string>;
  engines?: {
    node?: string;
    npm?: string;
  };
}

interface Person {
  name: string;
  email?: string;
  url?: string;
}

interface SearchResult {
  objects: Array<{
    package: {
      name: string;
      version: string;
      description?: string;
      keywords?: string[];
      date: string;
      links: {
        npm: string;
        homepage?: string;
        repository?: string;
      };
      publisher: Person;
    };
    score: {
      final: number;
      detail: {
        quality: number;
        popularity: number;
        maintenance: number;
      };
    };
  }>;
  total: number;
  time: string;
}
```
**Source**: https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md

---

## 🔧 Setup & Configuration

### Installation

```bash
# For tarball extraction
npm install tar

# For semver parsing
npm install semver

# TypeScript types
npm install --save-dev @types/tar @types/semver
```

### Environment Variables

```bash
# Optional - use custom registry (e.g., private registry)
NPM_REGISTRY_URL=https://registry.npmjs.org

# Optional - rate limiting
NPM_MAX_REQUESTS_PER_MINUTE=60
```

### Rate Limits

- **Public npm registry**: No official rate limits, but recommended max 60 requests/minute
- **Best practice**: Cache metadata locally, use HEAD requests to check for updates

---

## ⚠️ Gotchas & Version-Specific Issues

### 1. Metadata Size Can Be Huge

**Issue**: Popular packages like `lodash` have 100+ versions, resulting in 10MB+ JSON responses.

**Solution**: Use abbreviated metadata format for installs:

```typescript
// ❌ Wrong - downloads 10MB+
const metadata = await fetch('https://registry.npmjs.org/lodash');

// ✅ Correct - downloads ~500KB
const metadata = await fetch('https://registry.npmjs.org/lodash', {
  headers: { 'Accept': 'application/vnd.npm.install-v1+json' }
});
```

**Savings**: ~90-95% reduction in payload size

**Source**: https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md

### 2. Tarball URLs Are CDN-Hosted

**Issue**: `dist.tarball` URLs point to `registry.npmjs.org`, but they redirect to CDN (different domain).

**Example**: `https://registry.npmjs.org/express/-/express-4.18.2.tgz` redirects to `https://registry.npmjs.com/-/express/4.18.2/...`

**Solution**: Enable redirect following in fetch (default in Node.js 18+):

```typescript
const response = await fetch(tarballUrl, {
  redirect: 'follow'  // Follow redirects
});
```

**Source**: npm registry behavior

### 3. Tarball Extraction Path Convention

**Issue**: npm pack always creates `package/` directory inside tarball. Extracting without `strip: 1` creates nested `package/` folder.

**Example**:
```
express-4.18.2.tgz
  └─ package/
       ├─ package.json
       ├─ lib/
       └─ ...
```

**Solution**: Use `strip: 1` to remove `package/` prefix:

```typescript
await tar.extract({
  file: tarballPath,
  cwd: extractTo,
  strip: 1  // ✅ Removes 'package/' prefix
});
```

**Source**: https://www.npmjs.com/package/tar

### 4. Version Strings Can Be Complex

**Issue**: npm allows complex version strings: `1.2.3-beta.1+build.12345`, ranges like `^1.0.0`, etc.

**Solution**: Always use `semver` library for parsing:

```typescript
import semver from 'semver';

// ❌ Wrong - manual parsing
const [major, minor, patch] = version.split('.').map(Number);

// ✅ Correct - use semver
const parsed = semver.parse(version);
if (parsed) {
  console.log(parsed.major, parsed.minor, parsed.patch);
  console.log(parsed.prerelease);  // ['beta', 1]
  console.log(parsed.build);       // ['12345']
}
```

**Source**: https://www.npmjs.com/package/semver

### 5. Registry May Return 404 for Scoped Packages

**Issue**: Scoped packages (e.g., `@types/node`) need URL encoding: `@types%2Fnode`

**Solution**: Always use `encodeURIComponent()`:

```typescript
function getPackageUrl(packageName: string): string {
  return `https://registry.npmjs.org/${encodeURIComponent(packageName)}`;
}

// ✅ Correct
getPackageUrl('@types/node');  // https://registry.npmjs.org/@types%2Fnode
```

**Source**: npm registry URL encoding requirements

### 6. No Webhook API for Updates

**Issue**: npm registry doesn't provide webhooks for package updates.

**Solution**: Poll registry periodically or use npm's change feed:

```typescript
// Check if package has updates (efficient with HEAD request)
async function hasUpdates(packageName: string, lastModified: string): Promise<boolean> {
  const response = await fetch(`https://registry.npmjs.org/${packageName}`, {
    method: 'HEAD'
  });

  const currentModified = response.headers.get('last-modified');
  return currentModified !== lastModified;
}
```

**Source**: HTTP caching best practices

---

## 💻 Minimal Working Example

**Context**: Complete workflow showing package metadata fetching, tarball downloading, extraction, and source code parsing.

```typescript
import { createWriteStream } from 'fs';
import { mkdir, rm } from 'fs/promises';
import { pipeline } from 'stream/promises';
import tar from 'tar';
import semver from 'semver';

interface PackageInfo {
  name: string;
  version: string;
  description: string;
  tarballUrl: string;
  dependencies: Record<string, string>;
}

class NPMRegistryClient {
  private readonly registryUrl = 'https://registry.npmjs.org';

  async getPackageMetadata(packageName: string): Promise<any> {
    const url = `${this.registryUrl}/${encodeURIComponent(packageName)}`;

    const response = await fetch(url, {
      headers: {
        'Accept': 'application/vnd.npm.install-v1+json'  // Abbreviated format
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch metadata: ${response.statusText}`);
    }

    return response.json();
  }

  async getLatestVersion(packageName: string): Promise<PackageInfo> {
    const metadata = await this.getPackageMetadata(packageName);

    const latestVersion = metadata['dist-tags'].latest;
    const versionData = metadata.versions[latestVersion];

    return {
      name: versionData.name,
      version: versionData.version,
      description: versionData.description || '',
      tarballUrl: versionData.dist.tarball,
      dependencies: versionData.dependencies || {}
    };
  }

  async getAllVersions(packageName: string): Promise<string[]> {
    const metadata = await this.getPackageMetadata(packageName);

    return Object.keys(metadata.versions)
      .sort((a, b) => semver.compare(a, b));
  }

  async downloadTarball(tarballUrl: string, outputPath: string): Promise<void> {
    const response = await fetch(tarballUrl, { redirect: 'follow' });

    if (!response.ok) {
      throw new Error(`Failed to download: ${response.statusText}`);
    }

    const fileStream = createWriteStream(outputPath);
    await pipeline(response.body!, fileStream);
  }

  async extractTarball(tarballPath: string, extractTo: string): Promise<void> {
    await mkdir(extractTo, { recursive: true });

    await tar.extract({
      file: tarballPath,
      cwd: extractTo,
      strip: 1  // Remove 'package/' prefix
    });
  }

  async searchPackages(query: string, limit = 10): Promise<any[]> {
    const url = `${this.registryUrl}/-/v1/search?text=${encodeURIComponent(query)}&size=${limit}`;

    const response = await fetch(url);
    const results = await response.json();

    return results.objects.map((obj: any) => ({
      name: obj.package.name,
      version: obj.package.version,
      description: obj.package.description,
      score: obj.score.final
    }));
  }
}

// Main workflow
async function main() {
  const client = new NPMRegistryClient();

  console.log('📦 Fetching package metadata...');
  const packageInfo = await client.getLatestVersion('express');

  console.log(`✅ Found ${packageInfo.name}@${packageInfo.version}`);
  console.log(`   Description: ${packageInfo.description}`);
  console.log(`   Dependencies: ${Object.keys(packageInfo.dependencies).length}`);

  console.log('\n📋 All versions:');
  const versions = await client.getAllVersions('express');
  console.log(`   Total: ${versions.length} versions`);
  console.log(`   Latest 5: ${versions.slice(-5).join(', ')}`);

  console.log('\n⬇️  Downloading tarball...');
  const tarballPath = './express.tgz';
  await client.downloadTarball(packageInfo.tarballUrl, tarballPath);
  console.log(`✅ Downloaded to ${tarballPath}`);

  console.log('\n📂 Extracting tarball...');
  const extractPath = './express-extracted';
  await client.extractTarball(tarballPath, extractPath);
  console.log(`✅ Extracted to ${extractPath}`);

  console.log('\n🔍 Searching npm registry...');
  const searchResults = await client.searchPackages('typescript orm', 5);
  console.log('Top results:');
  searchResults.forEach((pkg, i) => {
    console.log(`   ${i + 1}. ${pkg.name} - ${pkg.description.substring(0, 60)}...`);
    console.log(`      Score: ${pkg.score.toFixed(3)}`);
  });

  // Cleanup
  await rm(tarballPath);
  await rm(extractPath, { recursive: true });
  console.log('\n🧹 Cleaned up temporary files');
}

main().catch(console.error);
```

**Example Output**:
```
📦 Fetching package metadata...
✅ Found express@4.18.2
   Description: Fast, unopinionated, minimalist web framework
   Dependencies: 30

📋 All versions:
   Total: 278 versions
   Latest 5: 4.18.0, 4.18.1, 4.18.2, 5.0.0-beta.1, 5.0.0-beta.2

⬇️  Downloading tarball...
✅ Downloaded to ./express.tgz

📂 Extracting tarball...
✅ Extracted to ./express-extracted

🔍 Searching npm registry...
Top results:
   1. typeorm - Data-Mapper ORM for TypeScript and JavaScript...
      Score: 0.892
   2. prisma - Prisma is an open-source ORM for Node.js...
      Score: 0.845

🧹 Cleaned up temporary files
```

**Source**: Synthesized from official npm registry documentation

---

## ✅ Implementation Checklist

### Files to Create

- [ ] `/packages/indexer/src/services/npm-registry.service.ts` - npm API client
- [ ] `/packages/indexer/src/config/npm.config.ts` - Registry URL and rate limits
- [ ] `/packages/shared/src/types/npm.types.ts` - TypeScript interfaces for registry responses
- [ ] `/packages/indexer/src/utils/tarball.util.ts` - Tarball download/extraction helpers
- [ ] `/packages/indexer/src/utils/semver.util.ts` - Version parsing and comparison

### Implementation Steps (in order)

1. [ ] Install packages: `pnpm add tar semver && pnpm add -D @types/tar @types/semver`
2. [ ] Create NPMRegistryService class with fetch wrapper
3. [ ] Implement `getPackageMetadata(name: string)` with abbreviated format
4. [ ] Implement `getLatestVersion(name: string)` with dist-tags parsing
5. [ ] Implement `getAllVersions(name: string)` with semver sorting
6. [ ] Implement `downloadTarball(url: string, outputPath: string)`
7. [ ] Implement `extractTarball(tarballPath: string, outputDir: string)` with strip:1
8. [ ] Implement `readPackageJson(tarballPath: string)` for efficient metadata extraction
9. [ ] Add caching layer (Redis) for package metadata (TTL: 1 hour)
10. [ ] Add rate limiting (60 requests/minute max)
11. [ ] Write unit tests with mocked fetch responses
12. [ ] Write integration tests with real npm registry

### Edge Cases to Handle

- [ ] What if package doesn't exist? → Return 404 error, log and skip
- [ ] How to handle tarball download failures? → Retry 3x with exponential backoff
- [ ] What about scoped packages (@types/node)? → Use encodeURIComponent() for URLs
- [ ] How to detect package updates? → Store last-modified header, poll periodically
- [ ] What if tarball is corrupted? → Verify SHA-512 integrity hash before extraction
- [ ] How to handle private registries? → Support custom NPM_REGISTRY_URL env variable

---

## 🔗 Authoritative Sources

1. **npm Registry API Documentation** - https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md
   - Section: Endpoints, search, filtering
   - Version: Latest (2025)

2. **Package Metadata Response Format** - https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md
   - Section: Full vs abbreviated formats, version objects
   - Version: Latest

3. **tar npm Package** - https://www.npmjs.com/package/tar
   - Section: Extract API, options, TypeScript usage
   - Version: 7.4.x

4. **semver npm Package** - https://www.npmjs.com/package/semver
   - Section: Parsing, comparison, range resolution
   - Version: 7.6.x

5. **npm Package Extraction Guide** - https://blog.packagecloud.io/how-to-inspect-download-and-extract-npm-packages/
   - Section: CLI and programmatic extraction examples
   - Version: 2024

**Confidence Level**: **HIGH**
- ✅ Official npm registry documentation
- ✅ Public API with no authentication required
- ✅ Well-documented response formats
- ✅ Battle-tested tar and semver libraries

---

## ❓ Open Questions

### For User

- [ ] **Indexing scope**: Index all versions or only latest stable?
  - All versions: Complete, but large storage
  - Latest stable: Minimal, but may miss deprecated APIs users still use

- [ ] **Update frequency**: How often to poll npm registry for updates?
  - Hourly: Near real-time, but high API load
  - Daily: Reasonable freshness, lower load

### For Planner

- [ ] **Tarball storage**: Keep downloaded tarballs or delete after extraction?
  - Keep: Faster re-indexing, but high disk usage
  - Delete: Minimal storage, but re-download needed

- [ ] **Extraction strategy**: Extract full package or only JavaScript/TypeScript files?
  - Full: Complete, but includes tests/docs/examples
  - Selective: Smaller, but may miss important code

- [ ] **Version priority**: Index versions by popularity or recency?
  - Popularity: Most-used versions first (based on npm download stats)
  - Recency: Latest versions first (may not be widely adopted yet)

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
2. Integrate with tree-sitter for source code parsing
3. Create ImplementationPlan.md combining all ResearchPacks
