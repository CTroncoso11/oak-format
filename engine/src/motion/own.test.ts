import { describe, expect, it } from 'vitest';
import { frameLoop } from '../motion-encode/loop.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { applyMotion, timelineDurationMs } from './apply.js';
import { motionGraph } from './graph.js';
import { fitPeriod, freeLoopMs, liveMotionCss, movingLayer, ownMotionCss, ownMotionOf, periodMs } from './own.js';
import { MOTION_PRESETS } from './types.js';

type Fields = Record<string, string | number>;

const drawn = async (edges: Fields[], shapes: Fields[] = [], head: Fields = {}): Promise<string> => {
  const nodes = ['a', 'b', 'c'].map((id) => ({ id, label: id }));
  return (await renderDiagram(parseDiagram({ type: 'flow', ...head, nodes, edges, shapes }))).svg;
};
const AB = { from: 'a', to: 'b' };
const BC = { from: 'b', to: 'c' };

const layers = (svg: string): string[] => svg.match(/<g class="oak-mv">.*?<\/g>/g) ?? [];
const lineOf = (svg: string, from: string): string => /<path\b[^>]*>/.exec(svg.slice(svg.indexOf(`data-from="${from}"`)))?.[0] ?? '';
const pathData = (tag: string): string | undefined => /\sd="([^"]*)"/.exec(tag)?.[1];
/** Every endless animation of the CSS, in ms. */
const periods = (css: string): number[] => [...css.matchAll(/animation-duration:([\d.]+)ms/g)].map((m) => Number(m[1]));

describe('an arrow with its own motion', () => {
  it.each([undefined, ...MOTION_PRESETS])('moves over its exact line with preset %s', async (preset) => {
    const svg = await drawn([{ ...AB, motion: 'dot', line: 'dashed', color: 'red', route: 'curved' }, BC]);
    const out = applyMotion(svg, preset ? { preset } : {});
    const [layer] = layers(out);
    expect(layers(out)).toHaveLength(1);
    expect(pathData(layer ?? '')).toBe(pathData(lineOf(svg, 'a')));
    expect(layer).toMatch(/class="[^"]*el-dashed[^"]*"/);
    expect(layer).toContain('--ec:');
    expect(out).toContain('@keyframes oak-mv-dot');
  });

  it('moves a free arrow under its text, and one in a drawing without connections', async () => {
    const out = applyMotion(await drawn([], [{ id: 's', kind: 'arrow', x: 0, y: 200, x2: 90, y2: 200, text: 'va', motion: 'glow' }]), {});
    expect(out).toMatch(/<path class="sh-body"[^>]*\/><g class="oak-mv"><path class="sh-body"[^>]*\/><\/g><g class="oak-arrow-label"/);
    expect(out).toContain('@keyframes oak-mv-glow');
  });

  it('keeps `none` still in pulse and leaves the dashes of the rest alone', async () => {
    const out = applyMotion(await drawn([{ ...AB, motion: 'none' }, BC]), { preset: 'pulse' });
    expect(out.match(/class="oak-march"/g)).toHaveLength(1);
    expect(out.slice(out.indexOf('data-from="a"'), out.indexOf('</g>', out.indexOf('data-from="a"')))).not.toContain('oak-march');
    expect(layers(out)).toEqual([]);
    expect(out).not.toContain('oak-mv');
  });

  it('has one movement in pulse: its own', async () => {
    const out = applyMotion(await drawn([{ ...AB, motion: 'glow' }, BC]), { preset: 'pulse' });
    expect(layers(out)).toHaveLength(1);
    expect(out.match(/class="oak-march"/g)).toHaveLength(1);
  });

  it('starts at its origin once the arrow is drawn in build', async () => {
    const svg = await drawn([{ ...AB, motion: 'dot' }, BC]);
    const out = applyMotion(svg, { preset: 'build' });
    const drawnAt = 1700 + 480;
    const period = fitPeriod(1800, 5100);
    expect(out).toContain(`@keyframes oakm-v0{0%{opacity:0}${Number(((drawnAt / 5100) * 100).toFixed(3))}%{opacity:0}`);
    const delay = Number(/g\.oak-edge\[data-index="0"\]>\.oak-mv>path\{animation-delay:(-[\d.]+)ms\}/.exec(out)?.[1]);
    expect((drawnAt - delay) % period).toBeCloseTo(0, 2);
  });

  it('dims with its step in walkthrough, because the layer lives in the group that dims', async () => {
    const out = applyMotion(await drawn([{ ...AB, motion: 'dot' }, BC]), { preset: 'walkthrough' });
    expect(out).toMatch(/<g class="oak-edge" data-index="0"[^>]*>(?:(?!<\/g>).)*<g class="oak-mv">/);
    expect(out).not.toContain('oakm-v0');
  });

  it('is applied once', async () => {
    const once = applyMotion(await drawn([{ ...AB, motion: 'dot' }]), {});
    expect(layers(applyMotion(once, {}))).toHaveLength(1);
  });
});

