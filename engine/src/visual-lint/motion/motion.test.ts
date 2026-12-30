import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { parseDiagram, renderDiagram } from '../../render/index.js';
import { snapshotOf } from '../snapshot.js';
import { BLACK, hexOf, type Rgba } from '../color.js';
import type { Finding, RuleId, Snapshot } from '../types.js';
import { Budget, coveredSpans, touches, without, worstOf, type Mover, type Shape } from './contact.js';
import { waitFault } from './events.js';
import { flashesOf, lightSwings, worstSecond, type Sample } from './flashes.js';
import { checkMotion, type MotionCheckOptions } from './index.js';
import { coloursIn } from './paint.js';
import { readingMs } from './rules.js';

const ALL: RuleId[] = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06'];

const boxed = (width: number, height: number): Shape => ({ box: { x: -width / 2, y: -height / 2, width, height } });
const going = (shape: Shape, ...keys: [t: number, x: number, y: number][]): Mover => ({ shapes: [shape], keys: keys.map(([t, x, y]) => ({ t, x, y })) });
const still = (shape: Shape, x = 0, y = 0, until = 10): Mover => going(shape, [0, x, y], [until, x, y]);
const near = (spans: readonly (readonly [number, number])[], expected: [number, number][]): void => {
  expect(spans).toHaveLength(expected.length);
  spans.forEach(([a, b], i) => {
    expect(a).toBeCloseTo(expected[i]?.[0] ?? NaN, 6);
    expect(b).toBeCloseTo(expected[i]?.[1] ?? NaN, 6);
  });
};

describe('when two things touch', () => {
  const packet = going(boxed(4, 4), [0, 0, 0], [10, 100, 0]);
  it('finds a touch between two frames', () => {
    near(touches(packet, still(boxed(4, 20), 50)), [[4.6, 5.4]]);
    expect(touches(packet, still(boxed(4, 20), 50, 13))).toEqual([]);
  });
  it('sees both move', () => near(touches(packet, going(boxed(4, 4), [0, 100, 0], [10, 0, 0])), [[4.8, 5.2]]));
  it('finds it at once in a place of the way that has more points', () => near(touches(going(boxed(4, 4), [0, 0, 0], [3, 30, 0], [5, 50, 0], [10, 100, 0]), still(boxed(4, 20), 50)), [[4.6, 5.4]]));
  it('knows the round corner of a disc', () => {
    near(touches(going({ disc: 5 }, [0, 0, 0], [10, 100, 0]), still({ disc: 5 }, 50)), [[4, 6]]);
    // Its box touches the corner of the other one, and the disc does not.
    expect(touches(going({ disc: 5 }, [0, 0, 0], [10, 0, 1e-3]), still(boxed(4, 4), 6, 6))).toEqual([]);
    near(touches(going({ disc: 5 }, [0, 0, 0], [10, 100, 0]), still(boxed(20, 4), 50)), [[3.5, 6.5]]);
  });
  it('says how much, and for how long too much', () => {
    const wall = still(boxed(40, 40), 50);
    expect(worstOf(packet, wall, [2.8, 7.2]).area).toBeCloseTo(16, 6);
    near(coveredSpans(packet, wall, 0.3).map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]), [[2.92, 7.08]]);
    expect(without([[0, 10]], [[2, 3], [9, 12]])).toEqual([[0, 2], [3, 9]]);
  });
  it('does no more work than it was given', () => {
    const budget = new Budget(1);
    touches(packet, still(boxed(4, 20), 50), budget);
    expect(budget.isOver).toBe(true);
  });
});

describe('reading', () => {
  it('needs time for the words and for the letters', () => {
    // Six words of four letters.
    expect(readingMs('once more they will read this')).toBeCloseTo(2250, 6);
    expect(readingMs('go')).toBe(1050);
    expect(readingMs('é'.normalize('NFD').repeat(30))).toBeCloseTo(2250, 6);
  });
});

describe('the wait between two things', () => {
  it('is early, right, late or not known', () => {
    expect(waitFault(-50, { least: 0, most: Infinity })).toBe(-50);
    expect(waitFault(0, { least: 0, most: Infinity })).toBe(0);
    expect(waitFault(350, { least: 100, most: 300 })).toBe(50);
    expect(waitFault(95, { least: 100, most: 300 }, 10)).toBeUndefined();
  });
});

