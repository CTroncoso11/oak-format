import { isPrivateName } from '../private.js';
import type { BodyNode, BodyProblemCode } from './types.js';

export const MAX_DEPTH = 100;
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

export class BodyError extends Error {
  constructor(
    readonly code: BodyProblemCode,
    readonly offset?: number,
  ) {
    super(code);
  }
}

export type Place = { key?: string; private: boolean; line: number };

export const isNumberText = (text: string): boolean => NUMBER.test(text);

export function under(place: { private: boolean }, key: string, line: number): Place {
  return { key, line, private: place.private || isPrivateName(key) };
}

export function leaf(place: Place, kind: BodyNode['kind'], value?: string): BodyNode {
  return { ...place, kind, ...(value === undefined ? {} : { value }) };
}

/** A scalar written without quotes, or in a format where everything is text. */
export function scalar(place: Place, text: string): BodyNode {
  if (isNumberText(text)) return leaf(place, 'number', text);
  return leaf(place, text === 'true' || text === 'false' ? 'bool' : 'text', text);
}

export function branch(place: Place, kind: 'object' | 'list', children: BodyNode[]): BodyNode {
  return { ...place, kind, children };
}

/** Names that come more than once become one list, in the place of the first one. */
export function grouped(children: BodyNode[]): BodyNode[] {
  const byKey = new Map<string, BodyNode[]>();
  for (const child of children) {
    const key = child.key ?? '';
    const same = byKey.get(key);
    if (same) same.push(child);
    else byKey.set(key, [child]);
  }
  return [...byKey].map(([key, same]) => {
    const [first] = same as [BodyNode, ...BodyNode[]];
    if (same.length === 1) return first;
    const items = same.map(({ key: _key, ...item }) => item);
    return branch({ key, private: first.private, line: first.line }, 'list', items);
  });
}

export function lineIndex(text: string): (offset: number) => number {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((starts[middle] as number) <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
}
