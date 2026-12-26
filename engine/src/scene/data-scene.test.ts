import { describe, expect, it } from 'vitest';
import type { Dataset } from '../model/data/types.js';
import type { Action, FrameLook, PacketDefinition } from '../model/scene/data.js';
import type { AnimateStep, MotionBox } from '../motion/types.js';
import { compileScene } from './compile.js';
import { viewAt } from './camera.js';
import { metricAt, pointsAt, rowsAt } from './content/data.js';
import { contentAt } from './content/moments.js';
import type { StartData } from './content/types.js';
import { compileScenario, meets } from './scenario.js';
import { compileTap, stateOfRound } from './tap.js';
import type { Scene, SceneInput, ScenePiece, SceneProperty, SceneValue } from './types.js';

/* What the actions of `format 3` do in a round, without a drawing. */

const REST = { scale: 1, rotate: 0, x: 0, y: 0, opacity: 1, fill: '#ffffff', fillTo: '', stroke: '#000000', textColor: '#111111', weight: 1.5, radius: 6, dash: [], line: 'solid', shadowColor: '#000000', shadowX: 0, shadowY: 2, shadowBlur: 6, shadowOpacity: 0 } as const;
const FRAME: MotionBox = { x: -20, y: -10, width: 540, height: 200 };
const box = (id: string, x: number): Omit<ScenePiece, 'index'> => ({ ref: { in: 'node', id }, role: 'node', look: {}, box: { x, y: 60, width: 100, height: 40 }, rest: REST, texts: { title: id } });
const edge = (index: number, from: string, to: string, x1: number, x2: number): Omit<ScenePiece, 'index'> => ({ ref: { in: 'edge', index }, role: 'edge', from, to, look: {}, box: { x: 0, y: 0, width: 0, height: 0 }, line: [{ x: x1, y: 80 }, { x: x2, y: 80 }], rest: { opacity: 1, color: '#0000ff', weight: 1.4, dash: [], line: 'solid' } });
const PIECES: ScenePiece[] = [box('a', 0), box('b', 200), box('c', 400), box('__proto__', 400), edge(0, 'a', 'b', 100, 200), edge(1, 'b', 'c', 300, 400)].map((piece, index) => ({ ...piece, index }));

const PACKETS: Record<string, PacketDefinition> = {
  plain: { label: 'Hola' },
  order: { label: 'POST /orders', headers: true, fields: [{ name: 'id', value: 7 }, { name: 'token', value: 'S3CR3T', private: true }] },
  fail: { label: '503 Sin servicio' },
};
const ORDERS: Dataset = { columns: [{ name: 'id', type: 'number' }, { name: 'state', type: 'text' }], rows: [[1, 'new'], [2, 'paid']] };

function inputOf(steps: AnimateStep[], data?: StartData, frames: (FrameLook & { at: number })[] = [{ at: 0, scaleX: 1 }, { at: 50, scaleX: 2, scaleY: 0.5 }, { at: 100, scaleX: 1 }]): SceneInput {
  return { frame: FRAME, pieces: PIECES, definitions: { motions: { squash: { durationMs: 1000, frames, burst: 8 } }, packets: PACKETS }, preset: 'scene', animate: { steps }, ...(data ? { data } : {}) };
}
const sceneOf = (actions: Action[], data?: StartData): Scene => compileScene(inputOf([{ actions }], data));

/** The text that a slot shows alone, or all that is seen in it. */
function textsAt(scene: Scene, atMs: number, slot = 'title', piece = 0): string[] {
  const found = scene.contents?.find((one) => one.piece === piece && one.slot === slot);
  return found ? contentAt(found, atMs, scene.totalMs).map(({ content }) => (content === undefined ? '(still)' : 'text' in content ? content.text : content.svg)) : ['(still)'];
}
const valueOf = (scene: Scene, piece: number, property: SceneProperty, atMs: number): SceneValue | undefined => {
  const track = scene.tracks.find((one) => one.piece === piece && one.property === property);
  return track && pointsAt(track.points, atMs);
};
const isInside = (view: MotionBox, frame: MotionBox): boolean => view.x >= frame.x - 0.01 && view.y >= frame.y - 0.01 && view.x + view.width <= frame.x + frame.width + 0.01 && view.y + view.height <= frame.y + frame.height + 0.01;

