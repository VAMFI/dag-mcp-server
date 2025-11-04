/**
 * Core type definitions for DAG (Documentation Augmented Generation)
 */

/**
 * Represents a semantic chunk of code or documentation
 * indexed in the vector database
 */
export interface CodeChunk {
  /** Unique identifier for the chunk */
  id: string;

  /** The actual text content (code or documentation) */
  content: string;

  /** Type of content */
  contentType: 'documentation' | 'code';

  /** Programming language (for code chunks) */
  language?: string;

  /** Library/package name */
  library: string;

  /** Library version */
  version: string;

  /** File path within the library */
  filePath?: string;

  /** AST node type (function, class, interface, etc.) */
  astNodeType?: string;

  /** Function name (if chunk is a function) */
  functionName?: string;

  /** Class name (if chunk is a class or method) */
  className?: string;

  /** Start line number in source file */
  startLine?: number;

  /** End line number in source file */
  endLine?: number;

  /** Vector embedding for semantic search */
  embedding: number[];

  /** Additional metadata */
  metadata: Record<string, unknown>;

  /** When this chunk was indexed */
  indexedAt: Date;
}

/**
 * Represents a library version with metadata
 */
export interface LibraryVersion {
  /** Library/package name */
  library: string;

  /** Version string (semver) */
  version: string;

  /** Release date */
  releaseDate: Date;

  /** Is this a stable release? */
  isStable: boolean;

  /** Is this version deprecated? */
  isDeprecated: boolean;

  /** npm download URL for tarball */
  downloadUrl?: string;

  /** Repository URL */
  repositoryUrl?: string;

  /** Additional version metadata */
  metadata: Record<string, unknown>;
}

/**
 * Options for semantic search queries
 */
export interface SearchOptions {
  /** Search query text */
  query: string;

  /** Filter by library name */
  library?: string;

  /** Filter by specific version */
  version?: string;

  /** Filter by content type */
  contentType?: 'documentation' | 'code';

  /** Filter by programming language */
  language?: string;

  /** Maximum number of results */
  limit?: number;

  /** Minimum similarity score (0-1) */
  minScore?: number;

  /** Weight for vector search (0-1, default 0.7) */
  vectorWeight?: number;

  /** Weight for keyword search (0-1, default 0.3) */
  keywordWeight?: number;
}

/**
 * Result of API validation
 */
export interface ValidationResult {
  /** Is the API valid and available? */
  isValid: boolean;

  /** Library name */
  library: string;

  /** Library version */
  version: string;

  /** API name (function, class, etc.) */
  apiName: string;

  /** Is this API deprecated? */
  isDeprecated: boolean;

  /** Deprecation message if deprecated */
  deprecationMessage?: string;

  /** Suggested alternative API if deprecated */
  suggestedAlternative?: string;

  /** API signature */
  signature?: string;

  /** Error message if validation failed */
  errorMessage?: string;
}

/**
 * Version comparison result
 */
export interface VersionComparison {
  /** Library name */
  library: string;

  /** First version */
  version1: string;

  /** Second version */
  version2: string;

  /** Added APIs in version2 */
  addedApis: string[];

  /** Removed APIs in version2 */
  removedApis: string[];

  /** Changed APIs in version2 */
  changedApis: string[];

  /** Deprecated APIs in version2 */
  deprecatedApis: string[];

  /** Breaking changes between versions */
  breakingChanges: string[];
}