describe('flashes', () => {
  const grey = (light: number): Rgba => {
    const v = (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055);
    return { r: v, g: v, b: v, a: 1 };
  };
  const series = (lights: readonly number[], every: number): Sample[] => lights.map((light, i) => ({ t: i * every, color: grey(light) }));
  it('counts four in eight changes', () => expect(flashesOf(series([0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1], 100)).flashes).toBe(4));
  it('lets three be, and four in more than a second', () => {
    expect(flashesOf(series([0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1], 160)).flashes).toBe(3);
    expect(flashesOf(series([0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1], 200)).flashes).toBeLessThan(4);
  });
  it('does not count a change between light colours, nor a small one', () => {
    expect(flashesOf(series([0.85, 1, 0.85, 1, 0.85, 1, 0.85, 1, 0.85], 50)).flashes).toBe(0);
    expect(lightSwings([0.3, 0.35, 0.3, 0.35].map((light, i) => ({ t: i * 10, light })))).toEqual([]);
  });
  it('takes small steps the same way for one change', () => expect(lightSwings([0.1, 0.2, 0.4, 0.9].map((light, i) => ({ t: i * 10, light })))).toHaveLength(1));
  it('uses each change once', () => expect(worstSecond([0, 1, 2].map((i) => ({ from: i * 100, to: i * 100 + 100 }))).flashes).toBe(1));
  it('sees a strong red', () => {
    const [red, blue] = [{ r: 1, g: 0, b: 0, a: 1 }, { r: 0, g: 0, b: 1, a: 1 }];
    expect(flashesOf(Array.from({ length: 9 }, (_, i) => ({ t: i * 100, color: i % 2 ? red : blue })))).toMatchObject({ flashes: 4 });
  });
});

/** What the rules say of a file, as it is drawn and played. */
async function motionOf(text: string, options: Partial<MotionCheckOptions> = {}, change: (s: Snapshot) => Snapshot = (s) => s): Promise<{ told: string[]; findings: Finding[]; count: (id: RuleId, what: 'pass' | 'na' | 'fail' | 'unknown') => number; rounds: number }> {
  const spec = parseDiagram(parseOak(text).data);
  const drawn = await renderDiagram(spec);
  const checks = checkMotion(spec, drawn, change(snapshotOf(drawn, spec, { theme: 'light' })), { profile: 'standard', rules: ALL, ...options });
  const findings = checks.flatMap((c) => c.findings);
  return { findings, told: findings.map((f) => `${f.id} ${f.severity} ${f.paths[0]?.join('.') ?? ''}`), count: (id, what) => checks.reduce((sum, c) => sum + (c.counts[id]?.[what] ?? 0), 0), rounds: checks.length };
}

const HEAD = `architecture right format 3
packet ask "Ask" [shape: pill, size: 18]
packet yes "Yes" [shape: pill, size: 18]
packet dot [size: 10]
a "A"
b "B"
c "C"
a -> b
b -> c
`;

describe('the colours of a theme', () => {
  it('gives each one its own, also after one that paints nothing', async () => {
    const drawn = await renderDiagram(parseDiagram(parseOak('flow\na "A"\n').data));
    const at = (theme: 'light' | 'dark') => coloursIn(drawn, snapshotOf(drawn, undefined, { theme }), ['none', '#2f6db5', '', 'var(--accent)'], undefined);
    expect(hexOf(at('light').get('#2f6db5') ?? BLACK)).toBe('#2f6db5');
    expect(at('light').has('none')).toBe(false);
    expect(at('dark').get('var(--accent)')).not.toEqual(at('light').get('var(--accent)'));
  });
});