describe('a scene of format 2', () => {
  it('has none of the new fields', () => {
    const scene = sceneOf([{ do: 'send', packet: 'plain', path: ['a', 'b'] }, { do: 'set', on: 'a', look: { scale: 1.2 } }]);
    for (const key of ['camera', 'bursts', 'contents', 'data']) expect(scene).not.toHaveProperty(key);
    for (const key of ['card', 'changes']) expect(scene.trips[0]).not.toHaveProperty(key);
  });
});

describe('count', () => {
  const up = sceneOf([{ do: 'count', on: 'a', from: 0, to: 1000, before: '$', after: ' x', overMs: 1000, ease: 'linear', delayMs: 200 }], { lang: 'es' });

  it('shows what is drawn before it starts, goes up and stays at its end', () => {
    expect(textsAt(up, 100)).toEqual(['(still)']);
    const seen = [300, 700, 1100].map((atMs) => Number(textsAt(up, atMs)[0]?.replace(/\D/g, '')));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(textsAt(up, up.totalMs)).toEqual(['a $1.000 x']);
  });

  it('counts the same whatever is asked first', () => {
    const late = textsAt(up, 900);
    textsAt(up, 300);
    expect(textsAt(up, 900)).toEqual(late);
  });

  it('turns the digits in one content', () => {
    const [content] = sceneOf([{ do: 'count', on: 'a', from: 5, to: 12, with: 'wheel' }]).contents ?? [];
    expect(content?.frames).toEqual([{ atMs: 0, overMs: 1200, content: { text: 'a 12', rollFrom: 'a 5' } }]);
  });

  it('jumps when it gets there, and the piece with it', () => {
    const scene = sceneOf([{ do: 'count', on: 'a', from: 0, to: 9, with: 'jump', overMs: 1000 }]);
    expect(textsAt(scene, 650)).toEqual(['a 9']);
    expect(valueOf(scene, 0, 'scale', 300)).toBe(1);
    expect(Number(valueOf(scene, 0, 'scale', 760))).toBeGreaterThan(1.2);
    expect(valueOf(scene, 0, 'scale', 1000)).toBe(1);
  });

  it('is cut by the next one', () => {
    const scene = sceneOf([{ do: 'count', on: 'a', from: 0, to: 100, overMs: 1000 }, { do: 'write', on: 'a', part: 'title', text: 'Stop', overMs: 0, delayMs: 500 }]);
    expect(textsAt(scene, 501)).toEqual(['Stop']);
    expect(textsAt(scene, 1000)).toEqual(['Stop']);
  });

  it('does not grow without end when many of them last long', () => {
    const scene = sceneOf(Array.from({ length: 60 }, (_, i): Action => ({ do: 'count', on: 'a', from: 0, to: 1e6, overMs: 1000, delayMs: i * 900 })));
    expect(scene.contents?.[0]?.frames.length).toBeLessThan(1700);
  });

  it('leaves a note for a piece that is not there or has no text', () => {
    const scene = sceneOf([{ do: 'count', on: 'nobody', from: 0, to: 1 }]);
    expect(scene.contents).toBeUndefined();
    expect(scene.warnings).toHaveLength(1);
  });

  it('works in a piece named __proto__', () => {
    expect(textsAt(sceneOf([{ do: 'count', on: '__proto__', from: 0, to: 3 }]), 1200, 'title', 3)).toEqual(['__proto__ 3']);
  });
});

describe('write', () => {
  it('goes to the subtitle unless it says the title', () => {
    expect(sceneOf([{ do: 'write', on: 'a', text: 'x' }]).contents?.[0]?.slot).toBe('subtitle');
    expect(sceneOf([{ do: 'write', on: 'a', text: 'x', part: 'title' }]).contents?.[0]?.slot).toBe('title');
  });

  it('fades the old one out before the new one comes in', () => {
    const scene = sceneOf([{ do: 'write', on: 'a', text: 'New', part: 'title', overMs: 1000 }]);
    expect(textsAt(scene, 250)).toEqual(['(still)']);
    expect(textsAt(scene, 750)).toEqual(['New']);
  });

  it('turns over: never two texts at the same time', () => {
    const scene = sceneOf([{ do: 'write', on: 'a', text: 'New', part: 'title', with: 'flip', overMs: 1000 }]);
    for (let atMs = 0; atMs <= 1000; atMs += 50) expect(textsAt(scene, atMs)).toHaveLength(1);
    const [content] = scene.contents ?? [];
    expect(content && contentAt(content, 400, scene.totalMs)[0]?.squash).toBeLessThan(0.7);
  });

  it('types letter by letter, whole letters also with emojis', () => {
    const scene = sceneOf([{ do: 'write', on: 'a', text: '👩‍🚀ab', part: 'title', with: 'type', overMs: 1000 }]);
    const [content] = scene.contents ?? [];
    for (const { content: seen } of content?.frames ?? []) expect('text' in seen && /[\ud800-\udbff]$/.test(seen.text)).toBe(false);
    expect(textsAt(scene, 1000)).toEqual(['👩‍🚀ab']);
  });
});

