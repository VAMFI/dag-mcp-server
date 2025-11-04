/**
 * Tests for AST Parser Service
 *
 * TDD RED phase: Write failing tests first
 * Tests cover: parsing, function extraction, class extraction, export extraction
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { ASTParserService } from '../../src/services/ast-parser.service.js';

const sampleTypeScriptCode = `
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

export class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }

  subtract(a: number, b: number): number {
    return a - b;
  }
}

function privateHelper() {
  return 42;
}

export const API_VERSION = '1.0.0';
`;

test('ASTParserService can be instantiated', () => {
  const service = new ASTParserService();
  assert.ok(service);
  assert.strictEqual(service instanceof ASTParserService, true);
});

test('parseFile() parses TypeScript code and returns AST', async () => {
  const service = new ASTParserService();

  const ast = await service.parseFile(sampleTypeScriptCode, 'typescript');

  assert.ok(ast);
  assert.ok(ast.rootNode);
  assert.strictEqual(ast.rootNode.type, 'program');
});

test('extractFunctions() finds all functions with signatures', async () => {
  const service = new ASTParserService();

  const ast = await service.parseFile(sampleTypeScriptCode, 'typescript');
  const functions = service.extractFunctions(ast);

  assert.ok(Array.isArray(functions));
  assert.ok(functions.length >= 2); // greet and privateHelper

  // Find greet function
  const greetFunc = functions.find((f) => f.name === 'greet');
  assert.ok(greetFunc);
  assert.strictEqual(greetFunc.name, 'greet');
  assert.ok(greetFunc.parameters);
  assert.ok(greetFunc.returnType);
  assert.ok(greetFunc.isExported);
});

test('extractClasses() finds all classes with methods', async () => {
  const service = new ASTParserService();

  const ast = await service.parseFile(sampleTypeScriptCode, 'typescript');
  const classes = service.extractClasses(ast);

  assert.ok(Array.isArray(classes));
  assert.strictEqual(classes.length, 1); // Calculator

  const calculator = classes[0];
  assert.strictEqual(calculator.name, 'Calculator');
  assert.ok(calculator.methods);
  assert.ok(calculator.methods.length >= 2); // add, subtract
  assert.ok(calculator.isExported);

  // Check methods
  const addMethod = calculator.methods.find((m) => m.name === 'add');
  assert.ok(addMethod);
  assert.strictEqual(addMethod.name, 'add');
});

test('extractExports() finds all exported symbols', async () => {
  const service = new ASTParserService();

  const ast = await service.parseFile(sampleTypeScriptCode, 'typescript');
  const exports = service.extractExports(ast);

  assert.ok(Array.isArray(exports));
  assert.ok(exports.length >= 3); // greet, Calculator, API_VERSION

  const exportNames = exports.map((e) => e.name);
  assert.ok(exportNames.includes('greet'));
  assert.ok(exportNames.includes('Calculator'));
  assert.ok(exportNames.includes('API_VERSION'));
});

test('parseFile() handles JavaScript code', async () => {
  const service = new ASTParserService();

  const jsCode = `
function hello() {
  return 'world';
}

module.exports = { hello };
`;

  const ast = await service.parseFile(jsCode, 'javascript');

  assert.ok(ast);
  assert.ok(ast.rootNode);
  assert.strictEqual(ast.rootNode.type, 'program');
});

test('extractFunctions() handles functions without type annotations', async () => {
  const service = new ASTParserService();

  const jsCode = `
function multiply(a, b) {
  return a * b;
}
`;

  const ast = await service.parseFile(jsCode, 'javascript');
  const functions = service.extractFunctions(ast);

  assert.ok(Array.isArray(functions));
  assert.ok(functions.length >= 1);

  const multiplyFunc = functions.find((f) => f.name === 'multiply');
  assert.ok(multiplyFunc);
  assert.strictEqual(multiplyFunc.name, 'multiply');
  assert.ok(multiplyFunc.parameters);
});

test('parseFile() handles syntax errors gracefully', async () => {
  const service = new ASTParserService();

  const invalidCode = `
function broken(
  // Missing closing parenthesis and body
`;

  // Should not throw, but may return AST with error nodes
  const ast = await service.parseFile(invalidCode, 'typescript');

  assert.ok(ast);
  assert.ok(ast.rootNode);
  // Tree-sitter can parse even invalid code with error nodes
});

test('extractFunctions() returns empty array for code without functions', async () => {
  const service = new ASTParserService();

  const code = `
const x = 10;
const y = 20;
`;

  const ast = await service.parseFile(code, 'typescript');
  const functions = service.extractFunctions(ast);

  assert.ok(Array.isArray(functions));
  assert.strictEqual(functions.length, 0);
});

test('extractClasses() returns empty array for code without classes', async () => {
  const service = new ASTParserService();

  const code = `
function standalone() {
  return true;
}
`;

  const ast = await service.parseFile(code, 'typescript');
  const classes = service.extractClasses(ast);

  assert.ok(Array.isArray(classes));
  assert.strictEqual(classes.length, 0);
});
