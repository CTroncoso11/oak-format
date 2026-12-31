// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { Programs } from './programs.js';
import { Stage } from './stage.js';

const DIAGRAM = {
  type: 'flow',
  format: 3,
  animate: { loop: false, steps: [{ ids: ['a'], holdMs: 500 }, { ids: ['b'], holdMs: 500 }] },
  nodes: [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }],
  edges: [{ from: 'a', to: 'b' }],
  taps: [{ on: 'a', actions: [{ do: 'show', on: ['b'] }] }],
};

let now = 0;
let asked = new Map<number, FrameRequestCallback>();
let nth = 0;

/** Runs the frames of this many milliseconds, and says how many were asked for. */
function pass(ms: number): number {
  let count = 0;
  for (const end = now + ms; now < end; ) {
    now += 16;
    const frames = [...asked.values()];
    asked = new Map();
    count += frames.length;
    for (const frame of frames) frame(now);
  }
  return count;
}

async function staged(options: { calm?: boolean; opens?: 'scene' | 'build' } = {}): Promise<{ stage: Stage; place: HTMLElement }> {
  const { spec } = readDiagram(DIAGRAM);
  const { svg } = await renderDiagram(spec);
  const place = document.createElement('div');
  document.body.append(place);
  return { stage: new Stage(new Programs(svg, JSON.parse(JSON.stringify(spec))), { place, calm: false, say: (name) => name, ...options }), place };
}

beforeEach(() => {
  now = 0;
  asked = new Map();
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    asked.set(++nth, frame);
    return nth;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => asked.delete(id));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the frames that a stage asks for', () => {
  it('asks for none while its drawing is still', async () => {
    await staged();
    expect(asked.size).toBe(0);
  });

  it.each([false, true])('stops asking at the end and when it is paused, and goes on after that (calm: %s)', async (calm) => {
    const { stage } = await staged({ opens: 'build', calm });
    const { playback, timeline } = stage.state;
    if (!playback || !timeline) throw new Error('nothing plays');
    expect(asked.size).toBe(1);
    pass(200);
    playback.pause();
    pass(32);
    expect(pass(5000)).toBe(0);
    playback.play();
    expect(asked.size).toBe(1);
    pass(timeline.totalMs * 3);
    expect(playback.playing).toBe(false);
    expect(pass(5000)).toBe(0);
    playback.seek(100);
    playback.play();
    expect(asked.size).toBe(1);
    pass(timeline.totalMs * 3);
    expect(playback.playing).toBe(false);
  });

  it('asks for one at a time, and for none when it is gone', async () => {
    const { stage } = await staged({ opens: 'build' });
    const { playback } = stage.state;
    playback?.pause();
    playback?.play();
    playback?.seek(10);
    expect(asked.size).toBe(1);
    stage.reset();
    expect(asked.size).toBe(1);
    stage.destroy();
    playback?.play();
    expect(asked.size).toBe(0);
  });

  it('plays a tap that waited when what plays ends, also after a pause', async () => {
    const { stage } = await staged({ opens: 'build' });
    const { playback, timeline } = stage.state;
    if (!playback || !timeline) throw new Error('nothing plays');
    stage.tap('a');
    expect(stage.state.waiting).toHaveLength(1);
    pass(200);
    playback.pause();
    pass(1000);
    expect(stage.state.showing.kind).toBe('own');
    playback.play();
    pass(timeline.totalMs * 2);
    expect(stage.state.showing).toMatchObject({ kind: 'tap', id: 'a' });
    expect(stage.state.waiting).toHaveLength(0);
    pass(60_000);
    expect(pass(1000)).toBe(0);
  });
});
