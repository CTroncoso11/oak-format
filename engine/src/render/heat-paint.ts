import { heatAt, type HeatResult } from '../model/data/heat.js';
import { columnAt } from '../model/data/rows.js';
import type { Dataset, Heat } from '../model/data/types.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { r, svgDoc, text } from '../svg.js';
import type { ArchNode, ArchZone, DiagramSpec, FlowNode } from '../types.js';
import type { TextStyle } from '../text.js';
import { decimalsOf, ellipsize, formatNumber, withUnit } from './chart-common.js';

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatPaint {
  fill: string;
  ink: string;
  level: HeatLevel;
}

export interface HeatLegendTexts {
  min?: string;
  max?: string;
}

const DARK_INK = '#1E1A16';
const LIGHT_INK = '#FFFFFF';
const PALEST: HeatPaint = { fill: '#FDF0E2', ink: DARK_INK, level: 0 };
const STEPS: readonly HeatPaint[] = [
  PALEST,
  { fill: '#FBD6B0', ink: DARK_INK, level: 1 },
  { fill: '#F6AE76', ink: DARK_INK, level: 2 },
  { fill: '#EA7F3F', ink: DARK_INK, level: 3 },
  { fill: '#C24A10', ink: LIGHT_INK, level: 4 },
];
const LEGEND_STYLE: TextStyle = { size: 9.5 };
const LEGEND_H = 30;

export function heatPaint(value: number, max: number): HeatPaint {
  const ratio = Number.isFinite(value) && Number.isFinite(max) && max > 0 && value > 0 ? value / max : 0;
  return { ...(STEPS[Math.min(STEPS.length - 1, Math.floor(ratio * STEPS.length))] ?? PALEST) };
}

/** At most two decimals, in the language of the drawing. */
export function shortNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return formatNumber(rounded, Math.min(2, decimalsOf(rounded)));
}

function endLabel(word: string | undefined, value: number, unit: string): string {
  const number = withUnit(shortNumber(value), unit);
  return word ? `${word} ${number}` : number;
}

export function heatLegend(max: number, unit: string, width: number, texts: HeatLegendTexts = {}): string {
  const w = Number.isFinite(width) && width > 0 ? width : 160;
  const gap = 1;
  const swatchW = Math.max(1, (w - gap * (STEPS.length - 1)) / STEPS.length);
  const swatches = STEPS.map(({ fill }, i) => `<rect x="${r(i * (swatchW + gap))}" y="2" width="${r(swatchW)}" height="10" rx="1.5" fill="${fill}"/>`).join('');
  const safeMax = Number.isFinite(max) ? max : 0;
  const low = endLabel(texts.min, 0, unit);
  const high = endLabel(texts.max, safeMax, unit);
  const room = Math.max(20, w / 2 - 4);
  const labelY = 25;
  const body =
    swatches +
    text(0, labelY, ellipsize(low, room, LEGEND_STYLE), 't-sm') +
    text(w, labelY, ellipsize(high, room, LEGEND_STYLE), 't-sm', 'end');
  return svgDoc(w, LEGEND_H, body);
}

export type Moment = string | number;

export interface HeatBox extends HeatPaint {
  id: string;
  value: number;
  text: string;
}

interface HeatSource {
  heat: Heat;
  dataset: Dataset;
}

function heatSource(spec: DiagramSpec): HeatSource | undefined {
  const { heat, datasets, format } = spec;
  if ((format ?? 0) < FORMAT_DATA || !heat || !datasets || (spec.type !== 'flow' && spec.type !== 'architecture')) return undefined;
  const dataset = Object.hasOwn(datasets, heat.data) ? datasets[heat.data] : undefined;
  return dataset && { heat, dataset };
}

/** One scale for every moment, so that two of them compare. */
function scaleOf({ heat, dataset }: HeatSource, moments: readonly Moment[]): number {
  if (heat.max !== undefined || moments.length === 0) return heatAt(dataset, heat).max;
  return Math.max(0, ...moments.map((moment) => heatAt(dataset, heat, moment).max));
}

/** What the heat of a diagram says at one moment, the last one without it. */
export function heatOf(spec: DiagramSpec, moment?: Moment): (HeatResult & { heat: Heat }) | undefined {
  const source = heatSource(spec);
  if (!source) return undefined;
  const result = heatAt(source.dataset, source.heat, moment);
  return { ...result, max: scaleOf(source, result.moments), heat: source.heat };
}

export const heatMoments = (spec: DiagramSpec): Moment[] => heatOf(spec)?.moments ?? [];

function boxOf(result: HeatResult & { heat: Heat }, id: string, title: string | undefined): HeatBox | undefined {
  const value = result.values.get(id) ?? (title === undefined ? undefined : result.values.get(title));
  if (value === undefined) return undefined;
  return { id, value, text: `${result.heat.metric}: ${shortNumber(value)}`, ...heatPaint(value, result.max) };
}

const painted = ({ fill, ink }: HeatPaint): { fill: string; textColor: string; fillTo: undefined } => ({ fill, textColor: ink, fillTo: undefined });

/** A fork, and a start or an end without text, have no place for the value: the colour alone would say it. */
const holdsText = (n: FlowNode): boolean => n.kind !== 'fork' && ((n.kind !== 'start' && n.kind !== 'end') || Boolean(n.label));

function heatFlowNode(n: FlowNode, box: HeatBox): FlowNode {
  if (n.kind === 'action') return { ...n, ...painted(box), sub: n.sub ? `${n.sub}\n${box.text}` : box.text };
  return { ...n, ...painted(box), label: n.label ? `${n.label}\n${box.text}` : box.text };
}

/** Gives the boxes with a value their fill, their ink and the value in text. Call it in the language of the diagram. */
export function withHeat(spec: DiagramSpec, moment?: Moment): DiagramSpec {
  const result = heatOf(spec, moment);
  if (!result) return spec;
  if (spec.type === 'flow') {
    return {
      ...spec,
      nodes: spec.nodes.map((n) => {
        const box = holdsText(n) ? boxOf(result, n.id, n.label) : undefined;
        return box ? heatFlowNode(n, box) : n;
      }),
    };
  }
  if (spec.type !== 'architecture') return spec;
  const node = (n: ArchNode): ArchNode => {
    const box = boxOf(result, n.id, n.title);
    return box ? { ...n, ...painted(box), lines: [...n.lines, box.text] } : n;
  };
  const zone = (z: ArchZone): ArchZone => ({ ...z, nodes: z.nodes.map(node), zones: z.zones.map(zone) });
  return { ...spec, nodes: spec.nodes.map(node), zones: spec.zones.map(zone) };
}

/** A diagram whose still drawing is this moment: the player draws it again. */
export function heatSpecAt(spec: DiagramSpec, moment: Moment): DiagramSpec {
  const source = heatSource(spec);
  const result = heatOf(spec, moment);
  if (!source || !result || result.moment === undefined) return spec;
  const { heat, dataset } = source;
  const at = columnAt(dataset, heat.time);
  const data = `${heat.data} @`;
  const rows = dataset.rows.filter((row) => String(row[at]) === String(result.moment));
  return { ...spec, heat: { ...heat, data, max: result.max }, datasets: { ...spec.datasets, [data]: { ...dataset, rows } } };
}
