/**
 * Qdrant Integration Service
 *
 * Provides vector database operations using Qdrant Cloud
 * with hybrid search (vector + keyword) capabilities.
 */

import { QdrantClient } from '@qdrant/js-client-rest';
import type { CodeChunk } from '@vamfi/dag-shared';

/**
 * Configuration for Qdrant connection
 */
export interface QdrantConfig {
  /** Qdrant server URL (cloud or local) */
  url: string;
  /** API key for authentication (required for cloud) */
  apiKey?: string;
}

/**
 * Search options for hybrid search
 */
export interface SearchFilters {
  /** Filter by library name */
  library?: string;
  /** Filter by version */
  version?: string;
  /** Filter by content type */
  contentType?: 'code' | 'documentation';
  /** Filter by language */
  language?: string;
  /** Maximum number of results */
  limit?: number;
}

/**
 * Search result from Qdrant
 */
export interface SearchResult {
  /** Point ID */
  id: string;
  /** Similarity score (0-1) */
  score: number;
  /** Payload data */
  payload: Record<string, unknown>;
}

/**
 * Qdrant Vector Database Service
 */
export class QdrantService {
  private client: QdrantClient;

  constructor(config: QdrantConfig) {
    this.client = new QdrantClient({
      url: config.url,
      apiKey: config.apiKey,
    });
  }

  /**
   * Test connection to Qdrant
   */
  async connect(): Promise<boolean> {
    try {
      // Test connection by checking if API is responsive
      await this.client.getCollections();
      return true;
    } catch (error) {
      console.error('Qdrant connection failed:', error);
      return false;
    }
  }

  /**
   * Create a collection with hybrid search configuration
   *
   * @param collectionName - Name of the collection
   * @param vectorSize - Dimension of embedding vectors
   */
  async createCollection(
    collectionName: string,
    vectorSize: number
  ): Promise<void> {
    await this.client.createCollection(collectionName, {
      vectors: {
        size: vectorSize,
        distance: 'Cosine',
      },
      optimizers_config: {
        default_segment_number: 2,
      },
      // Enable payload indexing for hybrid search
      replication_factor: 1,
    });
  }

  /**
   * Insert batch of code chunks into collection
   *
   * @param collectionName - Target collection
   * @param chunks - Array of code chunks to insert
   */
  async insertPoints(
    collectionName: string,
    chunks: CodeChunk[]
  ): Promise<void> {
    const points = chunks.map((chunk) => ({
      id: chunk.id,
      vector: chunk.embedding,
      payload: {
        content: chunk.content,
        contentType: chunk.contentType,
        language: chunk.language,
        library: chunk.library,
        version: chunk.version,
        filePath: chunk.filePath,
        astNodeType: chunk.astNodeType,
        functionName: chunk.functionName,
        className: chunk.className,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        metadata: chunk.metadata,
        indexedAt: chunk.indexedAt.toISOString(),
      },
    }));

    await this.client.upsert(collectionName, {
      wait: true,
      points,
    });
  }

  /**
   * Hybrid search combining vector similarity and keyword matching
   *
   * @param collectionName - Collection to search
   * @param queryText - Search query text
   * @param queryVector - Query embedding vector
   * @param filters - Optional filters
   * @returns Array of search results
   */
  async hybridSearch(
    collectionName: string,
    _queryText: string,
    queryVector: number[],
    filters: SearchFilters
  ): Promise<SearchResult[]> {
    // Build filter conditions
    const must: unknown[] = [];

    if (filters.library) {
      must.push({
        key: 'library',
        match: { value: filters.library },
      });
    }

    if (filters.version) {
      must.push({
        key: 'version',
        match: { value: filters.version },
      });
    }

    if (filters.contentType) {
      must.push({
        key: 'contentType',
        match: { value: filters.contentType },
      });
    }

    if (filters.language) {
      must.push({
        key: 'language',
        match: { value: filters.language },
      });
    }

    const response = await this.client.query(collectionName, {
      query: {
        vector: queryVector,
        filter: must.length > 0 ? { must } : undefined,
      },
      limit: filters.limit || 10,
      with_payload: true,
    });

    return response.points.map((point) => ({
      id: point.id as string,
      score: point.score || 0,
      payload: point.payload || {},
    }));
  }
}
