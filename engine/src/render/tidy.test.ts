import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { checkDrawing } from '../visual-lint/lint.js';
import type { RuleId } from '../visual-lint/types.js';
import { routeDrawing } from './corner-loops.js';
import type { Box, Point } from './geometry.js';
import { renderDiagram } from './index.js';
import type { LaidEdge, LayoutEdgeIn, RouteContext, TidyRoom } from './route.js';
import { routeMeta } from './test-helpers.js';
import { Tidy, tidiedLines, tidyRunCount } from './tidy.js';

/* What a person saw wrong once must not come back: each drawing here had it. */

const LINES: readonly RuleId[] = ['G03', 'G04', 'R01', 'R02', 'R03', 'R04', 'R05', 'R07', 'R08', 'R09', 'R10', 'R11'];

const drawn = async (text: string): Promise<{ svg: string; faults: string[] }> => {
  const { spec } = readDiagram(parseOak(text).data);
  const out = await renderDiagram(spec, { editor: true });
  return { svg: out.svg, faults: checkDrawing(out, spec, { rules: LINES }).flatMap((c) => c.findings.map((f) => `${f.id} ${f.message}`)) };
};

const TOOL_CALL = `flow right format 5
title "Llamada a una herramienta"

lane one "Pedido"
  user "Usuario" [icon: user, sub: "pregunta"]
  plan "Planificador" [icon: gear, sub: "elige la herramienta"]
lane two "Permisos"
  gate "Aprobación" [icon: lock, sub: "política"]
lane three "Trabajo"
  tool "Herramienta" [icon: api, sub: "ejecuta"]
  db "Memoria" [icon: db, sub: "guarda"]

user -> plan : pide
plan -> gate : revisa
gate -> tool : permite
tool -> db : escribe
tool -> plan : resultado [dashed]
`;

const box = (x: number, y: number, width = 100, height = 60): Box => ({ x, y, width, height });
const context = (leaves: Record<string, Box>, edges: LayoutEdgeIn[]): RouteContext => ({ leaves, edges, obstacles: [], centered: [] });
const laid = (lines: Record<string, Point[]>): Map<string, LaidEdge> => new Map(Object.entries(lines).map(([id, points]) => [id, { id, points }]));
const at = (x: number, y: number): Point => ({ x, y });

describe('the lines of an automatic drawing', () => {
  it('has no text over another one and no two lines at the same point of a box', async () => {
    expect((await drawn(TOOL_CALL)).faults).toEqual([]);
  });

  it('is the same one each time, and the one that the editor lays again', async () => {
    const [one, two] = [await drawn(TOOL_CALL), await drawn(TOOL_CALL)];
    expect(two.svg).toBe(one.svg);
    const route = routeMeta(one.svg);
    if (!route) throw new Error('no route');
    const lines = routeDrawing(route, 'flow', true);
    expect(route.tidy?.frames).toHaveLength(3);
    // The lines of lanes are laid by the layout engine; put right from there, they have nothing left to put right.
    expect(tidiedLines(route, lines, route.tidy ?? {})).toEqual(lines);
  });

  it('keeps the lines of a decision on the diamond', async () => {
    const { faults } = await drawn('flow right\na "A"\nq "¿Sí?" [kind: decision]\nb "B"\nc "C"\nd "D"\na -> q\nq -> b : uno\nq -> c : dos\nq -> d : tres\n');
    expect(faults).toEqual([]);
  });
});

