import { describe, expect, it } from 'vitest';
import { checkSnapshot } from './lint.js';
import { hexOf } from './color.js';
import { colorsOf } from './backdrop.js';
import { snapshotOf } from './snapshot.js';
import type { RuleId, Snapshot } from './types.js';

/** The snapshot of a drawing of 400 × 100 written by hand, without the theme. */
const read = (body: string, spec: unknown = {}): Snapshot => snapshotOf({ svg: `<svg xmlns="http://www.w3.org/2000/svg" data-oak="flow" viewBox="0 0 400 100" width="400" height="100">${body}</svg>`, width: 400, height: 100, legend: '' }, spec, { css: 'text { font-size: 12px; font-family: Lato; }' });
const found = (snapshot: Snapshot, id: RuleId) => checkSnapshot(snapshot, { rules: [id] });
const fillAt = (snapshot: Snapshot, x: number, y = 50): string[] => {
  const fill = snapshot.paints[0]?.fill;
  return fill ? colorsOf(fill, { x, y }).map(hexOf) : [];
};
const stops = '<stop offset="0" stop-color="#000000"/><stop offset="1" stop-color="#ffffff"/>';
const page = '<rect x="0" y="0" width="400" height="100" fill="url(#g)"/>';

describe('the colour of a gradient at a place', () => {
  it('goes along its line, in the box of the shape', () => {
    const snapshot = read(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0">${stops}</linearGradient></defs>${page}`);
    expect([0, 200, 400].map((x) => fillAt(snapshot, x)[0])).toEqual(['#000000', '#808080', '#ffffff']);
  });
  it('goes out from its centre, in the units of the drawing and with its place', () => {
    const snapshot = read(`<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="100" cy="50" r="50">${stops}</radialGradient></defs><g transform="translate(100 0)">${page}</g>`);
    expect([200, 225, 250, 390].map((x) => fillAt(snapshot, x)[0])).toEqual(['#000000', '#808080', '#ffffff', '#ffffff']);
  });
  it('follows its own stops and its turn', () => {
    const snapshot = read(`<defs><linearGradient id="g" gradientTransform="rotate(90)"><stop offset="50%" stop-color="#000000"/><stop offset="50%" stop-color="#ffffff"/></linearGradient></defs>${page}`);
    expect([fillAt(snapshot, 200, 40)[0], fillAt(snapshot, 200, 60)[0]]).toEqual(['#000000', '#ffffff']);
  });
  it('has all its colours when it uses something that is not read', () => {
    expect(fillAt(read(`<defs><linearGradient id="g" spreadMethod="reflect">${stops}</linearGradient></defs>${page}`), 0).length).toBeGreaterThan(2);
  });
  it('passes a text on its dark side and fails it on the light one', () => {
    const on = (x: number) => found(read(`<defs><linearGradient id="g">${stops}</linearGradient></defs>${page}<text x="${x}" y="50" fill="#ffffff">Hola</text>`), 'C01');
    expect(on(10).counts.C01).toMatchObject({ pass: 1, unknown: 0 });
    expect(on(350).findings).toHaveLength(1);
  });
  it('is one cause for all the texts on it', () => {
    const texts = [300, 340, 370].map((x) => `<text x="${x}" y="50" fill="#ffffff">T${x}</text>`).join('');
    expect(found(read(`<defs><linearGradient id="g">${stops}</linearGradient></defs>${page}${texts}`), 'C01').findings).toMatchObject([{ measurement: { affected: 3 } }]);
  });
});

const spec = { type: 'flow', nodes: [{ id: 'a', label: 'Orders of the month' }] };
const piece = (inside: string): string => `<g class="oak-node" data-id="a" data-x="0" data-y="0" data-w="200" data-h="60"><rect data-body="" x="0" y="0" width="200" height="60" fill="#ffffff"/>${inside}</g>`;

describe('a text that was shortened', () => {
  it('has the one of the file, and is lost when nobody else says it', () => {
    const snapshot = read(piece('<text x="10" y="30">Orders of…</text>'), spec);
    expect(snapshot.labels[0]).toMatchObject({ whole: 'Orders of the month' });
    expect(snapshot.labels[0]?.isToldElsewhere).toBeUndefined();
    expect(found(snapshot, 'T03').findings).toMatchObject([{ severity: 'high', measurement: { lost: ['themonth'] } }]);
  });
  it('is right when it says it whole when pointed, or in another text', () => {
    for (const other of ['<title>Orders of the month</title>', '<text x="10" y="50">Orders of the month</text>']) {
      const check = found(read(piece(`${other}<text x="10" y="30">Orders of…</text>`), spec), 'T03');
      expect(check.findings).toEqual([]);
      expect(check.counts.T03?.pass).toBeGreaterThan(0);
    }
  });
  it('knows the lines before the one that was cut', () => {
    const snapshot = read(piece('<text x="10" y="20">Orders</text><text x="10" y="40">of the…</text>'), spec);
    expect(snapshot.labels[1]?.whole).toBe('of the month');
  });
  it('is not invented from a text that nobody wrote', () => expect(read(piece('<text x="10" y="30">Buscar…</text>'), spec).labels[0]?.whole).toBeUndefined());
  it('does not choose between two that start the same', () => expect(read('<text x="10" y="30">Orders…</text>', { a: 'Orders of May', b: 'Orders of June' }).labels[0]?.whole).toBeUndefined());
});

describe('the room of a text', () => {
  const chip = '<rect x="10" y="10" width="40" height="20" fill="#eeeeee"/>';
  it('is what the piece draws around it, and not the whole piece', () => {
    const snapshot = read(piece(`${chip}<text x="15" y="24">Implemented</text>`), spec);
    expect(snapshot.labels[0]?.room).toMatchObject({ x: 10, width: 40 });
  });
  it('fails a name that goes out of its chip, inside of its piece', () => {
    expect(found(read(piece(`${chip}<text x="15" y="24">Implement</text>`), spec), 'T02').findings).toHaveLength(1);
    expect(found(read(piece(`${chip}<text x="15" y="24">Imp</text>`), spec), 'T02').counts.T02).toMatchObject({ pass: 1, fail: 0 });
  });
  it('is not given to a text that has only its piece', () => expect(read(piece('<text x="15" y="24">Uno</text>'), spec).labels[0]?.room).toBeUndefined());
});

describe('a text that a clip cuts', () => {
  const cut = (width: number) => found(read(`<defs><clipPath id="c"><rect x="0" y="0" width="${width}" height="60"/></clipPath></defs><g clip-path="url(#c)"><text x="10" y="30">Orders of the month</text></g>`), 'T02');
  it('fails with what is not seen', () => {
    const [finding] = cut(60).findings;
    expect(finding?.severity).toBe('critical');
    expect(finding?.message).toMatch(/se corta|is cut/);
  });
  it('is right inside of it', () => expect(cut(200).counts.T02).toMatchObject({ pass: 1, fail: 0 }));
});
