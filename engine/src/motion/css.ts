import { unionBox } from '../render/chart-common.js';
import { captioned, captionSelector } from './captions.js';
import type { MotionScene } from './graph.js';
import { addTo } from './lists.js';
import { cssString } from './markup.js';
import { fitPeriod, ms, periodMs } from './own.js';
import { MOTION_TIMING } from './timeline.js';
import type { MotionBox, MotionEdge, MotionGraph, Timeline, TimelineStep } from './types.js';

const { ease, revealMs, drawMs, glideMs, marchMs, dim, dimLine } = MOTION_TIMING;
const CAMERA_PAD = 40;
const CAMERA_MAX_ZOOM = 2;
const HOVER_DIM = 0.3;
/** How many groups of dashes `pulse` has, each one later than the one before. */
const PULSE_GROUPS = 4;

const HIDDEN = 'opacity:0';
const SHOWN = 'opacity:1';
const DIMMED = `opacity:${dim}`;
const DIMMED_LINE = `opacity:${dimLine}`;

export const nodeSelector = (key: string): string => `g.oak-node:is([data-id="${cssString(key)}"],[data-path="${cssString(key)}"])`;
const edgeSelector = (i: number): string => `g.oak-edge[data-index="${i}"]`;
const labelSelector = (i: number): string => `g.oak-elabel[data-index="${i}"]`;
/** The packets that always pass through a connection. */
const cargoSelector = (i: number): string => `g.oak-cargo[data-index="${i}"]`;

const rounded = (value: number, digits: number): number => Number(value.toFixed(digits));

/** From `atMs` an element goes from the look that it has to `look`, a list of declarations. */
interface Change {
  atMs: number;
  /** How long it takes, or less when the next change starts before. */
  lastsMs: number;
  look: string;
}

/**
 * The body of the `@keyframes` of an element that has the look `first` and then these changes, in order. It has no name, so elements that do the same share it.
 * What comes after the round is at its end, and of two looks in the same place the later one stays.
 */
function movement(totalMs: number, first: string, changes: readonly Change[], curve: 'eased' | 'linear' = 'eased'): string {
  const start = curve === 'eased' ? `;animation-timing-function:${ease}` : '';
  let frames = '';
  let place = 0;
  let written = first;
  const put = (atMs: number, look: string): void => {
    const next = rounded(Math.min(100, (atMs / totalMs) * 100), 3);
    if (next > place) {
      frames += `${place}%{${written}}`;
      place = next;
    }
    written = look;
  };
  let now = first;
  changes.forEach(({ atMs, lastsMs, look }, i) => {
    put(atMs, now + start);
    put(Math.min(atMs + lastsMs, changes[i + 1]?.atMs ?? totalMs), look);
    now = look;
  });
  put(totalMs, now);
  return `{${frames}${place}%{${written}}}`;
}

const keyframes = (name: string, body: string): string => `@keyframes ${name}${body}`;
/** The value of `animation` for something that lasts the whole round. */
const played = (name: string, { totalMs, loop }: Timeline): string => `${name} ${totalMs}ms linear ${loop ? 'infinite' : 1} both`;
const plays = (selector: string, name: string, t: Timeline, fixed = ''): string => `${selector}{${fixed}animation:${played(name, t)}}`;

const nodeName = (position: number): string => `oakm-n${position}`;
const edgeName = (index: number): string => `oakm-e${index}`;
const lineName = (index: number): string => `oakm-d${index}`;
const layerName = (index: number): string => `oakm-v${index}`;

/** What `build` plays in the line of a connection and in what runs over it, for whoever adds more animations to them. */
export function builtLine(t: Timeline, index: number): { line?: string; layer?: string } {
  if (t.preset !== 'build' || !t.steps.some(({ edges }) => edges.includes(index))) return {};
  return { line: played(lineName(index), t), layer: played(layerName(index), t) };
}