describe('tidiedLines', () => {
  const leaves = { a: box(0, 0), b: box(300, 0), c: box(150, 200) };

  it('gives back the same lines when nothing is wrong', () => {
    const lines = laid({ e0: [at(100, 30), at(300, 30)] });
    expect(tidiedLines(context(leaves, [{ id: 'e0', from: 'a', to: 'b' }]), lines, {})).toBe(lines);
  });

  it('takes a line out of a box that it went through', () => {
    const wall = { ...leaves, c: box(150, 0) };
    const out = tidiedLines(context(wall, [{ id: 'e0', from: 'a', to: 'b' }]), laid({ e0: [at(100, 30), at(300, 30)] }), {}).get('e0')?.points ?? [];
    expect(out.length).toBeGreaterThan(2);
    for (const [i, p] of out.entries()) {
      const q = out[i + 1] ?? p;
      expect(Math.max(p.x, q.x) <= 150 || Math.min(p.x, q.x) >= 250 || Math.max(p.y, q.y) <= 0 || Math.min(p.y, q.y) >= 60).toBe(true);
    }
  });

  it('gives each line its own place on a side', () => {
    const edges = [{ id: 'e0', from: 'a', to: 'b' }, { id: 'e1', from: 'c', to: 'b' }];
    const out = tidiedLines(context(leaves, edges), laid({ e0: [at(100, 30), at(300, 30)], e1: [at(250, 230), at(275, 230), at(275, 30), at(300, 30)] }), {});
    const [p, q] = ['e0', 'e1'].map((id) => out.get(id)?.points.at(-1) ?? at(0, 0));
    expect(Math.hypot((p?.x ?? 0) - (q?.x ?? 0), (p?.y ?? 0) - (q?.y ?? 0))).toBeGreaterThanOrEqual(12);
  });

  it.each([{ via: [at(200, 30)] }, { exit: 'right' as const }, { enter: 'left' as const }, { labelAt: 0.5 }])('never moves a line that a person placed: %o', (manual) => {
    const wall = { ...leaves, c: box(150, 0) };
    const lines = laid({ e0: [at(100, 30), at(300, 30)] });
    expect(tidiedLines(context(wall, [{ id: 'e0', from: 'a', to: 'b', ...manual }]), lines, {}).get('e0')?.points).toEqual([at(100, 30), at(300, 30)]);
  });

  it('never moves the lines with ends of their own', () => {
    const wall = { ...leaves, c: box(150, 0) };
    const lines = laid({ e0: [at(100, 30), at(300, 30)] });
    expect(tidiedLines(context(wall, [{ id: 'e0', from: 'a', to: 'b' }]), lines, { fixed: ['e0'] })).toBe(lines);
  });

  it('ends for a tangle of hundreds of lines, which is always the same one', () => {
    const many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`n${i}`, box((i % 10) * 160, Math.floor(i / 10) * 120)]));
    const edges = Array.from({ length: 250 }, (_, i) => ({ id: `e${i}`, from: `n${(i * 37) % 100}`, to: `n${(i * 53 + 11) % 100}` })).filter((e) => e.from !== e.to);
    const straight = laid(Object.fromEntries(edges.map((e) => {
      const [a, b] = [many[e.from] ?? box(0, 0), many[e.to] ?? box(0, 0)];
      return [e.id, [at(a.x + 100, a.y + 30), at(a.x + 130, a.y + 30), at(a.x + 130, b.y + 30), at(b.x, b.y + 30)]];
    })));
    const run = (): ReturnType<Tidy['run']> => new Tidy(context(many, edges), straight, {}).run();
    const first = run();
    expect(first?.size).toBe(edges.length);
    expect(run()).toEqual(first);
  });
});

describe('a label with a plate', () => {
  it.each(['flow', 'architecture', 'state'])('keeps its plate off the line and its head in %s', async (type) => {
    const { faults } = await drawn(`${type} right format 5\nstyle page [font: mono]\nstyle edge [labelFill: "#0b3d91", labelStroke: "#ffffff", labelColor: "#ffffff"]\n${['a "Uno"', 'b "Dos"', 'c "Tres"'].map((line) => (type === 'state' ? `state ${line}` : line)).join('\n')}\na -> b : evento\nb -> c : guarda\na -> c : consulta\n`);
    expect(faults).toEqual([]);
  });
});

describe('the free arrows tied to pieces', () => {
  it('do not meet in the same point of a piece', async () => {
    const { svg } = await drawn('flow right format 5\na "Uno" @ 0,0\nb "Dos" @ 0,200\nc "Tres" @ 400,100\n\nshape one arrow [from: a, to: c, enter: left, route: ortho] @ 100,30 -> 400,130\nshape two arrow [from: b, to: c, route: ortho] @ 100,230 -> 400,130\n');
    const ends = [...svg.matchAll(/data-kind="arrow" data-ends="([^"]+)"/g)].map((m) => (m[1] ?? '').split(',').slice(2).map(Number));
    expect(ends).toHaveLength(2);
    const [p, q] = ends;
    expect(Math.hypot((p?.[0] ?? 0) - (q?.[0] ?? 0), (p?.[1] ?? 0) - (q?.[1] ?? 0))).toBeGreaterThanOrEqual(12);
  });
});