describe('loops', () => {
  const slow = [{ motion: 'dashes', speed: 'slow' }, { motion: 'dot', speed: 'slow' }, { motion: 'glow', speed: 'fast' }] as const;

  it('fits a whole number of every period, whatever the length', async () => {
    const svg = await drawn([{ ...AB, motion: 'dashes', speed: 'fast' }, { ...BC, motion: 'dot', speed: 'slow' }, { from: 'a', to: 'c', motion: 'glow' }]);
    for (const opts of [{}, ...MOTION_PRESETS.map((preset) => ({ preset })), { preset: 'build', spec: { durationMs: 7350 } }, { preset: 'pulse', spec: { durationMs: 1000 } }] as const) {
      const total = timelineDurationMs(svg, opts);
      const found = periods(applyMotion(svg, opts));
      expect(found).toHaveLength(3);
      for (const period of found) {
        const turns = total / period;
        expect(Math.abs(turns - Math.round(turns)), `${period} in ${total}`).toBeLessThan(0.001);
        expect(Math.round(turns)).toBeGreaterThan(0);
      }
    }
  });

  it('without a preset lasts 2 s, or what the slowest movement needs', async () => {
    expect(timelineDurationMs(await drawn([AB]), {})).toBe(0);
    expect(frameLoop(timelineDurationMs(await drawn([{ ...AB, motion: 'dot' }]), {}))).toEqual(frameLoop(0));
    expect(timelineDurationMs(await drawn([{ ...AB, motion: 'dot', speed: 'slow' }]), {})).toBe(4000);
    expect(freeLoopMs(slow)).toBe(4000);
  });

  it('gives a pulse room for the slowest movement', async () => {
    expect(timelineDurationMs(await drawn([{ ...AB, motion: 'dot', speed: 'slow' }]), { preset: 'pulse' })).toBe(3600);
    expect(timelineDurationMs(await drawn([{ ...AB, motion: 'dot' }]), { preset: 'pulse' })).toBe(1800);
  });

  it('goes slower and faster than normal', () => {
    for (const motion of ['dashes', 'dot', 'glow'] as const) {
      expect(periodMs({ motion, speed: 'slow' })).toBeGreaterThan(periodMs({ motion, speed: 'normal' }));
      expect(periodMs({ motion, speed: 'fast' })).toBeLessThan(periodMs({ motion, speed: 'normal' }));
    }
  });
});

describe('speed without motion', () => {
  it('changes the dashes the preset plays, still in whole turns', async () => {
    const svg = await drawn([{ ...AB, speed: 'slow' }, BC]);
    expect(applyMotion(svg, { preset: 'pulse' })).toContain('.oak-pulse .oak-edge[data-speed="slow"]:not([data-motion])>.oak-march{animation-duration:900ms}');
    expect(applyMotion(svg, {})).toContain('.oak-animated .oak-edge[data-speed="slow"]:not([data-motion])>path{animation-duration:2000ms!important}');
    expect(timelineDurationMs(svg, { preset: 'pulse', spec: { durationMs: 450 } })).toBe(900);
  });
});

describe('the dashes under the pointer', () => {
  it.each([
    ['do not take the speed of the dashes of always', { format: 2 }, 'path:not(.oak-march)'],
    ['keep the rule that they had in a file without format', {}, 'path'],
  ])('%s', async (_name, head, line) => {
    const svg = applyMotion(await drawn([{ ...AB, speed: 'slow' }], [], head), { hover: true });
    expect(svg).toContain('class="oak-march"');
    expect(svg).toContain(`.oak-animated .oak-edge[data-speed="slow"]:not([data-motion])>${line}{animation-duration:2000ms!important}`);
  });
});

