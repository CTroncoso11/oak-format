import { esc } from '../svg.js';
import { backLoopMs, backMotionCss, backMovesOf } from './back.js';
import { withCaptions } from './captions.js';
import { builtLine, hoverFocusCss, timelineCss } from './css.js';
import { motionGraph } from './graph.js';
import { attrsOf, classList } from './markup.js';
import { freeLoopMs, movingLayer, flowPaceCss, ownMotionCss, ownMotionOf, pulsePaceCss } from './own.js';
import { scopedCss, scopedNames } from './scope.js';
import { buildTimeline } from './timeline.js';
import { applyScene } from '../scene/apply.js';
import { buildScene, presetIn, type Scene, type SceneSource } from '../scene/index.js';
import type { AnimateSpec, MotionPreset, Timeline } from './types.js';

export interface MotionOptions {
  preset?: MotionPreset;
  spec?: AnimateSpec;
  /** Pure-CSS hover focus; on by default when a preset plays. */
  hover?: boolean;
  /** What `sceneSourceOf` gives for the diagram: its own animations, packets and actions. */
  scene?: SceneSource;
  /** The class of this drawing in a page that has others, so that what each one plays stays in it. */
  scope?: string;
}

const EDGE_GROUP = /<g\b[^>]*\sclass="(?:[^"]*\s)?oak-edge(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/g>/g;
const LEADING = /^\s*(?:<metadata\b[\s\S]*?<\/metadata>|<style\b[\s\S]*?<\/style>|<rect\b[^>]*\sclass="oak-bg"[^>]*\/>)/;
/** The background of a `style page`, whose pattern is a group inside it. It stays still, and it is under the texts of the steps too. */
const PAGE_BACK = /^\s*<g class="oak-page-back"[^>]*>(?:<g\b[^>]*>(?:(?!<\/?g\b)[^])*<\/g>|(?!<\/?g\b)[^])*<\/g>/;
const DEFS_TAG = /<(\/?)defs\b[^>]*?(\/?)>/g;

/** The `<defs>` that `svg` starts with, up to its own end: the icon of a brand brings another one inside. */
function leadingDefs(svg: string): string | undefined {
  if (!/^\s*<defs\b/.test(svg)) return undefined;
  let depth = 0;
  for (const { 0: tag, 1: close, 2: alone, index } of svg.matchAll(DEFS_TAG)) {
    if (close) depth--;
    else if (!alone) depth++;
    if (depth === 0) return svg.slice(0, index + tag.length);
  }
  return undefined;
}

const leadingOf = (svg: string): string | undefined => leadingDefs(svg) ?? (LEADING.exec(svg) ?? PAGE_BACK.exec(svg))?.[0];
const DASHED_KIND = new Set(['e-ret', 'e-prop', 'cls-dash', 'er-nonid']);

export const presetOf = (opts: MotionOptions): MotionPreset | undefined => opts.preset ?? presetIn(opts.spec);

const sceneOf = (svg: string, { scene, preset, spec }: MotionOptions): Scene | undefined => scene && buildScene(svg, scene, presetOf({ ...(preset ? { preset } : {}), ...(spec ? { spec } : {}) }));

/** Its own `line` wins over the usual look of its kind. */
const isDashed = (cls: string[]): boolean => cls.includes('el-dashed') || cls.includes('el-dotted') || (!cls.includes('el-solid') && cls.some((name) => DASHED_KIND.has(name)));

const OPEN_GROUP = /^<g\b[^>]*>/;
const HAS_FORMAT = /<svg\b[^>]*\sdata-format="/;
const FREE_ARROW = /(<g\b[^>]*\sclass="oak-shape sh-arrow[^"]*"[^>]*>)((?:(?!<path class="sh-body")[\s\S])*)(<path class="sh-body"[^>]*>)(?!<g class="oak-mv">)/g;

/** What moves over the edge as its last child: its own movement if it has one, else (with `march`) the dashes of the preset. */
function overlayOf(open: ReadonlyMap<string, string>, visible: string, d: string, march: boolean): string {
  const own = ownMotionOf((name) => open.get(name));
  if (own) return movingLayer(visible, own.motion);
  return march && !open.has('data-motion') ? `<path class="oak-march" d="${esc(d)}"/>` : '';
}

/** What a scene does in the connections, by their numbers. */
interface SceneLines {
  /** They have their own movement: neither the dashes of the preset nor those of the loop run over them. */
  busy: ReadonlySet<number>;
  /** Their dashes change, so they are not drawn little by little with one dash as long as the line. */
  dashed: ReadonlySet<number>;
  carried: ReadonlySet<number>;
}

function linesOf(scene: Scene | undefined): SceneLines {
  const refs = new Map(scene?.pieces.map(({ index, ref }) => [index, ref]));
  const lines = (pieces: readonly number[]): number[] =>
    pieces.flatMap((index) => {
      const ref = refs.get(index);
      return ref?.in === 'edge' ? [ref.index] : [];
    });
  const carried = lines(scene?.cargo.map(({ piece }) => piece) ?? []);
  return {
    busy: new Set([...carried, ...lines(scene?.pieces.flatMap(({ index, motion }) => (motion === undefined ? [] : [index])) ?? [])]),
    dashed: new Set(lines(scene?.tracks.flatMap(({ piece, property }) => (property === 'dash' || property === 'line' ? [piece] : [])) ?? [])),
    carried: new Set(carried),
  };
}

const indexOf = (group: string): number => Number(attrsOf(OPEN_GROUP.exec(group)?.[0] ?? '').get('data-index'));

const withOwnMark = (group: string): string => group.replace(OPEN_GROUP, (open) => (/\sdata-motion="/.test(open) ? open : open.replace(/>$/, ' data-motion="own">')));

/** Adds the moving overlay of an edge; with `draw`, a solid visible path also gets pathLength="1". */
function withOverlay(group: string, march: boolean, draw: boolean): string {
  if (/<path\b[^>]*\sclass="oak-march"/.test(group) || group.includes('<g class="oak-mv">')) return group;
  const visible = [...group.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]).find((p) => !classList(attrsOf(p)).includes('oak-hit'));
  const d = visible ? attrsOf(visible).get('d') : undefined;
  if (!visible || !d) return group;
  const attrs = attrsOf(visible);
  const drawn = draw && !isDashed(classList(attrs)) && !attrs.has('pathLength') ? group.replace(visible, visible.replace('<path', '<path pathLength="1"')) : group;
  const close = drawn.lastIndexOf('</g>');
  return `${drawn.slice(0, close)}${overlayOf(attrsOf(OPEN_GROUP.exec(group)?.[0] ?? ''), visible, d, march)}${drawn.slice(close)}`;
}

function withArrowLayer(whole: string, open: string, between: string, line: string): string {
  const attrs = attrsOf(open);
  const own = ownMotionOf((name) => attrs.get(name));
  return own ? `${open}${between}${line}${movingLayer(line, own.motion)}` : whole;
}

function rootBounds(svg: string): { open: number; body: number; close: number } | undefined {
  const m = /<svg\b[^>]*>/.exec(svg);
  const close = svg.lastIndexOf('</svg>');
  if (!m || close < 0) return undefined;
  return { open: m.index, body: m.index + m[0].length, close };
}

/** Wraps the drawing (not style, defs, metadata or the backdrop) in `g.oak-cam` for the walkthrough camera. */
function wrapCamera(svg: string): string {
  const at = rootBounds(svg);
  if (!at || svg.includes('class="oak-cam"')) return svg;
  let head = '';
  let rest = svg.slice(at.body, at.close);
  for (let first = leadingOf(rest); first; first = leadingOf(rest)) {
    head += first;
    rest = rest.slice(first.length);
  }
  return `${svg.slice(0, at.body)}${head}<g class="oak-cam">${rest}</g>${svg.slice(at.close)}`;
}

function addRootClass(svg: string, cls: string): string {
  return svg.replace(/<svg\b[^>]*>/, (open) => {
    const current = /\sclass="([^"]*)"/.exec(open);
    if (!current) return open.replace(/^<svg/, `<svg class="${cls}"`);
    const list = (current[1] ?? '').split(/\s+/).filter(Boolean);
    return list.includes(cls) ? open : open.replace(current[0], ` class="${[...list, cls].join(' ')}"`);
  });
}