describe('camera', () => {
  it('never shows what is out of the drawing', () => {
    const scene = sceneOf([
      { do: 'camera', to: 'a', zoom: 4, overMs: 400 },
      { do: 'send', packet: 'plain', path: ['a', 'b', 'c'], overMs: 2000, delayMs: 300 },
      { do: 'camera', follow: 'plain', zoom: 2.5, delayMs: 200, overMs: 500 },
      { do: 'camera', to: 'c', zoom: 3, delayMs: 1500 },
    ]);
    for (let atMs = 0; atMs <= scene.totalMs; atMs += 25) expect(isInside(viewAt(scene, atMs), FRAME)).toBe(true);
  });

  it('keeps the packet that it follows in the view', () => {
    const scene = sceneOf([{ do: 'camera', follow: 'plain', zoom: 2, overMs: 200, then: [] }, { do: 'send', packet: 'plain', path: ['a', 'b', 'c'], ease: 'linear', overMs: 2000 }]);
    for (const part of [0.3, 0.5, 0.8]) {
      const [view, x] = [viewAt(scene, part * 2000), 100 + 300 * part];
      expect(view.x).toBeLessThan(x);
      expect(view.x + view.width).toBeGreaterThan(x);
    }
  });

  it('goes back to everything, and cuts at once', () => {
    const scene = sceneOf([{ do: 'camera', to: 'b', cut: true, delayMs: 100 }, { do: 'camera', delayMs: 1000, overMs: 500 }]);
    expect(viewAt(scene, 99)).toEqual(FRAME);
    expect(viewAt(scene, 101).width).toBeLessThan(FRAME.width);
    expect(viewAt(scene, 1500)).toEqual(FRAME);
    expect(scene.camera?.cuts.every(({ ease }, i) => i === 0 || ease === 'jump')).toBe(true);
  });

  it('notes a packet that nobody sends', () => {
    const scene = sceneOf([{ do: 'camera', follow: 'plain' }]);
    expect(scene.camera).toBeUndefined();
    expect(scene.warnings).toHaveLength(1);
  });
});

describe('the data of a packet', () => {
  const send: Action = { do: 'send', packet: 'order', path: ['a', 'b'], overMs: 1000 };

  it('opens a card on arrival, without the private value', () => {
    const scene = sceneOf([send]);
    const card = scene.trips[0]?.card;
    expect(card?.openMs).toBe(1000);
    const texts = card?.looks[0]?.look.lines.map(({ text }) => text) ?? [];
    expect(texts).toContain('"id": 7,');
    expect(texts).toContain('"token": •••');
    expect(JSON.stringify(card)).not.toContain('S3CR3T');
  });

  it('marks what is new, other and gone, and hides a new private name', () => {
    const scene = sceneOf([{ ...send, then: [{ do: 'data', packet: 'order', title: 'PUT /x', fields: { id: 8, token: null, clave: 'HIDE' }, delayMs: 300 }] }]);
    const [, look] = scene.trips[0]?.card?.looks ?? [];
    expect(look?.atMs).toBe(1300);
    expect(look?.look.title).toBe('PUT /x');
    expect(look?.look.lines.filter(({ kind }) => kind === 'field').map(({ text, mark }) => [text, mark])).toEqual([['"id": 8,', 'other'], ['"clave": •••,', 'new'], ['"token": •••', 'gone']]);
    expect(JSON.stringify(scene.trips[0]?.card)).not.toContain('HIDE');
  });

  it('changes the next packets of that name too', () => {
    const scene = sceneOf([{ do: 'send', packet: 'plain', path: ['a', 'b'], overMs: 1000 }, { do: 'data', packet: 'plain', title: 'Adiós', delayMs: 500 }, { do: 'send', packet: 'plain', path: ['b', 'c'], delayMs: 1200 }]);
    expect(scene.trips.map(({ packet }) => packet.label)).toEqual(['Hola', 'Adiós']);
    expect(scene.trips[0]?.changes).toMatchObject([{ atMs: 500, packet: { label: 'Adiós' } }]);
  });
});