describe('reduced motion and static drawings', () => {
  it('hides the layer, so the line stays complete and still', () => {
    const css = liveMotionCss();
    expect(css).toContain('@media (prefers-reduced-motion: reduce){:root:not(.motion-full) .oak-mv{display:none}}');
    expect(css).toContain(':root.motion-reduced .oak-mv{display:none}');
    expect(css).toContain('@media print{.oak-mv{display:none}}');
  });

  it('draws nothing of it in the static SVG', async () => {
    expect(await drawn([{ ...AB, motion: 'dot' }])).not.toContain('oak-mv');
  });

  it('changes nothing in a drawing without the fields', async () => {
    const svg = await drawn([AB, BC]);
    expect(applyMotion(svg, {})).toBe(svg);
    expect(motionGraph(svg)).not.toHaveProperty('moving');
    for (const preset of MOTION_PRESETS) expect(applyMotion(svg, { preset })).not.toMatch(/oak-mv|oakm-v|data-speed/);
  });
});

describe('pieces for a drawing that is on screen', () => {
  it('reads the movement of an element and builds its layer from the line', () => {
    const attrs = new Map([['data-motion', 'dot'], ['data-speed', 'fast']]);
    expect(ownMotionOf((name) => attrs.get(name) ?? null)).toEqual({ motion: 'dot', speed: 'fast' });
    expect(ownMotionOf(() => null)).toBeUndefined();
    expect(ownMotionOf((name) => (name === 'data-motion' ? 'none' : null))).toBeUndefined();
    expect(movingLayer('<path class="e-flow" style="--ec:#111111" d="M0 0L5 0" marker-end="url(#x)"></path>', 'dot')).toBe(
      '<g class="oak-mv"><path pathLength="100" class="e-flow" style="--ec:#111111" d="M0 0L5 0"/></g>',
    );
  });

  it('covers the nine combinations, and the round trips of the two that travel', () => {
    expect(periods(liveMotionCss())).toHaveLength(9 + 6);
    expect(ownMotionCss([])).toBe('');
  });
});

describe('a class relation drawn from its target', () => {
  const relation = async (kind: string, motion?: string): Promise<string> =>
    (await renderDiagram(parseDiagram({ type: 'class', classes: [{ id: 'C' }, { id: 'P' }], relations: [{ from: 'C', to: 'P', kind, ...(motion ? { motion } : {}) }] }))).svg;

  it.each(['inheritance', 'implementation'])('moves from the child to the parent in %s', async (kind) => {
    for (const motion of ['dashes', 'dot', 'glow']) {
      const svg = await relation(kind, motion);
      expect(svg).toMatch(/data-from="P" data-to="C"[^>]* data-motion-way="back"/);
      expect(applyMotion(svg, {})).toContain('[data-motion-way="back"]>.oak-mv>path{animation-direction:reverse}');
    }
    expect(await relation(kind)).not.toContain('data-motion-way');
  });

  it('leaves the rest of the relations as they are drawn', async () => {
    expect(await relation('association', 'dot')).not.toContain('data-motion-way');
  });
});

/** The direction the CSS gives the layer of the first connection, by the most specific rule that matches it. */
function directionOf(css: string, open: string): string {
  const has = (condition: string): boolean => {
    const not = /^:not\((.*)\)$/.exec(condition);
    return not ? !open.includes((not[1] ?? '').slice(1, -1)) : open.includes(condition.slice(1, -1));
  };
  let found = { weight: 0, value: 'normal' };
  for (const [, selector = '', value = ''] of css.matchAll(/([^{}]+)>\.oak-mv>path\{[^}]*animation-direction:([a-z-]+)/g)) {
    const conditions = selector.match(/:not\(\[[^\]]*\]\)|\[[^\]]*\]/g) ?? [];
    if (conditions.every(has) && conditions.length >= found.weight) found = { weight: conditions.length, value };
  }
  return found.value;
}

