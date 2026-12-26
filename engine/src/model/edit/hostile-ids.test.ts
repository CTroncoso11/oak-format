import { expect, it } from 'vitest';
import { distribute, moveNodes } from '../ops.js';
import type { JsonObject } from '../model.js';

it('places a node whose id is the name of something that every object has', () => {
  const doc: JsonObject = { type: 'flow', nodes: [{ id: '__proto__' }, { id: 'constructor' }, { id: 'a' }], edges: [] };
  const moved = moveNodes(doc, Object.fromEntries([['__proto__', { x: 40, y: 20 }], ['constructor', { x: 0, y: 60 }]]));
  expect(JSON.stringify(moved.positions)).toBe('{"__proto__":{"x":40,"y":20},"constructor":{"x":0,"y":60}}');
  const boxes = Object.fromEntries(['__proto__', 'constructor', 'a'].map((id, i) => [id, { x: 0, y: i * i * 100, w: 10, h: 10 }]));
  expect(Object.keys(distribute(doc, ['__proto__', 'constructor', 'a'], 'v', boxes).positions ?? {})).toEqual(['__proto__', 'constructor', 'a']);
});