/** The first and the last of each group of steps that follow each other. */
export function stepRuns(places: number[]): [number, number][] {
  const present = new Set(places);
  const groups: [number, number][] = [];
  for (const first of present) {
    if (present.has(first - 1)) continue;
    let last = first;
    while (present.has(last + 1)) last += 1;
    groups.push([first, last]);
  }
  return groups.sort(([a], [b]) => a - b);
}

/** The movement and the packets of a connection come in with `body`, when its line is drawn, at `at`. */
function layersCss(index: number, at: number, body: string, t: Timeline, own: MotionEdge['own'], isCarried: boolean): string {
  if (!own && !isCarried) return '';
  const name = layerName(index);
  const shared = keyframes(name, body) + (isCarried ? plays(cargoSelector(index), name, t) : '');
  if (!own) return shared;
  const layer = `${edgeSelector(index)}>.oak-mv`;
  const period = fitPeriod(periodMs(own), t.totalMs);
  return `${shared}${plays(layer, name, t)}${layer}>path{animation-delay:${ms((at % period) - period)}}`;
}

/** Each element comes in with the first step that has it. */
function buildCss(t: Timeline, graph: MotionGraph, carried: ReadonlySet<number>): string {
  const { steps, totalMs } = t;
  const grown = new Map<string, string>();
  const owns = new Map(graph.edges.map(({ index, own }) => [index, own]));
  const drawn = new Set<number>();
  let edgeRules = '';
  for (const { nodes, edges, startMs } of steps) {
    const grow = movement(totalMs, `${HIDDEN};transform:scale(.92)`, [{ atMs: startMs, lastsMs: revealMs, look: `${SHOWN};transform:none` }]);
    for (const key of nodes) if (!grown.has(key)) grown.set(key, grow);
    const appear = movement(totalMs, HIDDEN, [{ atMs: startMs, lastsMs: revealMs, look: SHOWN }]);
    const draw = movement(totalMs, 'stroke-dashoffset:1', [{ atMs: startMs, lastsMs: drawMs, look: 'stroke-dashoffset:0' }]);
    const drawnMs = startMs + drawMs;
    const follow = movement(totalMs, HIDDEN, [{ atMs: drawnMs, lastsMs: revealMs, look: SHOWN }], 'linear');
    for (const index of edges) {
      if (drawn.has(index)) continue;
      drawn.add(index);
      const edge = edgeSelector(index);
      edgeRules += keyframes(edgeName(index), appear) + keyframes(lineName(index), draw);
      edgeRules += plays(`${edge},${labelSelector(index)}`, edgeName(index), t) + plays(`${edge}>path[pathLength]`, lineName(index), t, 'stroke-dasharray:1;');
      edgeRules += layersCss(index, drawnMs, follow, t, owns.get(index), carried.has(index));
    }
  }
  const nodeRules = graph.nodes.map(({ key }, i) => {
    const grow = grown.get(key);
    return grow === undefined ? '' : keyframes(nodeName(i), grow) + plays(nodeSelector(key), nodeName(i), t, 'transform-box:fill-box;transform-origin:center;');
  });
  return nodeRules.join('') + edgeRules;
}

const originOf = (graph: MotionGraph): { x: number; y: number } =>
  'x' in graph && 'y' in graph && typeof graph.x === 'number' && typeof graph.y === 'number' ? { x: graph.x, y: graph.y } : { x: 0, y: 0 };

const isEmpty = ({ width, height }: MotionBox): boolean => width <= 0 || height <= 0;

/** The CSS transform that puts `box`, with some free space around it, in the middle of the view. */
export function cameraTransform(box: MotionBox | undefined, view: MotionBox): string {
  if (!box || isEmpty(view)) return 'translate(0px,0px) scale(1)';
  const scale = Math.min(CAMERA_MAX_ZOOM, view.width / (box.width + CAMERA_PAD * 2), view.height / (box.height + CAMERA_PAD * 2));
  const x = view.x + view.width / 2 - scale * (box.x + box.width / 2);
  const y = view.y + view.height / 2 - scale * (box.y + box.height / 2);
  return `translate(${rounded(x, 1)}px,${rounded(y, 1)}px) scale(${rounded(scale, 4)})`;
}

