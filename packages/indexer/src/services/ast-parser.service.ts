/**
 * AST Parser Service
 *
 * Uses tree-sitter to parse source files and extract structured information
 * about functions, classes, and exports.
 */

import Parser from 'tree-sitter';
import TypeScript from 'tree-sitter-typescript';
import JavaScript from 'tree-sitter-javascript';
import type { SyntaxNode, Tree } from 'tree-sitter';

/**
 * Function metadata extracted from AST
 */
export interface FunctionInfo {
  name: string;
  parameters: string[];
  returnType?: string;
  isExported: boolean;
  startLine: number;
  endLine: number;
}

/**
 * Method metadata
 */
export interface MethodInfo {
  name: string;
  parameters: string[];
  returnType?: string;
  isPublic: boolean;
}

/**
 * Class metadata extracted from AST
 */
export interface ClassInfo {
  name: string;
  methods: MethodInfo[];
  isExported: boolean;
  startLine: number;
  endLine: number;
}

/**
 * Export metadata
 */
export interface ExportInfo {
  name: string;
  type: 'function' | 'class' | 'variable' | 'unknown';
  startLine: number;
  endLine: number;
}

/**
 * AST Parser using tree-sitter
 */
export class ASTParserService {
  private tsParser: Parser;
  private jsParser: Parser;

  constructor() {
    // Create parser for TypeScript
    this.tsParser = new Parser();
    this.tsParser.setLanguage(TypeScript.typescript);

    // Create parser for JavaScript
    this.jsParser = new Parser();
    this.jsParser.setLanguage(JavaScript);
  }

  /**
   * Parse source code into AST
   *
   * @param code - Source code to parse
   * @param language - Language (typescript or javascript)
   * @returns Parsed tree
   */
  async parseFile(code: string, language: 'typescript' | 'javascript'): Promise<Tree> {
    const parser = language === 'javascript' ? this.jsParser : this.tsParser;
    return parser.parse(code);
  }

  /**
   * Extract all functions from AST
   *
   * @param tree - Parsed AST tree
   * @returns Array of function metadata
   */
  extractFunctions(tree: Tree): FunctionInfo[] {
    const functions: FunctionInfo[] = [];
    const cursor = tree.walk();

    const visitNode = (node: SyntaxNode, isExported: boolean = false): void => {
      // Check if this is a function declaration
      if (
        node.type === 'function_declaration' ||
        node.type === 'function' ||
        node.type === 'arrow_function'
      ) {
        const functionInfo = this.parseFunctionNode(node, isExported);
        if (functionInfo) {
          functions.push(functionInfo);
        }
      }

      // Check for export declarations
      if (node.type === 'export_statement') {
        // Visit children as exported
        for (const child of node.children) {
          visitNode(child, true);
        }
        return;
      }

      // Recursively visit children
      for (const child of node.children) {
        visitNode(child, isExported);
      }
    };

    visitNode(cursor.currentNode);
    return functions;
  }

  /**
   * Extract all classes from AST
   *
   * @param tree - Parsed AST tree
   * @returns Array of class metadata
   */
  extractClasses(tree: Tree): ClassInfo[] {
    const classes: ClassInfo[] = [];
    const cursor = tree.walk();

    const visitNode = (node: SyntaxNode, isExported: boolean = false): void => {
      if (node.type === 'class_declaration') {
        const classInfo = this.parseClassNode(node, isExported);
        if (classInfo) {
          classes.push(classInfo);
        }
      }

      // Check for export declarations
      if (node.type === 'export_statement') {
        for (const child of node.children) {
          visitNode(child, true);
        }
        return;
      }

      // Recursively visit children
      for (const child of node.children) {
        visitNode(child, isExported);
      }
    };

    visitNode(cursor.currentNode);
    return classes;
  }

  /**
   * Extract all exports from AST
   *
   * @param tree - Parsed AST tree
   * @returns Array of export metadata
   */
  extractExports(tree: Tree): ExportInfo[] {
    const exports: ExportInfo[] = [];
    const cursor = tree.walk();

    const visitNode = (node: SyntaxNode): void => {
      if (node.type === 'export_statement') {
        const exportInfo = this.parseExportNode(node);
        exports.push(...exportInfo);
      }

      // Recursively visit children
      for (const child of node.children) {
        visitNode(child);
      }
    };

    visitNode(cursor.currentNode);
    return exports;
  }

