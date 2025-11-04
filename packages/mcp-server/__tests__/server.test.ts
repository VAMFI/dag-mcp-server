import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import { MCPServer } from '../src/server.js';

describe('MCPServer', () => {
  let server: MCPServer;

  beforeEach(() => {
    server = new MCPServer({
      name: 'test-dag-server',
      version: '0.1.0',
      qdrantUrl: 'http://localhost:6333',
      qdrantApiKey: 'test-key'
    });
  });

  afterEach(async () => {
    if (server) {
      await server.close();
    }
  });

  it('should create MCP server with correct configuration', () => {
    assert.ok(server);
    assert.strictEqual(server.name, 'test-dag-server');
    assert.strictEqual(server.version, '0.1.0');
  });

  it('should have health check capability', async () => {
    const health = await server.healthCheck();

    assert.strictEqual(typeof health.status, 'string');
    assert.ok(['healthy', 'degraded', 'unhealthy'].includes(health.status));
    assert.strictEqual(typeof health.timestamp, 'number');
  });

  it('should report healthy when Qdrant is available', async () => {
    // Mock Qdrant connection success
    const mockQdrant = {
      connect: async () => true
    };

    server['qdrant'] = mockQdrant as any;

    const health = await server.healthCheck();
    assert.strictEqual(health.status, 'healthy');
    assert.ok(health.details);
    assert.strictEqual(health.details.qdrant, 'connected');
  });

  it('should report degraded when Qdrant is unavailable', async () => {
    // Mock Qdrant connection failure
    const mockQdrant = {
      connect: async () => false
    };

    server['qdrant'] = mockQdrant as any;

    const health = await server.healthCheck();
    assert.strictEqual(health.status, 'degraded');
    assert.ok(health.details);
    assert.strictEqual(health.details.qdrant, 'disconnected');
  });

  it('should handle initialization errors gracefully', async () => {
    const errorConfig = {
      name: 'test-server',
      version: '0.1.0',
      qdrantUrl: '', // Invalid URL
      qdrantApiKey: ''
    };

    const errorServer = new MCPServer(errorConfig);

    // Should not throw, but health check should report issues
    const health = await errorServer.healthCheck();
    assert.ok(['degraded', 'unhealthy'].includes(health.status));

    await errorServer.close();
  });

  it('should log to stderr for MCP compliance', () => {
    const originalWrite = process.stderr.write;
    const logOutput: string[] = [];

    // Capture stderr
    process.stderr.write = ((data: any) => {
      logOutput.push(data.toString());
      return true;
    }) as any;

    server.log('Test message');

    process.stderr.write = originalWrite;

    assert.ok(logOutput.length > 0);
    assert.ok(logOutput[0].includes('Test message'));
  });

  it('should support graceful shutdown', async () => {
    await server.close();

    // Should be able to call close multiple times safely
    await server.close();
  });
});