/** The timeline the options play on this SVG, or none without a preset. */
export function motionTimeline(svg: string, opts: MotionOptions): Timeline | undefined {
  const preset = presetOf(opts);
  return preset ? (sceneOf(svg, opts) ?? buildTimeline(motionGraph(svg), opts.spec, preset)) : undefined;
}

/** How long one loop of the motion lasts, for the GIF/video frame loop; 0 for the dash loop, when neither a preset nor an arrow nor a scene asks for more. */
export function timelineDurationMs(svg: string, opts: MotionOptions): number {
  const timeline = sceneOf(svg, opts) ?? motionTimeline(svg, opts);
  if (timeline) return timeline.totalMs;
  const { moving } = motionGraph(svg);
  const back = backMovesOf(svg);
  const linesMs = moving ? freeLoopMs(moving) : 0;
  return back.length > 0 ? backLoopMs(back, linesMs) : linesMs;
}

const scopedLine = (written: ReturnType<typeof builtLine>, scope: string | undefined): ReturnType<typeof builtLine> =>
  scope === undefined ? written : { ...(written.line ? { line: scopedNames(written.line, scope) } : {}), ...(written.layer ? { layer: scopedNames(written.layer, scope) } : {}) };

/** The animated SVG: moving overlays, what the scene moves, camera wrapper, pulse class and one `<style>`. Unchanged when nothing is asked and nothing moves by itself. */
export const applyMotion = (svg: string, opts: MotionOptions): string => playedMotion(svg, opts).svg;

