/**
 * MCP Tools Provider for DAG
 *
 * Provides three tools:
 * 1. search_library - Semantic search across library documentation
 * 2. validate_api - Validate API usage against indexed signatures
 * 3. compare_versions - Compare API differences between versions
 */

import { QdrantService, EmbedderService } from '@vamfi/dag-indexer';

export interface Tool {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

export interface SearchResult {
  content: string;
  score: number;
  metadata: {
    library: string;
    version?: string;
    filePath?: string;
    functionName?: string;
    className?: string;
  };
}

export interface ValidationResult {
  valid: boolean;
  explanation: string;
  suggestions?: string[];
}

export interface VersionComparison {
  library: string;
  version1: string;
  version2: string;
  differences: {
    added: string[];
    removed: string[];
    modified: string[];
  };
}

/**
 * Tool Provider for MCP
 */
export class ToolProvider {
  constructor(
    private readonly qdrant: QdrantService,
    private readonly embedder: EmbedderService
  ) {}

  /**
   * List all available tools
   */
  listTools(): Tool[] {
    return [
      {
        name: 'search_library',
        description: 'Semantic search across library documentation and code',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Natural language search query',
            },
            library: {
              type: 'string',
              description: 'Library name to search within',
            },
            version: {
              type: 'string',
              description: 'Optional specific version',
            },
            limit: {
              type: 'number',
              description: 'Maximum number of results (default: 10)',
              default: 10,
            },
          },
          required: ['query', 'library'],
        },
      },
      {
        name: 'validate_api',
        description: 'Validate API usage against library signatures',
        inputSchema: {
          type: 'object',
          properties: {
            library: {
              type: 'string',
              description: 'Library name',
            },
            apiCall: {
              type: 'string',
              description: 'API call to validate (code snippet)',
            },
            version: {
              type: 'string',
              description: 'Library version',
            },
          },
          required: ['library', 'apiCall'],
        },
      },
      {
        name: 'compare_versions',
        description: 'Compare API differences between two library versions',
        inputSchema: {
          type: 'object',
          properties: {
            library: {
              type: 'string',
              description: 'Library name',
            },
            version1: {
              type: 'string',
              description: 'First version to compare',
            },
            version2: {
              type: 'string',
              description: 'Second version to compare',
            },
          },
          required: ['library', 'version1', 'version2'],
        },
      },
    ];
  }

  /**
   * Call a tool with arguments
   */
  async callTool(name: string, args: Record<string, any>): Promise<any> {
    switch (name) {
      case 'search_library':
        return await this.searchLibrary(args);

      case 'validate_api':
        return await this.validateAPI(args);

      case 'compare_versions':
        return await this.compareVersions(args);

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  /**
   * Search library documentation and code
   */
  private async searchLibrary(args: Record<string, any>): Promise<{ results: SearchResult[] }> {
    // Validate required arguments
    if (!args.query) {
      throw new Error('Missing required parameter: query');
    }
    if (!args.library) {
      throw new Error('Missing required parameter: library');
    }

    const query = args.query as string;
    const library = args.library as string;
    const version = args.version as string | undefined;
    const limit = (args.limit as number) || 10;

    // Generate embedding for query
    const queryEmbedding = await this.embedder.generateEmbedding(query);

    // Search Qdrant
    const filters: any = { library, limit };
    if (version) {
      filters.version = version;
    }

    const searchResults = await this.qdrant.hybridSearch(
      'library-docs',
      query,
      queryEmbedding,
      filters
    );

    // Format results
    const results: SearchResult[] = searchResults.map((result) => ({
      content: result.payload.content as string,
      score: result.score,
      metadata: {
        library: result.payload.library as string,
        version: result.payload.version as string | undefined,
        filePath: result.payload.filePath as string | undefined,
        functionName: result.payload.functionName as string | undefined,
        className: result.payload.className as string | undefined,
      },
    }));

    return { results };
  }

  /**
   * Validate API usage
   */
  private async validateAPI(args: Record<string, any>): Promise<ValidationResult> {
    // Validate required arguments
    if (!args.library) {
      throw new Error('Missing required parameter: library');
    }
    if (!args.apiCall) {
      throw new Error('Missing required parameter: apiCall');
    }

    const library = args.library as string;
    const apiCall = args.apiCall as string;
    const version = args.version as string | undefined;

    // Extract function name from API call (simple regex)
    const functionMatch = apiCall.match(/(\w+)\s*\(/);
    if (!functionMatch) {
      return {
        valid: false,
        explanation: 'Could not extract function name from API call',
        suggestions: ['Provide a valid function call like: functionName(args)'],
      };
    }

    const functionName = functionMatch[1];

    // Search for the API signature
    const queryEmbedding = await this.embedder.generateEmbedding(functionName);
    const filters: any = { library, limit: 5 };
    if (version) {
      filters.version = version;
    }

    const results = await this.qdrant.hybridSearch(
      'library-docs',
      functionName,
      queryEmbedding,
      filters
    );

    if (results.length === 0) {
      return {
        valid: false,
        explanation: `Function '${functionName}' not found in ${library}${version ? ` v${version}` : ''}`,
        suggestions: ['Check the function name spelling', 'Verify the library version'],
      };
    }

    // Simple validation: check if function exists
    const bestMatch = results[0];
    const signature = bestMatch.payload.content as string;

    return {
      valid: true,
      explanation: `Found matching signature for '${functionName}' in ${library}`,
      suggestions: [
        `Signature: ${signature}`,
        `Score: ${(bestMatch.score * 100).toFixed(1)}%`,
      ],
    };
  }

  /**
   * Compare versions
   */
  private async compareVersions(args: Record<string, any>): Promise<VersionComparison> {
    // Validate required arguments
    if (!args.library) {
      throw new Error('Missing required parameter: library');
    }
    if (!args.version1) {
      throw new Error('Missing required parameter: version1');
    }
    if (!args.version2) {
      throw new Error('Missing required parameter: version2');
    }

    const library = args.library as string;
    const version1 = args.version1 as string;
    const version2 = args.version2 as string;

    // Fetch all APIs for both versions
    const dummyVector = new Array(1024).fill(0);

    const v1Results = await this.qdrant.hybridSearch(
      'library-docs',
      '',
      dummyVector,
      {
        library,
        version: version1,
        limit: 1000,
      }
    );

    const v2Results = await this.qdrant.hybridSearch(
      'library-docs',
      '',
      dummyVector,
      {
        library,
        version: version2,
        limit: 1000,
      }
    );

    // Extract function/class names
    const v1APIs = new Set<string>();
    const v2APIs = new Set<string>();

    for (const result of v1Results) {
      const name = (result.payload.functionName || result.payload.className) as string;
      if (name) {
        v1APIs.add(name);
      }
    }

    for (const result of v2Results) {
      const name = (result.payload.functionName || result.payload.className) as string;
      if (name) {
        v2APIs.add(name);
      }
    }

    // Find differences
    const added: string[] = [];
    const removed: string[] = [];

    for (const api of v2APIs) {
      if (!v1APIs.has(api)) {
        added.push(api);
      }
    }

    for (const api of v1APIs) {
      if (!v2APIs.has(api)) {
        removed.push(api);
      }
    }

    return {
      library,
      version1,
      version2,
      differences: {
        added,
        removed,
        modified: [], // Would require deeper analysis
      },
    };
  }
}
