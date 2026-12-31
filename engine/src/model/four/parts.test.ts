import { describe, expect, it } from 'vitest';
import { referenceIssues } from '../../analysis/names.js';
import { parseOak, toOak } from '../../dsl/index.js';
import { inspect, readDiagram } from '../../read-diagram.js';
import { routeDrawing } from '../../render/corner-loops.js';
import { renderDiagram } from '../../render/index.js';
import type { LaidEdge } from '../../render/route.js';
import { routeMeta } from '../../render/test-helpers.js';
import { itemSize } from '../../size/node.js';
import { definitionsIn } from '../look/definitions.js';
import { isObject, type JsonObject } from '../model.js';
import { addItem, removeSelection, renameId, reverseEdge } from '../ops.js';
import { overParts, partsProblems, portsOf } from './parts.js';

const TEMPLATE = `template service [w: 220, h: 96, icon: server, radius: 14]
  part icon [kind: icon, x: 14, y: 12]
  part title [x: 56, y: 14]
  part version [at: top-right, x: 14, y: 14, sample: "v0"]
  part health [kind: status, at: bottom-right]
  port in [side: left]
  port sql [side: right]
  port events [side: right]
`;
const FILE = `architecture right format 6
${TEMPLATE}
payments "Payments" [as: service, parts: { version: "v2.1", health: warn }]
base "Base"
queue "Queue"
payments.sql -> base
payments.events -> queue : tells
`;

const dataOf = (text: string): JsonObject => {
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  if (!isObject(data)) throw new Error('no diagram');
  return data;
};
const drawn = async (text: string): Promise<string> => (await renderDiagram(readDiagram(dataOf(text)).spec)).svg;
const messages = (text: string): string[] => inspect(dataOf(text)).notices.map(({ message }) => message);
const ends = (doc: JsonObject): string[] => (Array.isArray(doc.edges) ? doc.edges : []).flatMap((e) => (isObject(e) ? [`${String(e.from)}>${String(e.to)}`] : []));