/** What `applyMotion` and `motionTimeline` give, for who needs both: a scene is built only once. */
export function playedMotion(svg: string, opts: MotionOptions): { svg: string; timeline: Timeline | undefined } {
  const preset = presetOf(opts);
  const hover = opts.hover ?? preset !== undefined;
  const march = preset !== undefined || hover;
  if (!march && !opts.scene && !/\sdata-(?:motion|speed|back-(?:pattern|aura))="/.test(svg)) return { svg, timeline: undefined };
  const { scope } = opts;
  const graph = motionGraph(svg);
  const scene = sceneOf(svg, opts);
  const timeline = preset ? (scene ?? buildTimeline(graph, opts.spec, preset)) : undefined;
  const back = backMovesOf(svg);
  const totalMs = timeline?.totalMs ?? scene?.totalMs ?? (back.length > 0 ? backLoopMs(back, graph.moving ? freeLoopMs(graph.moving) : 0) : undefined);
  const { busy, dashed, carried } = linesOf(scene);
  let out = svg.replace(EDGE_GROUP, (g) => {
    const index = scene ? indexOf(g) : -1;
    return withOverlay(busy.has(index) ? withOwnMark(g) : g, march, preset === 'build' && !dashed.has(index));
  });
  if (graph.moving) out = out.replace(FREE_ARROW, withArrowLayer);
  if (scene) out = applyScene(out, scene, { icons: opts.scene?.definitions.icons, palette: opts.scene?.definitions.palette, ...(scope === undefined ? {} : { prefix: `oaks-${scope}` }), ...(timeline ? { written: (index) => scopedLine(builtLine(timeline, index), scope) } : {}) });
  // The camera of the actions goes in place of the one that follows the steps.
  if (preset === 'walkthrough' && !scene?.camera) out = wrapCamera(out);
  if (timeline) out = withCaptions(out, timeline);
  if (preset === 'pulse') out = addRootClass(out, 'oak-pulse');
  const paces = graph.paces ?? [];
  const pace = preset === 'pulse' && timeline ? pulsePaceCss(paces, timeline.totalMs) : preset ? '' : flowPaceCss(paces, HAS_FORMAT.test(svg), opts.scene?.animate.durationMs === undefined ? undefined : scene?.totalMs);
  const css = backMotionCss(back, totalMs) + ownMotionCss(graph.moving ?? [], totalMs) + pace + (timeline ? timelineCss(timeline, graph, carried) : '') + (hover ? hoverFocusCss(graph) : '');
  const at = rootBounds(out);
  const whole = css && at ? `${out.slice(0, at.close)}<style>${scope === undefined ? css : scopedCss(css, scope)}</style>${out.slice(at.close)}` : out;
  return { svg: scope === undefined ? whole : addRootClass(whole, scope), timeline };
}
