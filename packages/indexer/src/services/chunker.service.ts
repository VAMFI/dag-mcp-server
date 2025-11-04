/**
 * Semantic Chunker Service
 *
 * Splits documentation and code into semantic chunks for embedding.
 * - Documentation: Split by markdown headers
 * - Code: Split by AST nodes (functions, classes)
 */

import { randomUUID } from 'node:crypto';
import type { Tree, SyntaxNode } from 'tree-sitter';
import type { CodeChunk } from '@vamfi/dag-shared';

/**
 * Documentation chunk with header info
 */
export interface DocChunk {
  content: string;
  header?: string;
  level?: number;
}

/**
 * Code chunk with AST info
 */
export interface ParsedCodeChunk {
  content: string;
  name?: string;
  astNodeType: string;
  startLine: number;
  endLine: number;
}

/**
 * Parameters for creating a CodeChunk
 */
export interface CodeChunkParams {
  content: string;
  contentType: 'code' | 'documentation';
  language?: string;
  library: string;
  version: string;
  filePath?: string;
  astNodeType?: string;
  functionName?: string;
  className?: string;
  startLine?: number;
  endLine?: number;
  embedding: number[];
  metadata: Record<string, unknown>;
}

/**
 * Semantic Chunker
 */
export class ChunkerService {
  /**
   * Chunk markdown documentation by headers
   *
   * @param markdown - Markdown content
   * @returns Array of documentation chunks
   */
  chunkDocumentation(markdown: string): DocChunk[] {
    if (!markdown || markdown.trim().length === 0) {
      return [];
    }

    const chunks: DocChunk[] = [];
    const lines = markdown.split('\n');
    let currentChunk: { content: string[]; header?: string; level?: number } = {
      content: [],
    };

    for (const line of lines) {
      // Check if line is a markdown header
      const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);

      if (headerMatch) {
        // Save previous chunk if it has content
        if (currentChunk.content.length > 0) {
          chunks.push({
            content: currentChunk.content.join('\n').trim(),
            header: currentChunk.header,
            level: currentChunk.level,
          });
        }

        // Start new chunk
        const level = headerMatch[1].length;
        const header = headerMatch[2];

        currentChunk = {
          content: [line],
          header,
          level,
        };
      } else {
        // Add line to current chunk
        currentChunk.content.push(line);
      }
    }

    // Save last chunk
    if (currentChunk.content.length > 0) {
      chunks.push({
        content: currentChunk.content.join('\n').trim(),
        header: currentChunk.header,
        level: currentChunk.level,
      });
    }

    // Filter out empty chunks
    return chunks.filter((chunk) => chunk.content.length > 0);
  }

  /**
   * Chunk code by AST nodes (functions, classes)
   *
   * @param tree - Parsed AST tree
   * @param filePath - File path
   * @returns Array of code chunks
   */
  chunkCode(tree: Tree, _filePath: string): ParsedCodeChunk[] {
    const chunks: ParsedCodeChunk[] = [];
    const cursor = tree.walk();

    const visitNode = (node: SyntaxNode): void => {
      // Check for function declarations
      if (
        node.type === 'function_declaration' ||
        node.type === 'function' ||
        node.type === 'arrow_function'
      ) {
        const nameNode = node.childForFieldName('name');
        const name = nameNode ? nameNode.text : undefined;

        chunks.push({
          content: node.text,
          name,
          astNodeType: 'function',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
        });
      }

      // Check for class declarations
      if (node.type === 'class_declaration') {
        const nameNode = node.childForFieldName('name');
        const name = nameNode ? nameNode.text : undefined;

        chunks.push({
          content: node.text,
          name,
          astNodeType: 'class',
          startLine: node.startPosition.row + 1,
          endLine: node.endPosition.row + 1,
        });
      }

      // Recursively visit children
      for (const child of node.children) {
        visitNode(child);
      }
    };

    visitNode(cursor.currentNode);

    return chunks;
  }

  /**
   * Create a complete CodeChunk object with metadata
   *
   * @param params - Chunk parameters
   * @returns Complete CodeChunk object
   */
  createCodeChunk(params: CodeChunkParams): CodeChunk {
    return {
      id: randomUUID(),
      content: params.content,
      contentType: params.contentType,
      language: params.language,
      library: params.library,
      version: params.version,
      filePath: params.filePath,
      astNodeType: params.astNodeType,
      functionName: params.functionName,
      className: params.className,
      startLine: params.startLine,
      endLine: params.endLine,
      embedding: params.embedding,
      metadata: params.metadata,
      indexedAt: new Date(),
    };
  }
}