  /**
   * Parse a function node into FunctionInfo
   */
  private parseFunctionNode(node: SyntaxNode, isExported: boolean): FunctionInfo | null {
    // Get function name
    const nameNode = node.childForFieldName('name');
    if (!nameNode) {
      return null; // Anonymous function
    }

    const name = nameNode.text;

    // Get parameters
    const parameters: string[] = [];
    const parametersNode = node.childForFieldName('parameters');
    if (parametersNode) {
      for (const param of parametersNode.children) {
        if (param.type === 'required_parameter' || param.type === 'identifier') {
          const paramName = param.childForFieldName('pattern') || param;
          parameters.push(paramName.text);
        }
      }
    }

    // Get return type if available
    let returnType: string | undefined;
    const returnTypeNode = node.childForFieldName('return_type');
    if (returnTypeNode) {
      returnType = returnTypeNode.text;
    }

    return {
      name,
      parameters,
      returnType,
      isExported,
      startLine: node.startPosition.row + 1,
      endLine: node.endPosition.row + 1,
    };
  }

  /**
   * Parse a class node into ClassInfo
   */
  private parseClassNode(node: SyntaxNode, isExported: boolean): ClassInfo | null {
    // Get class name
    const nameNode = node.childForFieldName('name');
    if (!nameNode) {
      return null;
    }

    const name = nameNode.text;
    const methods: MethodInfo[] = [];

    // Find class body
    const bodyNode = node.childForFieldName('body');
    if (bodyNode) {
      for (const member of bodyNode.children) {
        if (member.type === 'method_definition') {
          const method = this.parseMethodNode(member);
          if (method) {
            methods.push(method);
          }
        }
      }
    }

    return {
      name,
      methods,
      isExported,
      startLine: node.startPosition.row + 1,
      endLine: node.endPosition.row + 1,
    };
  }

  /**
   * Parse a method node into MethodInfo
   */
  private parseMethodNode(node: SyntaxNode): MethodInfo | null {
    const nameNode = node.childForFieldName('name');
    if (!nameNode) {
      return null;
    }

    const name = nameNode.text;
    const parameters: string[] = [];

    const parametersNode = node.childForFieldName('parameters');
    if (parametersNode) {
      for (const param of parametersNode.children) {
        if (param.type === 'required_parameter' || param.type === 'identifier') {
          const paramName = param.childForFieldName('pattern') || param;
          parameters.push(paramName.text);
        }
      }
    }

    let returnType: string | undefined;
    const returnTypeNode = node.childForFieldName('return_type');
    if (returnTypeNode) {
      returnType = returnTypeNode.text;
    }

    return {
      name,
      parameters,
      returnType,
      isPublic: true, // TODO: Check for private/public modifiers
    };
  }

  /**
   * Parse an export node into ExportInfo array
   */
  private parseExportNode(node: SyntaxNode): ExportInfo[] {
    const exports: ExportInfo[] = [];

    for (const child of node.children) {
      if (child.type === 'function_declaration') {
        const nameNode = child.childForFieldName('name');
        if (nameNode) {
          exports.push({
            name: nameNode.text,
            type: 'function',
            startLine: child.startPosition.row + 1,
            endLine: child.endPosition.row + 1,
          });
        }
      } else if (child.type === 'class_declaration') {
        const nameNode = child.childForFieldName('name');
        if (nameNode) {
          exports.push({
            name: nameNode.text,
            type: 'class',
            startLine: child.startPosition.row + 1,
            endLine: child.endPosition.row + 1,
          });
        }
      } else if (child.type === 'lexical_declaration') {
        // const/let export
        for (const declarator of child.children) {
          if (declarator.type === 'variable_declarator') {
            const nameNode = declarator.childForFieldName('name');
            if (nameNode) {
              exports.push({
                name: nameNode.text,
                type: 'variable',
                startLine: declarator.startPosition.row + 1,
                endLine: declarator.endPosition.row + 1,
              });
            }
          }
        }
      }
    }

    return exports;
  }
}