describe('the parts of a template', () => {
  it('are written as they are read', () => {
    const data = dataOf(FILE);
    expect(dataOf(toOak(data))).toEqual(data);
    expect(toOak(dataOf(toOak(data)))).toBe(toOak(data));
  });

  it('go in groups, which change nothing of the drawing', async () => {
    const grouped = FILE.replace('part title [x', 'part title [group: heading, x').replace('part icon [kind: icon, ', 'part icon [kind: icon, group: heading, ');
    expect(dataOf(toOak(dataOf(grouped)))).toEqual(dataOf(grouped));
    expect(await drawn(grouped)).toBe(await drawn(FILE));
    expect(partsProblems({ title: { kind: 'text', group: 'Not Good' } })).toMatchObject([{ path: ['title', 'group'] }]);
    expect(partsProblems({ in: { kind: 'port', group: 'heading' } })).toHaveLength(1);
  });

  it('are drawn with the texts of the box, and an empty one is not there', async () => {
    const svg = await drawn(FILE);
    expect(svg).toMatch(/data-part="title">.*?Payments/);
    expect(svg).toMatch(/data-part="version">.*?v2\.1/);
    expect(await drawn(FILE.replace('version: "v2.1", ', ''))).not.toContain('data-part="version"');
    expect(svg).not.toContain('v0');
    expect(svg.match(/>Payments</g)).toHaveLength(1);
  });

  it('keep a line without a width in the middle, between its two margins', async () => {
    const svg = await drawn(FILE.replace('  part health', '  part rule [kind: line, at: bottom, x: 12, y: 32]\n  part health'));
    const [, left, width] = /class="oak-part-line" x="([\d.]+)"[^>]*? width="([\d.]+)"/.exec(svg) ?? [];
    const [, x, w] = /data-id="payments" data-x="([\d.]+)"[^>]*? data-w="([\d.]+)"/.exec(svg) ?? [];
    expect([Number(left) - Number(x), Number(width)]).toEqual([12, Number(w) - 24]);
  });

  it('come with a box that is put from the palette, at the size of its template', () => {
    const doc = dataOf(FILE);
    const item = { type: 'template', name: 'service', title: 'Orders' } as const;
    const { doc: next, selection } = addItem(doc, item, { x: 500, y: 300 }, { kind: 'root' }, definitionsIn(doc));
    const id = selection.kind === 'node' ? selection.ids[0] : undefined;
    expect(Array.isArray(next.nodes) && next.nodes.find((n) => isObject(n) && n.id === id)).toMatchObject({ title: 'Orders', as: 'service' });
    expect(itemSize(doc, item, definitionsIn(doc))).toEqual({ w: 220, h: 96 });
  });

  it('cannot write markup', async () => {
    expect(await drawn(FILE.replace('v2.1', '<script>x</script>'))).not.toContain('<script');
  });

  it('cut a text that does not fit', async () => {
    expect(await drawn(FILE.replace('"Payments"', '"Payments of every shop of the whole company"'))).toMatch(/data-part="title">[^/]*…/);
  });

  it.each(['flow right', 'state right', 'class down'])('are drawn in %s', async (head) => {
    const word = head.startsWith('state') ? 'state ' : head.startsWith('class') ? 'class ' : '';
    const arrow = head.startsWith('class') ? '-->' : '->';
    const svg = await drawn(`${head} format 6\n${TEMPLATE}\n${word}a "One" [as: service]\n${word}b "Two" [as: service]\na.sql ${arrow} b.in\n`);
    expect(svg.match(/data-port="sql"/g)).toHaveLength(2);
    expect(svg.match(/data-part="icon"/g)).toHaveLength(2);
  });

  it('need format 6', () => {
    expect(parseOak(FILE.replace('format 6', 'format 5')).errors[0]?.message).toContain('format 6');
    expect(messages('flow\na "A"')).toEqual([]);
  });

  it('take the last word of the box, and those of the template under another one', () => {
    expect(overParts({ v: { kind: 'text', x: 4 } }, { v: 'two', other: 'lost' })).toEqual({ v: { kind: 'text', x: 4, label: 'two' } });
    expect(overParts({ s: { kind: 'status', state: 'warn' } }, { s: 'nothing' })).toEqual({ s: { kind: 'status', state: 'warn' } });
    expect(overParts({ v: { kind: 'text', x: 4 } }, { v: { x: 9 } })).toEqual({ v: { kind: 'text', x: 9 } });
  });

  it('say what is wrong with them', () => {
    expect(partsProblems({ a: { kind: 'nothing' } })).toHaveLength(1);
    expect(partsProblems({ a: { kind: 'text', side: 'left' } })[0]?.path).toEqual(['a', 'side']);
    expect(partsProblems({ 'A b': { kind: 'text' } })).toHaveLength(1);
    expect(partsProblems(Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`p${i}`, { kind: 'port' }])))).toHaveLength(1);
    expect(partsProblems({ a: true }, false)).toHaveLength(1);
    expect(messages(FILE.replace('version:', 'verzion:'))).toEqual([expect.stringContaining('verzion')]);
  });
});

