import { dslTexts } from './i18n/dsl.js';
import {
  findNodeAtLocation,
  findNodeAtOffset,
  getNodePath,
  getNodeValue,
  parseTree,
  printParseErrorCode,
  type JSONPath,
  type Node,
  type ParseError,
} from 'jsonc-parser';
import { ZodError, type ZodIssue } from 'zod';

export interface Diagnostic {
  line: number;
  col: number;
  endCol: number;
  message: string;
  path: string;
}

export interface ParsedSource {
  tree: Node | undefined;
  data: unknown;
  errors: Diagnostic[];
}

class LineIndex {
  private readonly starts: number[] = [0];

  constructor(private readonly text: string) {
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
  }

  private lineOf(offset: number): number {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((this.starts[mid] ?? 0) <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  range(offset: number, length: number): { line: number; col: number; endCol: number } {
    const at = Math.max(0, Math.min(offset, this.text.length));
    const line = this.lineOf(at);
    const start = this.starts[line] ?? 0;
    const next = this.starts[line + 1];
    const lineEnd = next === undefined ? this.text.length : next - 1;
    const end = Math.max(at + 1, Math.min(at + Math.max(length, 1), lineEnd));
    return { line: line + 1, col: at - start + 1, endCol: end - start + 1 };
  }
}

export const pathText = (path: readonly (string | number)[]): string => (path.length > 0 ? path.join('.') : dslTexts().source.root);
/** A Zod issue path as JSON keys: Zod allows symbols, JSON never has them. */
export const jsonPath = (path: readonly PropertyKey[]): (string | number)[] => path.filter((k): k is string | number => typeof k !== 'symbol');

export function parseSource(text: string): ParsedSource {
  const errs: ParseError[] = [];
  const tree = parseTree(text, errs, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
  if (errs.length > 0 || !tree) {
    const syntax: Record<string, string> = dslTexts().jsonSyntax;
    const index = new LineIndex(text);
    const errors = errs.slice(0, 1).map((e) => ({
      ...index.range(e.offset, e.length),
      message: `JSON: ${syntax[printParseErrorCode(e.error)] ?? printParseErrorCode(e.error)}`,
      path: '',
    }));
    return { tree, data: undefined, errors: errors.length > 0 ? errors : [{ line: 1, col: 1, endCol: 2, message: dslTexts().source.emptyJson, path: '' }] };
  }
  return { tree, data: getNodeValue(tree), errors: [] };
}

function nodeRange(index: LineIndex, node: Node): { line: number; col: number; endCol: number } {
  const owner = node.parent?.type === 'property' && node.parent.children?.[1] === node ? node.parent : node;
  return index.range(owner.offset, node.offset + node.length - owner.offset);
}

function locate(tree: Node, path: readonly (string | number)[]): Node {
  for (let n = path.length; n > 0; n--) {
    const found = findNodeAtLocation(tree, path.slice(0, n) as JSONPath);
    if (found) return found;
  }
  return tree;
}

function issueDiagnostic(index: LineIndex, tree: Node, issue: ZodIssue): Diagnostic {
  const path = jsonPath(issue.path);
  return { ...nodeRange(index, locate(tree, path)), message: issue.message, path: pathText(path) };
}

function quotedTarget(message: string): string | undefined {
  const quoted = [...message.matchAll(/"([^"\n]+)"/g)];
  return quoted[quoted.length - 1]?.[1];
}

function findQuoted(text: string, tree: Node, value: string, preferEdges: boolean): Node | undefined {
  const needle = JSON.stringify(value);
  const hits: Node[] = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
    const node = findNodeAtOffset(tree, at + 1);
    const isKey = node?.parent?.type === 'property' && node.parent.children?.[0] === node;
    if (node && node.type === 'string' && !isKey) hits.push(node);
  }
  return (preferEdges ? hits.find((n) => getNodePath(n).includes('edges')) : undefined) ?? hits[0];
}

function errorDiagnostic(text: string, index: LineIndex, tree: Node, err: unknown): Diagnostic {
  const message = err instanceof Error ? err.message : String(err);
  const target = quotedTarget(message);
  const node = target ? findQuoted(text, tree, target, message.startsWith(dslTexts().edgeErrorStart)) : undefined;
  if (!node) return { line: 1, col: 1, endCol: 2, message, path: '' };
  return { ...nodeRange(index, node), message, path: pathText(getNodePath(node)) };
}

export function diagnose(text: string, tree: Node, err: unknown): Diagnostic[] {
  const index = new LineIndex(text);
  if (err instanceof ZodError) return err.issues.map((i) => issueDiagnostic(index, tree, i));
  return [errorDiagnostic(text, index, tree, err)];
}
