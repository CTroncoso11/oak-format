import type { ArrowSpeed } from '../model/kinds.js';
import { viewBoxOf } from '../svg.js';
import { classList, tags } from './markup.js';
import { isSpeed, ownMotionOf, type OwnMotion } from './own.js';
import type { MotionBox, MotionEdge, MotionGraph, MotionNode } from './types.js';

/** A motion graph that also knows where the viewBox starts, for the walkthrough camera. */
export interface MotionScene extends MotionGraph {
  x: number;
  y: number;
}

const VOID_HTML = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

interface Frame {
  name: string;
  node: boolean;
  legend: boolean;
}

function boxOf(attrs: Map<string, string>): MotionBox {
  const n = (k: string): number => {
    const v = Number(attrs.get(k));
    return Number.isFinite(v) ? v : 0;
  };
  return { x: n('data-x'), y: n('data-y'), width: n('data-w'), height: n('data-h') };
}

function closeTo(stack: Frame[], name: string): void {
  const at = stack.map((f) => f.name).lastIndexOf(name);
  if (at >= 0) stack.length = at;
}

/** What `.oak-animated` moves in assets/theme.css, apart from the connections. */
const DASHED_LINES: readonly string[] = ['sq-line', 'g-dep'];

/** The speeds of these connections, each one once. */
export const pacesOf = (edges: readonly MotionEdge[]): ArrowSpeed[] => [...new Set(edges.flatMap(({ pace }) => pace ?? []))];

/** The nodes and edges of a open-arch-kit SVG: outermost `g.oak-node` groups and every `g.oak-edge`, legends left out. */
export function motionGraph(svg: string): MotionScene {
  const start = svg.indexOf('<svg');
  const view = start >= 0 ? viewBoxOf(svg.slice(start)) : undefined;
  const nodes: MotionNode[] = [];
  const edges: MotionEdge[] = [];
  const seenNodes = new Set<string>();
  const seenEdges = new Set<number>();
  const moving = new Map<string, OwnMotion>();
  let hasDashes = false;
  const stack: Frame[] = [];
  for (const tag of tags(svg)) {
    if (tag.close) {
      closeTo(stack, tag.name);
      continue;
    }
    const cls = classList(tag.attrs);
    const isG = tag.name === 'g';
    const node = isG && cls.includes('oak-node');
    const insideNode = stack.some((f) => f.node);
    const insideLegend = stack.some((f) => f.legend);
    if (isG && insideNode && cls.includes('oak-msg')) {
      const index = Number(tag.attrs.get('data-index'));
      const part = nodes.at(-1);
      if (part && Number.isInteger(index)) part.message = index;
    }
    if (node && !insideNode && !insideLegend) {
      const key = tag.attrs.get('data-id') ?? tag.attrs.get('data-path');
      if (key && !seenNodes.has(key)) {
        seenNodes.add(key);
        const path = tag.attrs.get('data-path');
        nodes.push({ key, ...(path !== undefined && path !== key ? { path } : {}), box: boxOf(tag.attrs) });
      }
    }
    hasDashes ||= !insideLegend && DASHED_LINES.some((name) => cls.includes(name));
    const own = isG ? ownMotionOf((name) => tag.attrs.get(name)) : undefined;
    if (own) moving.set(`${own.motion} ${own.speed} ${own.travel}`, own);
    if (isG && cls.includes('oak-edge') && !insideLegend) {
      const index = Number(tag.attrs.get('data-index'));
      if (Number.isInteger(index) && !seenEdges.has(index)) {
        seenEdges.add(index);
        const from = tag.attrs.get('data-from');
        const to = tag.attrs.get('data-to');
        const motion = tag.attrs.get('data-motion');
        const speed = tag.attrs.get('data-speed');
        edges.push({
          index,
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          both: tag.attrs.get('data-kind') === 'both',
          ...(own ? { own } : {}),
          ...(motion === 'none' ? { still: true } : {}),
          ...(motion === undefined && isSpeed(speed) ? { pace: speed } : {}),
        });
      }
    }
    if (!tag.selfClose && !VOID_HTML.has(tag.name.toLowerCase())) stack.push({ name: tag.name, node, legend: cls.includes('legend') });
  }
  const paces = pacesOf(edges);
  return {
    nodes,
    edges,
    x: view?.x ?? 0,
    y: view?.y ?? 0,
    width: view?.width ?? 0,
    height: view?.height ?? 0,
    ...(moving.size > 0 ? { moving: [...moving.values()] } : {}),
    ...(paces.length > 0 ? { paces } : {}),
    ...(hasDashes ? { dashes: true } : {}),
  };
}