describe('sides and sparks', () => {
  it('moves only a side, and grows the frame for the sparks', () => {
    const scene = sceneOf([{ do: 'play', motion: 'squash', on: 'a', times: 2 }]);
    expect(valueOf(scene, 0, 'scaleX', 500)).toBe(2);
    expect(valueOf(scene, 0, 'scaleY', 500)).toBe(0.5);
    expect(valueOf(scene, 0, 'scaleY', 0)).toBe(1);
    expect(scene.bursts?.map(({ startMs, sparks }) => [startMs, sparks])).toEqual([[0, 8], [1000, 8]]);
    expect(scene.bounds.x).toBeLessThan(FRAME.x);
  });
});

describe('rows and metrics', () => {
  const data: StartData = { sets: new Map([['orders', ORDERS], ['__proto__', ORDERS]]), metrics: [{ piece: 'a', name: 'cpu', value: 40 }] };

  it('goes from one state to the next one', () => {
    const scene = sceneOf(
      [{ do: 'insert', data: 'orders', row: [3, 'new'], delayMs: 100 }, { do: 'update', data: 'orders', key: 1, cells: { state: 'paid' }, delayMs: 200 }, { do: 'delete', data: 'orders', key: 2, delayMs: 300 }],
      data,
    );
    const keys = (atMs: number): unknown => rowsAt(scene, 'orders', atMs)?.set.rows;
    expect(keys(0)).toEqual(ORDERS.rows);
    expect(keys(150)).toEqual([[1, 'new'], [2, 'paid'], [3, 'new']]);
    expect(keys(250)).toEqual([[1, 'paid'], [2, 'paid'], [3, 'new']]);
    expect(keys(9999)).toEqual([[1, 'paid'], [3, 'new']]);
    expect(ORDERS.rows).toHaveLength(2);
    expect(rowsAt(scene, 'nothing', 0)).toBeUndefined();
  });

  it('notes a row that is refused and a dataset that is not there', () => {
    const scene = sceneOf([{ do: 'insert', data: 'orders', row: [1, 'again'] }, { do: 'delete', data: 'constructor', key: 1 }], data);
    expect(rowsAt(scene, 'orders', 500)?.set.rows).toHaveLength(2);
    expect(scene.warnings).toHaveLength(2);
  });

  it('works in a dataset named __proto__', () => {
    expect(rowsAt(sceneOf([{ do: 'insert', data: '__proto__', row: [3, 'x'] }], data), '__proto__', 500)?.set.rows).toHaveLength(3);
  });

  it('selects until its step ends', () => {
    const scene = compileScene(inputOf([{ holdMs: 1000, actions: [{ do: 'select', data: 'orders', where: { state: 'paid' } }] }, { holdMs: 1000 }], data));
    expect(rowsAt(scene, 'orders', 500)?.marked).toEqual([1]);
    expect(rowsAt(scene, 'orders', 1500)?.marked).toBeUndefined();
  });

  it('moves a metric, one with no start from 0', () => {
    const scene = sceneOf([{ do: 'set', on: 'a', look: {}, metrics: { cpu: 80, constructor: 10 }, overMs: 1000, ease: 'linear' }], data);
    expect(metricAt(scene, 'a', 'cpu', 0)).toBe(40);
    expect(metricAt(scene, 'a', 'cpu', 500)).toBeCloseTo(60, 1);
    expect(metricAt(scene, 'a', 'cpu', 1000)).toBe(80);
    expect(metricAt(scene, 'a', 'constructor', 500)).toBeCloseTo(5, 1);
    expect(metricAt(scene, 'b', 'cpu', 500)).toBeUndefined();
  });

  it('asks a source only when what it reads changes', () => {
    let calls = 0;
    const sources: StartData['sources'] = [{ piece: 'b', slot: 'rows', reads: { data: ['orders'] }, draw: (state) => `<text>${(calls++, state.rows('orders')?.set.rows.length)}</text>` }];
    const scene = sceneOf([{ do: 'insert', data: 'orders', row: [3, 'x'], delayMs: 500 }, { do: 'set', on: 'b', look: {}, metrics: { cpu: 1 } }], { ...data, sources });
    expect(scene.contents).toMatchObject([{ piece: 1, slot: 'rows', frames: [{ atMs: 500, content: { svg: '<text>3</text>' }, enter: 'over' }] }]);
    expect(calls).toBeLessThan(5);
  });
});