/** The camera goes from step to step. What a step frames is its nodes and both ends of its connections. */
function cameraCss(t: Timeline, graph: MotionGraph): string {
  const view = { ...originOf(graph), width: graph.width, height: graph.height };
  if (isEmpty(view)) return '';
  const boxes = new Map(graph.nodes.flatMap(({ key, box }) => (box.width > 0 || box.height > 0 ? [[key, box] as const] : [])));
  const ends = new Map(graph.edges.map(({ index, from, to }) => [index, [from, to]]));
  const lookAt = ({ nodes, edges }: TimelineStep): string => {
    const keys = [...nodes, ...edges.flatMap((index) => ends.get(index) ?? [])];
    return `transform:${cameraTransform(unionBox(keys.flatMap((key) => (key === undefined ? [] : (boxes.get(key) ?? [])))), view)}`;
  };
  const [first, ...rest] = t.steps;
  if (!first) return '';
  const glides = rest.map((step): Change => ({ atMs: step.startMs, lastsMs: glideMs, look: lookAt(step) }));
  return keyframes('oakm-cam', movement(t.totalMs, lookAt(first), glides)) + plays('g.oak-cam', 'oakm-cam', t, 'transform-box:view-box;transform-origin:0 0;');
}

/** An element is lit in the steps `places` and has the look `dimmed` in the others. */
function spotlight({ steps, totalMs }: Timeline, places: number[], dimmed: string): string {
  const changes: Change[] = [];
  for (const [first, last] of stepRuns(places)) {
    const start = steps[first];
    const after = steps[last + 1];
    if (start && first > 0) changes.push({ atMs: start.startMs, lastsMs: revealMs, look: SHOWN });
    if (after) changes.push({ atMs: after.startMs, lastsMs: revealMs, look: dimmed });
  }
  return movement(totalMs, places.includes(0) ? SHOWN : dimmed, changes);
}

function walkthroughCss(t: Timeline, graph: MotionGraph, carried: ReadonlySet<number>): string {
  const nodePlaces = new Map<string, number[]>();
  const edgePlaces = new Map<number, number[]>();
  t.steps.forEach(({ nodes, edges }, place) => {
    for (const key of nodes) addTo(nodePlaces, key, place);
    for (const index of edges) addTo(edgePlaces, index, place);
  });
  const lights = new Map<string, string>();
  const lit = (selector: string, name: string, places: number[] | undefined, dimmed: string): string => {
    if (!places) return `${selector}{${dimmed}}`;
    const id = `${dimmed}|${places.join()}`;
    const light = lights.get(id) ?? spotlight(t, places, dimmed);
    lights.set(id, light);
    return keyframes(name, light) + plays(selector, name, t);
  };
  const nodeRules = graph.nodes.map(({ key }, i) => lit(nodeSelector(key), nodeName(i), nodePlaces.get(key), DIMMED));
  const edgeRules = graph.edges.map(({ index }) =>
    lit(`${edgeSelector(index)},${labelSelector(index)}${carried.has(index) ? `,${cargoSelector(index)}` : ''}`, edgeName(index), edgePlaces.get(index), DIMMED_LINE),
  );
  return nodeRules.join('') + edgeRules.join('') + cameraCss(t, graph);
}

/** Each step's text while the step lasts: the first one is there from the start and the last one stays. */
const captionCss = (t: Timeline): string =>
  captioned(t)
    .map(({ index, step: { startMs, holdMs } }) => {
      const end = startMs + holdMs;
      const lastsMs = Math.min(revealMs, holdMs) / 2;
      const changes: Change[] = [];
      if (startMs > 0) changes.push({ atMs: startMs, lastsMs, look: SHOWN });
      if (end < t.totalMs) changes.push({ atMs: end - lastsMs, lastsMs, look: HIDDEN });
      const name = `oakm-c${index}`;
      return keyframes(name, movement(t.totalMs, startMs > 0 ? HIDDEN : SHOWN, changes, 'linear')) + plays(captionSelector(index), name, t);
    })
    .join('');

