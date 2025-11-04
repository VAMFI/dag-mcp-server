#!/usr/bin/env node

/**
 * DAG MCP Server Entry Point
 *
 * Library Documentation and API Gateway MCP Server
 */

import { MCPServer } from './server.js';

// Load configuration from environment variables
const config = {
  name: process.env.MCP_SERVER_NAME || 'dag-mcp-server',
  version: process.env.MCP_SERVER_VERSION || '0.1.0',
  qdrantUrl: process.env.QDRANT_URL || 'http://localhost:6333',
  qdrantApiKey: process.env.QDRANT_API_KEY,
};

// Create and start server
const server = new MCPServer(config);

server
  .start()
  .catch((error) => {
    server.log(`Failed to start server: ${error.message}`, 'error');
    process.exit(1);
  });

export { MCPServer };
export type { MCPServerConfig, HealthCheckResult } from './server.js';