describe('a tap', () => {
  const data: StartData = { sets: new Map([['orders', ORDERS], ['other', ORDERS]]), metrics: [{ piece: 'a', name: 'cpu', value: 40 }, { piece: 'b', name: 'cpu', value: 5 }] };
  const input = inputOf([{ actions: [{ do: 'set', on: 'a', look: { scale: 1.5 }, metrics: { cpu: 70 }, overMs: 100 }, { do: 'write', on: 'b', part: 'title', text: 'Seen', overMs: 0 }, { do: 'insert', data: 'orders', row: [3, 'x'] }] }], data);
  const tap = (actions: Action[], start = stateOfRound(input, 9999)): ReturnType<typeof compileTap> => compileTap({ on: 'a', actions }, { input, start });

  it('goes on from what is seen', () => {
    const round = tap([{ do: 'set', on: 'a', look: { rotate: 90 }, metrics: { cpu: 90 }, overMs: 100 }, { do: 'insert', data: 'orders', row: [4, 'y'] }]);
    expect(round.loop).toBe(false);
    expect(valueOf(round, 0, 'scale', 50)).toBe(1.5);
    expect(metricAt(round, 'a', 'cpu', 0)).toBe(70);
    expect(textsAt(round, 0, 'title', 1)).toEqual(['Seen']);
    expect(rowsAt(round, 'orders', 9999)?.set.rows).toHaveLength(4);
  });

  it('leaves its end for the next one, with what nobody touched', () => {
    const first = tap([{ do: 'set', on: 'c', look: { opacity: 0.5 } }]);
    const second = tap([{ do: 'insert', data: 'orders', row: [5, 'z'] }], first.end);
    expect(valueOf(second, 2, 'opacity', 0)).toBe(0.5);
    expect(valueOf(second, 0, 'scale', 0)).toBe(1.5);
    expect(metricAt(second, 'a', 'cpu', 0)).toBe(70);
    expect(metricAt(second, 'b', 'cpu', 0)).toBe(5);
    expect(rowsAt(second, 'orders', 9999)?.set.rows).toHaveLength(4);
    expect(rowsAt(second, 'other', 0)?.set.rows).toHaveLength(2);
  });

  it('starts at the still drawing without a state, and does not change its input', () => {
    const before = JSON.stringify(input);
    const round = compileTap({ on: 'a', actions: [{ do: 'set', on: 'a', look: { scale: 2 } }] }, { input });
    expect(valueOf(round, 0, 'scale', 0)).toBe(1);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe('a scenario', () => {
  const back: AnimateStep[] = [{ actions: [{ do: 'send', packet: 'plain', path: ['a', 'b'] }] }, { actions: [{ do: 'send', packet: 'fail', path: ['b', 'a'] }] }, { actions: [{ do: 'send', packet: 'plain', path: ['b', 'c'] }] }];

  it('says who arrives, and compares the last answer', () => {
    const round = compileScenario({ steps: back, expect: 503 }, inputOf([]));
    expect(round.arrivals.map(({ label, piece }) => [label, piece])).toEqual([['Hola', 'b'], ['503 Sin servicio', 'a'], ['Hola', 'c']]);
    expect(round.answer).toBe('503 Sin servicio');
    expect(round.isAsExpected).toBe(true);
    expect(compileScenario({ steps: back, expect: 200 }, inputOf([])).isAsExpected).toBe(false);
  });

  it('says nothing without expect, and is not as expected without an answer', () => {
    expect(compileScenario({ steps: back }, inputOf([]))).not.toHaveProperty('isAsExpected');
    expect(compileScenario({ steps: back.slice(0, 1), expect: 503 }, inputOf([])).isAsExpected).toBe(false);
  });

  it('looks for a number as a whole word, and for a text as it is', () => {
    expect(meets('1503', 503)).toBe(false);
    expect(meets('503: down', 503)).toBe(true);
    expect(meets('Pago ok', 'ok')).toBe(false);
    expect(meets(' ok ', 'ok')).toBe(true);
  });
});
