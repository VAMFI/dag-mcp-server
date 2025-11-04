/**
 * MCP Server for DAG - Documentation and API Gateway
 *
 * Provides library documentation indexing and retrieval via Model Context Protocol.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { QdrantService } from '@vamfi/dag-indexer';

export interface MCPServerConfig {
  name: string;
  version: string;
  qdrantUrl: string;
  qdrantApiKey?: string;
}

export interface HealthCheckResult {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: number;
  details?: {
    qdrant?: string;
    [key: string]: any;
  };
}

/**
 * MCP Server implementation for DAG
 */
export class MCPServer {
  public readonly name: string;
  public readonly version: string;
  private server: Server;
  private qdrant: QdrantService;
  private transport?: StdioServerTransport;

  constructor(config: MCPServerConfig) {
    this.name = config.name;
    this.version = config.version;

    // Initialize MCP Server
    this.server = new Server(
      {
        name: config.name,
        version: config.version,
      },
      {
        capabilities: {
          resources: {},
          tools: {},
        },
      }
    );

    // Initialize Qdrant client
    this.qdrant = new QdrantService({
      url: config.qdrantUrl,
      apiKey: config.qdrantApiKey,
    });

    // Setup error handling
    this.server.onerror = (error) => {
      this.log(`Server error: ${error.message}`, 'error');
    };

    process.on('SIGINT', async () => {
      await this.close();
      process.exit(0);
    });
  }

  /**
   * Health check for monitoring
   */
  async healthCheck(): Promise<HealthCheckResult> {
    const timestamp = Date.now();

    try {
      // Check Qdrant connection
      const qdrantConnected = await this.qdrant.connect();

      if (qdrantConnected) {
        return {
          status: 'healthy',
          timestamp,
          details: {
            qdrant: 'connected',
          },
        };
      } else {
        return {
          status: 'degraded',
          timestamp,
          details: {
            qdrant: 'disconnected',
          },
        };
      }
    } catch (error) {
      this.log(`Health check failed: ${error instanceof Error ? error.message : String(error)}`, 'error');

      return {
        status: 'unhealthy',
        timestamp,
        details: {
          error: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  /**
   * Start the MCP server with stdio transport
   */
  async start(): Promise<void> {
    this.log('Starting MCP server...', 'info');

    // Perform health check
    const health = await this.healthCheck();
    this.log(`Health check: ${health.status}`, health.status === 'healthy' ? 'info' : 'warn');

    // Create stdio transport
    this.transport = new StdioServerTransport();

    // Connect server to transport
    await this.server.connect(this.transport);

    this.log(`${this.name} v${this.version} started successfully`, 'info');
  }

  /**
   * Graceful shutdown
   */
  async close(): Promise<void> {
    this.log('Shutting down MCP server...', 'info');

    try {
      if (this.transport) {
        await this.server.close();
        this.transport = undefined;
      }

      this.log('MCP server shut down gracefully', 'info');
    } catch (error) {
      this.log(`Error during shutdown: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  /**
   * Log to stderr (MCP compliance - stdout is reserved for protocol)
   */
  log(message: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${level.toUpperCase()}] ${message}\n`;

    process.stderr.write(logMessage);
  }
}