describe('which way it travels', () => {
  const openOf = (svg: string): string => /<g class="oak-edge"[^>]*>/.exec(svg)?.[0] ?? '';
  const inherited = async (fields: Fields): Promise<string> =>
    (await renderDiagram(parseDiagram({ type: 'class', classes: [{ id: 'C' }, { id: 'P' }], relations: [{ from: 'C', to: 'P', kind: 'inheritance', ...fields }] }))).svg;

  it.each([
    ['forward', 'normal', 'reverse'],
    ['back', 'reverse', 'normal'],
    ['both', 'alternate', 'alternate-reverse'],
  ])('%s goes %s, and %s over a line drawn from its target', async (travel, straight, backwards) => {
    for (const motion of ['dashes', 'dot']) {
      const flow = await drawn([{ ...AB, motion, travel }]);
      expect(directionOf(applyMotion(flow, {}), openOf(flow)), motion).toBe(straight);
      const relation = await inherited({ motion, travel });
      expect(openOf(relation)).toContain('data-motion-way="back"');
      expect(directionOf(applyMotion(relation, {}), openOf(relation)), motion).toBe(backwards);
    }
  });

  it('is ignored by glow', async () => {
    const svg = await drawn([{ ...AB, motion: 'glow', travel: 'both' }]);
    expect(directionOf(applyMotion(svg, {}), openOf(svg))).toBe('normal');
    expect(timelineDurationMs(svg, {})).toBe(timelineDurationMs(await drawn([{ ...AB, motion: 'glow' }]), {}));
    const attrs = new Map([['data-motion', 'glow'], ['data-travel', 'back']]);
    expect(ownMotionOf((name) => attrs.get(name))).toEqual({ motion: 'glow', speed: 'normal' });
  });

  it('holds a whole number of complete trips in every loop', async () => {
    const svg = await drawn([{ ...AB, motion: 'dot', travel: 'both', speed: 'slow' }, { ...BC, motion: 'dashes', travel: 'both' }]);
    for (const opts of [{}, ...MOTION_PRESETS.map((preset) => ({ preset })), { preset: 'pulse', spec: { durationMs: 1000 } }] as const) {
      const total = timelineDurationMs(svg, opts);
      const found = periods(applyMotion(svg, opts));
      expect(found).toHaveLength(2);
      for (const oneWay of found) {
        const trips = total / (2 * oneWay);
        expect(Math.abs(trips - Math.round(trips)), `${oneWay} in ${total}`).toBeLessThan(0.001);
        expect(Math.round(trips)).toBeGreaterThan(0);
      }
    }
  });

  it('starts at its origin once the arrow is drawn in build', async () => {
    const out = applyMotion(await drawn([{ ...AB, motion: 'dot', travel: 'both' }, BC]), { preset: 'build' });
    const trip = fitPeriod(periodMs({ motion: 'dot', speed: 'normal', travel: 'both' }), 5100);
    const delay = Number(/g\.oak-edge\[data-index="0"\]>\.oak-mv>path\{animation-delay:(-[\d.]+)ms\}/.exec(out)?.[1]);
    expect((1700 + 480 - delay) % trip).toBeCloseTo(0, 2);
  });

  it('keeps the dot on the line when it turns back', async () => {
    const out = applyMotion(await drawn([{ ...AB, motion: 'dot', travel: 'both' }]), {});
    expect(Number(/@keyframes oak-mv-dot-both\{to\{stroke-dashoffset:-([\d.]+)/.exec(out)?.[1])).toBeLessThanOrEqual(100);
  });

  it('adds no rule to a drawing where nothing asks for it', async () => {
    for (const travel of [undefined, 'forward']) expect(applyMotion(await drawn([{ ...AB, motion: 'dot', ...(travel ? { travel } : {}) }]), {})).not.toMatch(/alternate|dot-both|\[data-travel/);
  });
});

describe('the layer over a line with its own width and opacity', () => {
  const layerOf = async (edge: Fields, shapes: Fields[] = []): Promise<string> => layers(applyMotion(await drawn(shapes.length > 0 ? [] : [{ ...AB, ...edge }], shapes), {}))[0] ?? '';

  it('is 8 px, or 6 more than a wide line', async () => {
    for (const motion of ['dot', 'glow']) {
      expect(await layerOf({ motion, weight: 5.6 })).toContain('stroke-width:11.6px!important');
      expect(await layerOf({ motion, weight: 1 })).toContain('stroke-width:8px!important');
      expect(await layerOf({ motion, weight: 'thick' })).not.toContain('stroke-width');
      expect(await layerOf({}, [{ id: 's', kind: 'arrow', x: 0, y: 200, x2: 90, y2: 200, motion, weight: 24 }])).toContain('stroke-width:30px!important');
      expect(await layerOf({}, [{ id: 's', kind: 'arrow', x: 0, y: 200, x2: 90, y2: 200, motion, weight: 'thick' }])).not.toContain('stroke-width');
    }
    expect(await layerOf({ motion: 'dashes', weight: 5.6 })).not.toContain('!important');
  });

  it('fades with its line, apart from the opacity that the presets and the glow animate', async () => {
    const layer = await layerOf({ motion: 'dot', opacity: 0.3 });
    expect(layer).toContain(' stroke-opacity="0.3"');
    expect(layer).not.toMatch(/ opacity=/);
  });
});