/** The dashes of the theme already move: here the connections only take turns, so they do not beat all at the same time. */
function pulseCss({ steps }: Timeline): string {
  const groups = Array.from({ length: PULSE_GROUPS }, (): string[] => []);
  let position = 0;
  for (const { edges } of steps) for (const index of edges) groups[position++ % PULSE_GROUPS]?.push(edgeSelector(index));
  return groups.map((edges, i) => (i === 0 || edges.length === 0 ? '' : `:is(${edges.join()})>.oak-march{animation-delay:${ms((-i * marchMs) / PULSE_GROUPS)}}`)).join('');
}

function presetCss(t: Timeline, graph: MotionGraph, carried: ReadonlySet<number>): string {
  switch (t.preset) {
    case 'build':
      return buildCss(t, graph, carried);
    case 'walkthrough':
      return walkthroughCss(t, graph, carried);
    case 'pulse':
      return pulseCss(t);
    case 'scene':
      return '';
  }
}

const NONE: ReadonlySet<number> = new Set();

/** Keyframes and rules for the timeline; reduced motion keeps the finished, still drawing. `carried`: the connections with a packet that always passes. */
export function timelineCss(timeline: Timeline, graph: MotionGraph | MotionScene, carried = NONE): string {
  if (timeline.steps.length === 0 || timeline.totalMs <= 0) return '';
  const still = timeline.preset === 'pulse' ? '@media (prefers-reduced-motion: reduce){.oak-pulse .oak-edge>.oak-march{display:none}}' : '';
  return `@media (prefers-reduced-motion: no-preference){${presetCss(timeline, graph, carried)}${captionCss(timeline)}}${still}`;
}

/** Pure-CSS hover focus: the hovered node, its edges and their labels stay; the rest dims and its edges march. */
export function hoverFocusCss(graph: MotionGraph): string {
  const incident = new Map<string, number[]>();
  const near = new Map<string, Set<string>>();
  for (const e of graph.edges) {
    if (!e.from || !e.to) continue;
    for (const end of new Set([e.from, e.to])) {
      addTo(incident, end, e.index);
      near.set(end, (near.get(end) ?? new Set<string>()).add(e.from).add(e.to));
    }
  }
  const both = new Set(graph.edges.filter((e) => e.both).map((e) => e.index));
  const dims: string[] = [];
  const marches: string[] = [];
  for (const n of graph.nodes) {
    const hovered = `svg:has(${nodeSelector(n.key)}:hover)`;
    const own = incident.get(n.key) ?? [];
    const keys = [...(near.get(n.key) ?? [n.key])];
    if (!keys.includes(n.key)) keys.push(n.key);
    const keep = [...keys.flatMap((k) => [`[data-id="${cssString(k)}"]`, `[data-path="${cssString(k)}"]`]), ...own.map((i) => `[data-index="${i}"]`)];
    dims.push(`${hovered} :is(g.oak-node:not(.oak-node .oak-node),g.oak-edge,g.oak-elabel):not(${keep.join(',')}){filter:opacity(${HOVER_DIM})}`);
    const oneWay = own.filter((i) => !both.has(i));
    const twoWay = own.filter((i) => both.has(i));
    if (oneWay.length > 0) marches.push(`${hovered} :is(${oneWay.map(edgeSelector).join(',')})>.oak-march{display:inline;animation:oak-march .45s linear infinite}`);
    if (twoWay.length > 0) marches.push(`${hovered} :is(${twoWay.map(edgeSelector).join(',')})>.oak-march{display:inline;animation:oak-march-both 1.2s linear infinite alternate}`);
  }
  const moving = marches.length > 0 ? `@media (prefers-reduced-motion: no-preference){${marches.join('')}}` : '';
  return dims.join('') + moving;
}