describe('what is put right does not get worse', () => {
  const tidy = (leaves: Record<string, Box>, edges: LayoutEdgeIn[], lines: Record<string, Point[]>, centered: string[] = []): ReadonlyMap<string, LaidEdge> => tidiedLines({ ...context(leaves, edges), centered }, laid(lines), {});

  it('keeps a line straight when its end moves on its box', () => {
    const leaves = { api: box(0, 0), bank: box(300, -100), mail: box(300, 10) };
    const edges: LayoutEdgeIn[] = [{ id: 'e0', from: 'api', to: 'bank', route: 'curved' }, { id: 'e1', from: 'api', to: 'mail' }];
    const line = tidy(leaves, edges, { e0: [at(100, 30), at(300, -70)], e1: [at(100, 36), at(300, 36)] }).get('e1');
    expect(line?.points).toHaveLength(2);
  });

  it('puts a line that is alone on a side in the middle of it', () => {
    const leaves = { a: box(0, 0, 100, 100), b: box(300, 40, 100, 100) };
    const line = tidy(leaves, [{ id: 'e0', from: 'a', to: 'b' }], { e0: [at(100, 70), at(300, 70)] }).get('e0');
    expect([line?.points[0], line?.points.at(-1)]).toEqual([at(100, 50), at(300, 90)]);
  });

  it('takes a step out of a line that is almost straight, without a way around', () => {
    const leaves = { dot: box(0, 0, 12, 12), choice: box(100, -8, 24, 24) };
    const line = tidy(leaves, [{ id: 'e0', from: 'dot', to: 'choice' }], { e0: [at(12, 6), at(50, 6), at(50, 4), at(100, 4)] }, ['dot', 'choice']).get('e0');
    expect(line?.points).toHaveLength(2);
  });

  it('leaves a wide turn between two rows where it is', () => {
    const leaves = { a: box(0, 0), b: box(200, 0), c: box(400, 0), d: box(0, 200), e: box(200, 200), f: box(400, 200) };
    const wide = [at(500, 30), at(560, 30), at(560, 130), at(-60, 130), at(-60, 230), at(0, 230)];
    expect(tidy(leaves, [{ id: 'e0', from: 'c', to: 'd' }], { e0: wide }).get('e0')?.points).toEqual(wide);
  });

  it('does not go all around the drawing to save one clean crossing', () => {
    const leaves = { a: box(0, 300), b: box(900, 300), c: box(400, 0), d: box(400, 600) };
    const lines = { e0: [at(100, 330), at(900, 330)], e1: [at(450, 60), at(450, 600)] };
    const out = tidy(leaves, [{ id: 'e0', from: 'a', to: 'b' }, { id: 'e1', from: 'c', to: 'd' }], lines);
    expect(Object.fromEntries([...out].map(([id, { points }]) => [id, points]))).toEqual(lines);
  });
});

/** The same one without the search of other ways. */
class MovedOnly extends Tidy {
  protected override better(line: Parameters<Tidy['better']>[0]): Parameters<Tidy['better']>[0] {
    return line;
  }
}

describe('the runs that are moved without a search', () => {
  const moved = (leaves: Record<string, Box>, edges: LayoutEdgeIn[], lines: Record<string, Point[]>): Point[][] => {
    const out = new MovedOnly(context(leaves, edges), laid(lines), {}).run();
    return edges.map(({ id }) => out?.get(id)?.points ?? []);
  };

  it('take a short step out of the middle of a line, and leave the rest of it', () => {
    const steps = [at(100, 30), at(200, 30), at(200, 150), at(210, 150), at(210, 330), at(400, 330)];
    const [points = []] = moved({ a: box(0, 0), b: box(400, 300) }, [{ id: 'e0', from: 'a', to: 'b' }], { e0: steps });
    const x = points[1]?.x ?? 0;
    expect([200, 210]).toContain(x);
    expect(points).toEqual([at(100, 30), at(x, 30), at(x, 330), at(400, 330)]);
  });

  it('part two lines that go one over the other', () => {
    const leaves = { a: box(0, 0), b: box(400, 300), c: box(0, 100), d: box(400, 400) };
    const lines = { e0: [at(100, 30), at(250, 30), at(250, 330), at(400, 330)], e1: [at(100, 130), at(250, 130), at(250, 430), at(400, 430)] };
    const [one = [], two = []] = moved(leaves, [{ id: 'e0', from: 'a', to: 'b' }, { id: 'e1', from: 'c', to: 'd' }], lines);
    expect([one.length, two.length]).toEqual([4, 4]);
    expect(Math.abs((one[1]?.x ?? 0) - (two[1]?.x ?? 0))).toBeGreaterThanOrEqual(6);
  });
});