describe('the ports of a box', () => {
  it('share their side when they do not say their place', () => {
    const ports = portsOf({ a: { kind: 'port', side: 'left' }, b: { kind: 'port', side: 'left' }, c: { kind: 'port', side: 'top', along: 0.9 } });
    expect([...ports.values()].map(({ along }) => Math.round(along * 100))).toEqual([33, 67, 90]);
  });

  it('are the end of a connection, at their place', async () => {
    const svg = await drawn(FILE);
    const box = /data-id="payments" data-x="([\d.]+)" data-y="([\d.]+)" data-w="([\d.]+)" data-h="([\d.]+)"/.exec(svg)?.slice(1).map(Number) ?? [];
    const [x = 0, y = 0, w = 0, h = 0] = box;
    const start = /data-index="1"[^>]*><path[^>]* d="M([\d.]+)[ ,]([\d.]+)/.exec(svg)?.slice(1).map(Number) ?? [];
    expect(start[0]).toBeCloseTo(x + w + 5, 0);
    expect(start[1]).toBeCloseTo(y + (h * 2) / 3, 0);
  });

  it('that do not exist take the line to the box, and it is told once', async () => {
    const text = FILE.replace('payments.sql', 'payments.nosql');
    expect(messages(text)).toEqual([expect.stringMatching(/nosql.*in, sql, events/)]);
    expect(referenceIssues(dataOf(text))).toEqual([]);
    expect(await drawn(text)).toContain('data-from="payments" data-to="base"');
    expect(referenceIssues(dataOf(FILE.replace('payments.sql', 'nobody.sql')))).toHaveLength(1);
  });

  it('take their lines around the other boxes, straight to the port', async () => {
    const ports = 'template p [w: 160, h: 70]\n  port in [side: left]\n  port out [side: right]\n  port events [side: bottom]\n';
    const places = { one: [0, 0], two: [0, 90], three: [0, 180], four: [0, 270], bus: [420, 60], store: [700, 0], base: [700, 90] };
    const boxes = Object.entries(places).map(([id, at]) => `${id} "${id}" [as: p] @ ${at.join(',')}`);
    const lines = ['one.events -> bus.in', 'two.events -> bus.in', 'bus.out -> one.in', 'bus.out -> store.in', 'bus.out -> base.in', 'two.out -> store.in', 'three.out -> base.in', 'base.out -> four.in'];
    const { spec } = readDiagram(dataOf(`architecture right format 6\n${ports}\n${[...boxes, ...lines].join('\n')}\n`));
    const { svg } = await renderDiagram(spec, { editor: true });
    const at = new Map([...svg.matchAll(/data-id="(\w+)" data-x="([-\d.]+)" data-y="([-\d.]+)" data-w="([\d.]+)" data-h="([\d.]+)"/g)].map(([, id = '', ...box]) => [id, box.map(Number)]));
    const route = routeMeta(svg);
    const laid: ReadonlyMap<string, LaidEdge> = route ? routeDrawing(route, 'architecture', true) : new Map();
    expect(laid.size).toBe(lines.length);
    for (const { id, points } of laid.values()) {
      points.slice(1).forEach((q, i) => {
        const p = points[i] ?? q;
        expect(p.x === q.x || p.y === q.y, `${id} slants`).toBe(true);
        for (const [box, [x = 0, y = 0, w = 0, h = 0]] of at) {
          const isInside = Math.max(p.x, q.x) > x && Math.min(p.x, q.x) < x + w && Math.max(p.y, q.y) > y && Math.min(p.y, q.y) < y + h;
          expect(isInside, `${id} goes under ${box}`).toBe(false);
        }
      });
    }
  });

  describe('keep their lines straight', () => {
    const PORTS = 'template p [w: 160, h: 70, radius: 14]\n  port in [side: left]\n  port low [side: left, along: 0.8]\n  port out [side: right]\n';
    const pointsOf = async (body: string): Promise<LaidEdge['points'][]> => {
      const { spec } = readDiagram(dataOf(`architecture right format 6\n${PORTS}\n${body}\n`));
      const route = routeMeta((await renderDiagram(spec, { editor: true })).svg);
      return route ? [...routeDrawing(route, 'architecture', true).values()].map(({ points }) => points) : [];
    };

    it('when the two are almost at one height', async () => {
      const pair = (y: number, more = ''): Promise<LaidEdge['points'][]> => pointsOf(`one "One" [as: p] @ 0,0\ntwo "Two" [as: p] @ 400,${y}\n${more}one.out -> two.in`);
      for (const y of [-3, -1, 2, 6]) expect((await pair(y))[0], `${y} apart`).toHaveLength(2);
      expect((await pair(40))[0]).toHaveLength(4);
    });

    it('and the lines of one port stay together in it', async () => {
      const [near = [], far = []] = await pointsOf('one "One" [as: p] @ 0,0\ntwo "Two" [as: p] @ 400,3\nthree "Three" [as: p] @ 400,200\none.out -> two.in\none.out -> three.in');
      expect(near).toHaveLength(2);
      expect(near[0]).toEqual(far[0]);
    });

    it('in the automatic order, also at ports that are not in the middle', async () => {
      const [points = []] = await pointsOf('zone z "Zone"\n  one "One" [as: p]\ntwo "Two" [as: p]\none.out -> two.low');
      expect(points).toHaveLength(2);
    });
  });

  it('can be named by an animation', () => {
    expect(messages(`${FILE}\nanimate\n  step payments.sql -> base : "Goes"\n`)).toEqual([]);
  });

  it('follow their box', () => {
    const data = dataOf(FILE);
    expect(ends(renameId(data, 'payments', 'pay'))).toEqual(['pay.sql>base', 'pay.events>queue']);
    expect(ends(removeSelection(data, { kind: 'node', ids: ['payments'] }))).toEqual([]);
    expect(ends(reverseEdge(data, 0))[0]).toBe('base>payments.sql');
  });

  it('do not take the place of a box with a dot in its name', async () => {
    const data = dataOf(`flow right format 6\n${TEMPLATE}\na "A" [as: service]\n"a.sql" "Other"\nb "B"\n"a.sql" -> b\n`);
    expect((await renderDiagram(readDiagram(data).spec)).svg).toContain('data-from="a.sql"');
  });
});
