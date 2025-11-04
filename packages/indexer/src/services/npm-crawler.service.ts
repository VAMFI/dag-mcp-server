/**
 * npm Registry Crawler Service
 *
 * Fetches package metadata and downloads source files from npm registry.
 */

import * as tar from 'tar';
import { Readable } from 'node:stream';
import { Buffer } from 'node:buffer';

/**
 * npm package metadata structure
 */
export interface NPMPackageMetadata {
  name: string;
  'dist-tags': {
    latest: string;
    [tag: string]: string;
  };
  versions: {
    [version: string]: {
      version: string;
      dist: {
        tarball: string;
      };
      repository?: {
        url: string;
      };
      [key: string]: unknown;
    };
  };
  [key: string]: unknown;
}

/**
 * Extracted source file
 */
export interface SourceFile {
  /** File path within package */
  path: string;
  /** File content */
  content: string;
  /** File extension */
  extension: string;
}

/**
 * npm Registry Crawler
 */
export class NPMCrawlerService {
  private readonly registryUrl = 'https://registry.npmjs.org';

  /**
   * Fetch package metadata from npm registry
   *
   * @param packageName - Name of the npm package
   * @returns Package metadata
   */
  async fetchPackageMetadata(packageName: string): Promise<NPMPackageMetadata> {
    const url = `${this.registryUrl}/${packageName}`;

    try {
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(
          `Failed to fetch package metadata: ${response.status} ${response.statusText}`
        );
      }

      const metadata = await response.json() as NPMPackageMetadata;
      return metadata;
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        throw new Error(`Package not found: ${packageName}`);
      }
      throw error;
    }
  }

  /**
   * List all versions of a package
   *
   * @param packageName - Name of the npm package
   * @returns Array of version strings
   */
  async listVersions(packageName: string): Promise<string[]> {
    const metadata = await this.fetchPackageMetadata(packageName);
    return Object.keys(metadata.versions);
  }

  /**
   * Download tarball for a specific package version
   *
   * @param packageName - Name of the npm package
   * @param version - Specific version to download
   * @returns Buffer containing tarball data
   */
  async downloadTarball(
    packageName: string,
    version: string
  ): Promise<Buffer> {
    const metadata = await this.fetchPackageMetadata(packageName);
    const versionInfo = metadata.versions[version];

    if (!versionInfo) {
      throw new Error(`Version ${version} not found for package ${packageName}`);
    }

    const tarballUrl = versionInfo.dist.tarball;

    try {
      const response = await fetch(tarballUrl);

      if (!response.ok) {
        throw new Error(
          `Failed to download tarball: ${response.status} ${response.statusText}`
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to download tarball: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Extract TypeScript and JavaScript source files from tarball
   *
   * @param tarballBuffer - Buffer containing tarball data
   * @returns Array of extracted source files
   */
  async extractSourceFiles(tarballBuffer: Buffer): Promise<SourceFile[]> {
    const files: SourceFile[] = [];

    // Create readable stream from buffer
    const stream = Readable.from(tarballBuffer);

    // Parse tarball and extract files
    await new Promise<void>((resolve, reject) => {
      const parser = new tar.Parser({
        onentry: (entry: tar.ReadEntry) => {
          const path = entry.path;

          // Only extract TypeScript, JavaScript, and documentation files
          if (
            path.endsWith('.ts') ||
            path.endsWith('.js') ||
            path.endsWith('.d.ts') ||
            path.endsWith('.md')
          ) {
            const chunks: Buffer[] = [];

            entry.on('data', (chunk: Buffer) => {
              chunks.push(chunk);
            });

            entry.on('end', () => {
              const content = Buffer.concat(chunks).toString('utf-8');
              const extension = path.split('.').pop() || '';

              files.push({
                path,
                content,
                extension,
              });
            });
          } else {
            entry.resume(); // Skip non-source files
          }
        },
        onwarn: (message: string) => {
          console.warn('Tarball extraction warning:', message);
        },
      });

      stream.pipe(parser);

      parser.on('finish', () => resolve());
      parser.on('error', (error: Error) => reject(error));
    });

    return files;
  }
}