/** A drawing with lines that run into each other, some with a text, a port, a wide side or a turned box. */
function scene(seed: number): [RouteContext, Map<string, LaidEdge>, TidyRoom] {
  let state = seed * 7919 + 1;
  const random = (most: number): number => (state = (state * 16_807) % 2_147_483_647) % most;
  const size = 4 + random(14);
  const leaves = Object.fromEntries(Array.from({ length: size }, (_, i) => [`n${i}`, box((i % 5) * (110 + random(90)) + random(40), Math.floor(i / 5) * (80 + random(90)) + random(30), 30 + random(90), 20 + random(60))]));
  const edges = Array.from({ length: size + random(size) }, (_, i): LayoutEdgeIn => ({
    id: `e${i}`,
    from: `n${random(size)}`,
    to: `n${random(size)}`,
    ...(random(3) === 0 ? { label: { width: 20 + random(70), height: 14 } } : {}),
    ...(random(6) === 0 ? { side: 1 + random(9) } : {}),
    ...(random(9) === 0 ? { route: 'curved' as const } : {}),
    ...(random(7) === 0 ? { exit: 'right' as const, exitAt: 0.5 } : {}),
    ...(random(7) === 0 ? { enter: 'top' as const, enterAt: random(3) / 2 } : {}),
  }));
  const lines = new Map(edges.map((edge): [string, LaidEdge] => {
    const [a, b] = [leaves[edge.from] ?? box(0, 0), leaves[edge.to] ?? box(0, 0)];
    const [p, q] = [at(a.x + a.width, a.y + random(a.height + 1)), at(b.x, b.y + random(b.height + 1))];
    const middle = p.x + random(60);
    const points = random(6) === 0 ? [p, q] : [p, at(middle, p.y), at(middle, q.y), q];
    return [edge.id, { id: edge.id, points, ...(edge.label ? { label: { ...edge.label, x: middle + random(40) - 20, y: (p.y + q.y) / 2 + random(40) - 20 } } : {}) }];
  }));
  const room = random(2) === 0 ? {} : { frames: [box(-20, -20, 700, 300)], titles: [box(random(500), random(300), 90, 14)] };
  return [{ ...context(leaves, edges), centered: random(3) === 0 ? ['n0', 'n1'] : [], ...(random(3) === 0 ? { turns: { n2: { angle: 30 } } } : {}) }, lines, room];
}

/** The same one without leaving out what is far. */
class FullTidy extends Tidy {
  protected override isNear(): boolean {
    return true;
  }
}

describe('leaving out what is far', () => {
  it('finds the same wrong in each line, and gives the same lines', () => {
    let wrong = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const args = scene(seed);
      const [quick, full] = [new Tidy(...args), new FullTidy(...args)];
      const all = full.wrongs();
      expect(quick.wrongs(), `scene ${seed}`).toEqual(all);
      wrong += all.filter((faults) => faults.slice(0, 4).some((n) => n > 0)).length;
      // To put them right takes long, so only some are taken to their end.
      if (seed <= 8) expect(quick.run(), `scene ${seed}`).toEqual(full.run());
    }
    expect(wrong).toBeGreaterThan(500);
  });
});

describe('the lines that are kept', () => {
  const wall = { a: box(0, 0), b: box(300, 0), c: box(150, -7) };
  const edges: LayoutEdgeIn[] = [{ id: 'e0', from: 'a', to: 'b' }];
  const lines = (): Map<string, LaidEdge> => laid({ e0: [at(100, 30), at(300, 30)] });

  it('come back without looking at the drawing again, and nobody can change them', () => {
    const first = tidiedLines(context(wall, edges), lines(), {});
    const [runs, before] = [tidyRunCount(), structuredClone(first)];
    first.get('e0')?.points.push(at(-1, -1));
    const second = tidiedLines(context(wall, edges), lines(), {});
    expect(second).toEqual(before);
    second.get('e0')?.points.splice(0);
    expect(tidiedLines(context(wall, edges), lines(), {})).toEqual(before);
    expect(tidyRunCount()).toBe(runs);
  });

  it('are looked at again when any datum changes', () => {
    const route = context(wall, edges);
    const changed: [RouteContext, Map<string, LaidEdge>, TidyRoom][] = [
      [context({ ...wall, c: box(151, -7) }, edges), lines(), {}],
      [context(wall, [{ id: 'e0', from: 'a', to: 'b', side: 3 }]), lines(), {}],
      [{ ...route, centered: ['a'] }, lines(), {}],
      [{ ...route, turns: { c: { angle: 45 } } }, lines(), {}],
      [route, laid({ e0: [at(100, 31), at(300, 31)] }), {}],
      [route, lines(), { titles: [box(120, 80, 60, 14)] }],
      [route, lines(), { frames: [box(120, -40, 160, 200)] }],
      [route, lines(), { fixed: ['e0'] }],
      [route, lines(), { outlines: { a: { angle: 0, outline: [[at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5), at(0.5, 0)]] } } }],
    ];
    tidiedLines(route, lines(), {});
    for (const args of changed) {
      const runs = tidyRunCount();
      tidiedLines(...args);
      expect(tidyRunCount()).toBe(runs + 1);
    }
  });
});

describe('the drawing put right', () => {
  it('never has more lines over something than before', () => {
    const wrongOf = (tidy: Tidy): number[] => tidy.wrongs().reduce<number[]>((sum, f) => sum.map((v, k) => v + (f[k] ?? 0)), [0, 0]);
    for (let seed = 1; seed <= 8; seed++) {
      const [route, lines, room] = scene(seed);
      const before = wrongOf(new Tidy(route, lines, room));
      const after = wrongOf(new Tidy(route, tidiedLines(route, lines, room), room));
      expect(after[0], `scene ${seed}`).toBeLessThanOrEqual(before[0] ?? 0);
    }
  });
});
