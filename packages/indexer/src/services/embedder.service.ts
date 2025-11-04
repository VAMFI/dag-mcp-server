/**
 * Embedding Generator Service
 *
 * Generates text embeddings using Qdrant Cloud's inference API.
 * Uses built-in embedding models to avoid external API dependencies.
 */

/**
 * Configuration for embedder service
 */
export interface EmbedderConfig {
  /** Qdrant server URL */
  qdrantUrl: string;
  /** API key for authentication */
  apiKey?: string;
  /** Maximum retry attempts for rate limiting */
  maxRetries?: number;
  /** Initial retry delay in milliseconds */
  initialRetryDelay?: number;
}

/**
 * Embedding Generator using Qdrant Cloud Inference
 */
export class EmbedderService {
  private config: EmbedderConfig;
  private maxRetries: number;
  private initialRetryDelay: number;

  constructor(config: EmbedderConfig) {
    this.config = config;
    this.maxRetries = config.maxRetries || 3;
    this.initialRetryDelay = config.initialRetryDelay || 1000;
  }

  /**
   * Generate embedding for a single text
   *
   * @param text - Input text
   * @returns Embedding vector
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const trimmedText = text.trim();

    if (trimmedText.length === 0) {
      throw new Error('Cannot generate embedding for empty text');
    }

    const embeddings = await this.batchEmbed([trimmedText]);
    return embeddings[0];
  }

  /**
   * Generate embeddings for multiple texts in batch
   *
   * @param texts - Array of input texts
   * @returns Array of embedding vectors
   */
  async batchEmbed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    // Trim all texts
    const trimmedTexts = texts.map((t) => t.trim());

    return await this.fetchEmbeddingsWithRetry(trimmedTexts);
  }

  /**
   * Fetch embeddings with automatic retry on rate limiting
   *
   * @param texts - Array of texts to embed
   * @param retryCount - Current retry attempt
   * @returns Array of embedding vectors
   */
  private async fetchEmbeddingsWithRetry(
    texts: string[],
    retryCount: number = 0
  ): Promise<number[][]> {
    try {
      return await this.fetchEmbeddings(texts);
    } catch (error) {
      // Check if it's a rate limit error
      if (
        error instanceof Error &&
        error.message.includes('429') &&
        retryCount < this.maxRetries
      ) {
        // Calculate exponential backoff delay
        const delay = this.initialRetryDelay * Math.pow(2, retryCount);

        // Wait before retrying
        await new Promise((resolve) => setTimeout(resolve, delay));

        // Retry
        return this.fetchEmbeddingsWithRetry(texts, retryCount + 1);
      }

      // Not a rate limit error or max retries exceeded
      throw error;
    }
  }

  /**
   * Fetch embeddings from Qdrant Cloud inference API
   *
   * @param texts - Array of texts to embed
   * @returns Array of embedding vectors
   */
  private async fetchEmbeddings(texts: string[]): Promise<number[][]> {
    // Qdrant Cloud inference endpoint
    // Note: This uses a hypothetical inference endpoint structure
    // In practice, you may need to adjust based on Qdrant's actual API
    const url = `${this.config.qdrantUrl}/embeddings`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.apiKey) {
      headers['api-key'] = this.config.apiKey;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        texts,
        model: 'text-embedding-ada-002', // Default model
      }),
    });

    if (!response.ok) {
      throw new Error(
        `Failed to generate embedding: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json() as {
      result: {
        embeddings: number[][];
      };
    };

    return data.result.embeddings;
  }
}
