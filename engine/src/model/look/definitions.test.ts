import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { isObject, type JsonObject } from '../model.js';
import { ALL_DEFINITION_KEYS, definitionsIn, definitionsFor } from './definitions.js';

/** One well written definition of each kind. */
const LINES = `color ink "#c33c00"
style .critical [weight: 3]
motion bounce 600ms
  at 50% [scale: 1.1]
packet parcel "Parcel"
dataset sales "Sales"
  columns day text, total number
  row Mon, 1
body order json """
{ "id": 1 }
"""
value version "2.1"
template service [w: 200]
transition fall 400ms
  at 0% [opacity: 0]
effect flash target
  show target
`;
const { data } = parseOak(`flow format 4\n${LINES}a "A"\n`);
const FLOW: JsonObject = { ...(isObject(data) ? data : {}), icons: { mark: '<svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>' } };
const KINDS = ALL_DEFINITION_KEYS.filter((key) => key !== 'packages');

describe('the definitions of a level', () => {
  it('reads every kind, and a page sees all those of its file', () => {
    const { type: _type, nodes: _nodes, edges: _edges, ...shared } = FLOW;
    const file: JsonObject = { ...shared, type: 'pages', pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a' }], edges: [] } }] };
    expect(Object.keys(definitionsIn(FLOW))).toEqual(KINDS);
    expect(Object.keys(definitionsFor(file, 'p'))).toEqual(expect.arrayContaining(KINDS));
  });

  it('does not have the kinds without any definition', () => {
    expect(definitionsIn({ type: 'flow', format: 4, motions: {}, packets: { bad: 7 } })).toEqual({ colors: {}, styles: {} });
  });

  it('reads the connections of a state as connections, and its transitions with their other name', () => {
    const own = definitionsIn(FLOW).transitions ?? {};
    const state: JsonObject = { type: 'state', format: 4, transitions: [{ from: 'a', to: 'b' }], entrances: FLOW.transitions ?? {} };
    expect(Object.keys(own)).toEqual(['fall']);
    expect(definitionsIn(state).transitions).toEqual(own);
  });
});
