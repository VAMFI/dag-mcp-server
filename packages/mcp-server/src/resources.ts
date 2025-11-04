/**
 * MCP Resources Provider for DAG
 *
 * Provides three resource types:
 * 1. dag://library-docs/{library}/{version} - Complete library documentation
 * 2. dag://api-signature/{library}/{function} - Specific API signatures
 * 3. dag://library-versions/{library} - Available versions for a library
 */

import { QdrantService } from '@vamfi/dag-indexer';

export interface Resource {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface ResourceContent {
  uri: string;
  mimeType: string;
  text: string;
}

/**
 * Resource Provider for MCP
 */
export class ResourceProvider {
  constructor(
    private readonly qdrant: QdrantService
  ) {}

  /**
   * List all available resources
   */
  listResources(): Resource[] {
    return [
      {
        uri: 'dag://library-docs/{library}/{version}',
        name: 'Library Documentation',
        description: 'Complete documentation for a specific library version',
        mimeType: 'text/markdown',
      },
      {
        uri: 'dag://api-signature/{library}/{function}',
        name: 'API Signature',
        description: 'Function or class signature with type information',
        mimeType: 'text/markdown',
      },
      {
        uri: 'dag://library-versions/{library}',
        name: 'Library Versions',
        description: 'List of available versions for a library',
        mimeType: 'application/json',
      },
    ];
  }

  /**
   * Get resource content by URI
   */
  async getResource(uri: string): Promise<ResourceContent> {
    // Parse URI
    const parsed = this.parseURI(uri);

    switch (parsed.type) {
      case 'library-docs':
        return await this.getLibraryDocs(parsed.library!, parsed.version!);

      case 'api-signature':
        return await this.getAPISignature(parsed.library!, parsed.identifier!);

      case 'library-versions':
        return await this.getLibraryVersions(parsed.library!);

      default:
        throw new Error(`Unknown resource type: ${parsed.type}`);
    }
  }

  /**
   * Get library documentation
   */
  private async getLibraryDocs(library: string, version: string): Promise<ResourceContent> {
    // Search Qdrant for all chunks related to this library version
    // Use empty query to get all results for the library
    const dummyVector = new Array(1024).fill(0);

    const results = await this.qdrant.hybridSearch(
      'library-docs',
      '',
      dummyVector,
      {
        library,
        version,
        limit: 100,
      }
    );

    if (results.length === 0) {
      return {
        uri: `dag://library-docs/${library}/${version}`,
        mimeType: 'text/markdown',
        text: `# ${library} v${version}\n\nNo documentation found for this version.`,
      };
    }

    // Format results as markdown
    let markdown = `# ${library} v${version}\n\n`;
    markdown += `Documentation retrieved from indexed source code.\n\n`;

    // Group by file
    const byFile = new Map<string, any[]>();
    for (const result of results) {
      const filePath = result.payload.filePath as string || 'unknown';
      if (!byFile.has(filePath)) {
        byFile.set(filePath, []);
      }
      byFile.get(filePath)!.push(result);
    }

    // Format each file
    for (const [filePath, items] of byFile.entries()) {
      markdown += `## ${filePath}\n\n`;

      for (const item of items) {
        const content = item.payload.content as string;
        const language = item.payload.language as string || 'typescript';

        markdown += `\`\`\`${language}\n${content}\n\`\`\`\n\n`;
      }
    }

    return {
      uri: `dag://library-docs/${library}/${version}`,
      mimeType: 'text/markdown',
      text: markdown,
    };
  }

  /**
   * Get API signature for a specific function or class
   */
  private async getAPISignature(library: string, identifier: string): Promise<ResourceContent> {
    // Search for specific function/class by name
    const dummyVector = new Array(1024).fill(0);

    const results = await this.qdrant.hybridSearch(
      'library-docs',
      identifier,
      dummyVector,
      {
        library,
        limit: 10,
      }
    );

    if (results.length === 0) {
      return {
        uri: `dag://api-signature/${library}/${identifier}`,
        mimeType: 'text/markdown',
        text: `# ${identifier}\n\nNo API signature found in ${library}.`,
      };
    }

    // Find best match (highest score)
    const bestMatch = results[0];
    const content = bestMatch.payload.content as string;
    const language = bestMatch.payload.language as string || 'typescript';
    const astNodeType = bestMatch.payload.astNodeType as string;

    let markdown = `# ${identifier}\n\n`;
    markdown += `**Library:** ${library}\n\n`;
    markdown += `**Type:** ${astNodeType}\n\n`;
    markdown += `**Signature:**\n\n`;
    markdown += `\`\`\`${language}\n${content}\n\`\`\`\n\n`;

    // Include related signatures
    if (results.length > 1) {
      markdown += `## Related Signatures\n\n`;

      for (let i = 1; i < Math.min(results.length, 5); i++) {
        const related = results[i];
        const relatedContent = related.payload.content as string;

        markdown += `\`\`\`${language}\n${relatedContent}\n\`\`\`\n\n`;
      }
    }

    return {
      uri: `dag://api-signature/${library}/${identifier}`,
      mimeType: 'text/markdown',
      text: markdown,
    };
  }

  /**
   * Get available versions for a library
   */
  private async getLibraryVersions(library: string): Promise<ResourceContent> {
    // Query Qdrant for all versions of this library
    const dummyVector = new Array(1024).fill(0);

    const results = await this.qdrant.hybridSearch(
      'library-docs',
      '',
      dummyVector,
      {
        library,
        limit: 1000, // Get many results to find all versions
      }
    );

    // Extract unique versions
    const versions = new Set<string>();
    for (const result of results) {
      const version = result.payload.version as string;
      if (version) {
        versions.add(version);
      }
    }

    const versionList = Array.from(versions).sort();

    const jsonContent = JSON.stringify(
      {
        library,
        versions: versionList,
        count: versionList.length,
      },
      null,
      2
    );

    return {
      uri: `dag://library-versions/${library}`,
      mimeType: 'application/json',
      text: jsonContent,
    };
  }

  /**
   * Parse resource URI
   */
  private parseURI(uri: string): {
    type: string;
    library?: string;
    version?: string;
    identifier?: string;
  } {
    // Expected formats:
    // dag://library-docs/{library}/{version}
    // dag://api-signature/{library}/{identifier}
    // dag://library-versions/{library}

    if (!uri.startsWith('dag://')) {
      throw new Error('Invalid resource URI scheme. Expected dag://');
    }

    const path = uri.substring(6); // Remove 'dag://'
    const parts = path.split('/');

    if (parts.length < 2) {
      throw new Error('Invalid resource URI format');
    }

    const type = parts[0];

    switch (type) {
      case 'library-docs':
        if (parts.length !== 3) {
          throw new Error('Invalid resource URI format. Expected dag://library-docs/{library}/{version}');
        }
        return {
          type,
          library: parts[1],
          version: parts[2],
        };

      case 'api-signature':
        if (parts.length !== 3) {
          throw new Error('Invalid resource URI format. Expected dag://api-signature/{library}/{identifier}');
        }
        return {
          type,
          library: parts[1],
          identifier: parts[2],
        };

      case 'library-versions':
        if (parts.length !== 2) {
          throw new Error('Invalid resource URI format. Expected dag://library-versions/{library}');
        }
        return {
          type,
          library: parts[1],
        };

      default:
        throw new Error(`Unknown resource type: ${type}`);
    }
  }
}