describe('a diagram that plays', () => {
  it('has nothing to say of one that does not move', async () => {
    const { count, told, rounds } = await motionOf(HEAD);
    expect([rounds, told]).toEqual([1, []]);
    for (const id of ALL) expect(count(id, 'na'), id).toBe(1);
  });

  it('lets a packet leave, pass through its own boxes and arrive', async () => {
    const { told, count } = await motionOf(`${HEAD}animate scene
  step : "It goes" hold 4000ms
    send ask a -> b -> c [over: 2000ms]
`);
    expect(told).toEqual([]);
    expect(count('M03', 'pass')).toBe(1);
  });

  it('M01 and M03: finds a box that is in the way', async () => {
    const text = `${HEAD}animate scene
  step : "It goes" hold 4000ms
    send ask a -> b [over: 2000ms]
`;
    const { findings } = await motionOf(text, {}, (s) => {
      const [a, b] = ['a', 'b'].map((n) => s.nodes.find((one) => one.name === n)?.box);
      if (!a || !b) return s;
      const box = { x: (a.x + a.width + b.x) / 2 - 12, y: a.y, width: 24, height: a.height };
      return { ...s, nodes: [...s.nodes, { id: 'node:x', name: 'x', kind: 'node' as const, z: 10, opacity: 1, border: 1, box, body: [[{ x: box.x, y: box.y }, { x: box.x + 24, y: box.y }, { x: box.x + 24, y: box.y + box.height }, { x: box.x, y: box.y + box.height }]] }] };
    });
    expect(findings.map((f) => f.id)).toEqual(['M01', 'M03']);
    expect(findings[0]).toMatchObject({ severity: 'high', paths: expect.arrayContaining([['animate', 'steps', 0, 'actions', 0]]) });
    const { fromMs, toMs, value } = findings[0]?.measurement ?? { fromMs: NaN, toMs: NaN, value: NaN };
    expect(Number(toMs) - Number(fromMs)).toBeCloseTo(Number(value), 6);
    expect(findings[0]?.context.timeMs).toBeGreaterThan(0);
  });

  it('M01: finds two packets that meet, and not the ones that follow each other', async () => {
    const meet = await motionOf(`${HEAD}animate scene
  step : "They meet" hold 4000ms
    send ask a -> b [over: 2000ms]
    send yes b -> a [over: 2000ms]
`);
    expect(meet.told).toEqual(['M01 high animate.steps.0.actions.1']);
    const flow = await motionOf(`${HEAD}animate scene
  step : "They follow" hold 4000ms
    send ask a -> b [over: 2000ms, count: 6, every: 60ms]
`);
    expect(flow.told).toEqual([]);
  });

  it('M02: a text and a packet need their time', async () => {
    const { findings } = await motionOf(`${HEAD}animate scene
  step : "A very long text that nobody can read in so little time" hold 700ms
    send dot a -> b [over: 200ms]
  step : "End"
    send dot b -> c
`);
    expect(findings.map((f) => [f.id, f.severity, f.paths[0]?.join('.')])).toEqual([['M02', 'medium', 'animate.steps.0'], ['M02', 'medium', 'animate.steps.1'], ['M02', 'medium', 'animate.steps.0.actions.0']]);
    expect(findings[2]?.measurement).toMatchObject({ value: 200, threshold: 300 });
  });

  it('M04: the answer of a case waits for the question', async () => {
    const at = (delay: number, answer = `    send yes b -> a [over: 500ms, delay: ${delay}ms]\n`): string => `${HEAD}scenario ok "Fine" [expect: "Yes"]
  step : "It asks" hold 4000ms
    send ask a -> b [over: 500ms, ease: linear]
${answer}`;
    const early = (await motionOf(at(450))).findings.filter((f) => f.id === 'M04');
    expect(early).toMatchObject([{ severity: 'high', context: { scenario: 'ok' }, measurement: { value: -50 } }]);
    expect((await motionOf(at(500))).findings.filter((f) => f.id === 'M04')).toEqual([]);
    expect((await motionOf(at(0, ''))).findings.filter((f) => f.id === 'M04')).toMatchObject([{ measurement: { expected: 'Yes' } }]);
  });

  it('M05: what goes on for long needs a way to stop it', async () => {
    const text = `${HEAD}animate scene loop
  step : "It goes" hold 6000ms
    send ask a -> b [over: 2000ms]
`;
    expect((await motionOf(text)).count('M05', 'pass')).toBe(1);
    expect((await motionOf(text, { hasControls: false })).findings.filter((f) => f.id === 'M05')).toMatchObject([{ severity: 'high', measurement: { neverEnds: true } }]);
  });

  it('M06: finds a box that flashes, and lets a slow one be', async () => {
    const blink = (over: number): string => `${HEAD}motion blink ${over}ms
  at 0% [opacity: 1]
  at 50% [opacity: 0]
  at 100% [opacity: 1]
style node [fill: "#000000"]
animate scene
  step : "It blinks" hold 4000ms
    play blink on a [times: 8]
`;
    expect((await motionOf(blink(200))).findings.filter((f) => f.id === 'M06')).toMatchObject([{ severity: 'critical', subject: ['a'], measurement: { value: 5 } }]);
    expect((await motionOf(blink(900))).findings.filter((f) => f.id === 'M06')).toEqual([]);
  });

  it('M03: a packet needs a size and a colour of its own', async () => {
    const text = (look: string): string => `architecture right format 3
packet dot [${look}]
a "A"
b "B"
a -> b
animate scene
  step : "It goes" hold 4000ms
    send dot a -> b [over: 2000ms]
`;
    expect((await motionOf(text('size: 10, color: "#fafafa"'))).findings).toMatchObject([{ id: 'M03', measurement: { unit: 'ratio', threshold: 3 } }]);
    expect((await motionOf(text('size: 10, color: "#003366"'))).findings).toEqual([]);
    expect((await motionOf(text('size: 10, color: "#003366"'), { limits: { packetPx: 12 } })).findings).toMatchObject([{ id: 'M03', measurement: { value: 10, unit: 'px' } }]);
  });

  it('looks only at the cases and at the rules that were asked', async () => {
    const text = `${HEAD}animate scene
  step : "It goes" hold 3000ms
    send ask a -> b
scenario one "One"
  step : "One" hold 3000ms
    send ask a -> b
`;
    expect((await motionOf(text)).rounds).toBe(2);
    expect((await motionOf(text, { scenarios: ['one'] })).rounds).toBe(1);
    expect((await motionOf(text, { rules: ['P01'] })).rounds).toBe(0);
    expect((await motionOf(text, { isFirstTheme: false })).count('M02', 'pass')).toBe(0);
  });
});
