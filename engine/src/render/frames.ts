import { wordsIn } from '../words.js';
import { frameWords } from '../i18n/frames.js';
import { boxKeys, boxOfRow, endsKey } from '../model/data/endpoint-names.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { r, text } from '../svg.js';
import type { ArchNode, ArchSpec, ArchZone, DiagramSpec, FlowSpec, RenderedDiagram } from '../types.js';
import { heatLegend, heatOf, withHeat } from './heat-paint.js';
import { withLatency } from './latency.js';
import { drawTraces } from './trace-bars.js';

export { heatMoments, heatOf, heatSpecAt, withHeat, type HeatBox, type Moment } from './heat-paint.js';
export { withLatency } from './latency.js';

/** What a format 3 file changes in its spec before it is drawn. */
export const beforeDraw = (spec: DiagramSpec): DiagramSpec => wordsIn(spec.lang, () => withHeat(withLatency(spec)));

interface Block {
  svg: string;
  width: number;
  height: number;
}

const LEGEND_W = 260;
const PAD = 12;
const CAPTION_H = 18;
const TRACE_MIN_W = 320;

interface Wiring {
  titles: (id: string) => string;
  latency: (from: string, to: string) => number | undefined;
}

function boxNames(spec: ArchSpec | FlowSpec): [string, string][] {
  if (spec.type === 'flow') return spec.nodes.map((n) => [n.id, n.label ?? n.id]);
  const named = (n: ArchNode): [string, string] => [n.id, n.title];
  const inZone = (z: ArchZone): [string, string][] => [[z.id, z.title], ...z.nodes.map(named), ...z.zones.flatMap(inZone)];
  return [...spec.nodes.map(named), ...spec.zones.flatMap(inZone)];
}

function wiringOf(spec: DiagramSpec): Wiring {
  const names = new Map<string, string>();
  const latencies = new Map<string, number>();
  const byBoxes = new Map<string, number>();
  const known = (id: string): boolean => names.has(id);
  const whole = (id: string): string => (known(id) || !id.includes('.') ? id : boxOfRow(id));
  if (spec.type === 'architecture' || spec.type === 'flow') {
    for (const [id, name] of boxNames(spec)) names.set(id, name);
    for (const edge of spec.edges) {
      const { from, to, latencyMs } = edge;
      if (latencyMs === undefined) continue;
      if (!latencies.has(endsKey(from, to))) latencies.set(endsKey(from, to), latencyMs);
      for (const boxes of boxKeys(from, to, (id) => whole(id) !== id)) if (!byBoxes.has(boxes)) byBoxes.set(boxes, latencyMs);
    }
  }
  return {
    titles: (id) => {
      if (known(id) || !known(whole(id))) return names.get(id) ?? id;
      return `${names.get(whole(id)) ?? ''} · ${id.slice(id.lastIndexOf('.') + 1)}`;
    },
    latency: (from, to) => latencies.get(endsKey(from, to)) ?? byBoxes.get(endsKey(from, to)) ?? latencies.get(endsKey(whole(from), whole(to))),
  };
}

function traceBlock(spec: DiagramSpec, width: number): Block | undefined {
  if (!spec.traces?.length || (spec.type !== 'architecture' && spec.type !== 'flow')) return undefined;
  const { titles, latency } = wiringOf(spec);
  const words = frameWords();
  const w = Math.max(TRACE_MIN_W, width);
  const { svg, height } = drawTraces(spec.traces, titles, latency, w, words);
  return { svg, width: w, height };
}

function legendBlock(spec: DiagramSpec, width: number): Block | undefined {
  const result = heatOf(spec);
  if (!result || result.values.size === 0) return undefined;
  const words = frameWords();
  const w = Math.min(LEGEND_W, Math.max(160, width - PAD * 2));
  const when = result.moment === undefined ? '' : ` · ${result.heat.time ?? ''} ${result.moment}`;
  const legend = heatLegend(result.max, '', w, { min: words.low, max: words.high });
  const svg = text(PAD, 12, `${result.heat.metric}${when}`, 't-sm') + legend.replace('<svg ', `<svg x="${PAD}" y="${CAPTION_H}" `);
  return { svg, width: w + PAD * 2, height: CAPTION_H + 30 + PAD };
}

const ROOT = /^<svg\b[^>]*>/;

/** Puts the blocks under the drawing, and grows its frame to hold them. */
function under(drawn: RenderedDiagram, blocks: readonly { name: string; block: Block }[]): RenderedDiagram {
  const open = ROOT.exec(drawn.svg)?.[0];
  const view = open && /\sviewBox="([^"]*)"/.exec(open)?.[1];
  if (!open || !view) return drawn;
  const [x = 0, y = 0, width = 0, height = 0] = view.split(' ').map(Number);
  const attr = (name: string, fallback: number): number => Number(new RegExp(`\\s${name}="([^"]*)"`).exec(open)?.[1] ?? fallback);
  const scale = width > 0 ? attr('width', width) / width : 1;
  const wide = Math.max(width, ...blocks.map(({ block }) => block.width));
  const left = x - (wide - width) / 2;
  let bottom = y + height;
  let added = '';
  for (const { name, block } of blocks) {
    added += `<g class="oak-frame" data-frame="${name}" transform="translate(${r(left)} ${r(bottom)})">${block.svg}</g>`;
    bottom += block.height;
  }
  const tall = bottom - y;
  const size = { width: r(wide * scale), height: r(tall * scale) };
  const root = open
    .replace(/\sviewBox="[^"]*"/, ` viewBox="${r(left)} ${r(y)} ${r(wide)} ${r(tall)}"`)
    .replace(/\swidth="[^"]*"/, ` width="${size.width}"`)
    .replace(/\sheight="[^"]*"/, ` height="${size.height}"`);
  const body = drawn.svg.slice(open.length, drawn.svg.lastIndexOf('</svg>'));
  return { ...drawn, svg: `${root}${body}${added}</svg>`, width: Number(size.width), height: Number(size.height) };
}

/** The traces and the legend of the heat under the drawing. `spec` is the one of before `beforeDraw`. */
export function withFrames(spec: DiagramSpec, drawn: RenderedDiagram): RenderedDiagram {
  if ((spec.format ?? 0) < FORMAT_DATA) return drawn;
  return wordsIn(spec.lang, () => {
    const width = Number(/\sviewBox="\S+ \S+ (\S+) /.exec(ROOT.exec(drawn.svg)?.[0] ?? '')?.[1] ?? drawn.width);
    const legend = legendBlock(spec, width);
    const trace = traceBlock(spec, width);
    const blocks = [...(legend ? [{ name: 'heat', block: legend }] : []), ...(trace ? [{ name: 'trace', block: trace }] : [])];
    return blocks.length === 0 ? drawn : under(drawn, blocks);
  });
}
