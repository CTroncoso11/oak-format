import { describe, expect, it } from 'vitest';
import { CATALOG, createsContainer, type CatalogEntry } from '../model/catalog.js';
import { measure } from '../text.js';
import { parseDiagram, renderDiagram } from './index.js';
import { recipeOf } from './shape-geometry.js';
import type { DiagramSpec } from '../types.js';

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const attr = (tag: string, name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const numAttr = (tag: string, name: string): number => Number(attr(tag, name) ?? 'NaN');

const isContainer = (entry: CatalogEntry): boolean =>
  createsContainer(entry.item) || (entry.kind === 'state' && entry.item.type === 'state' && entry.item.shape === 'composite');

function specFor(entry: CatalogEntry, size?: { w: number; h: number }): unknown {
  const fields = entry.create?.fields ?? {};
  const sized = size ? { w: size.w, h: size.h } : {};
  switch (entry.kind) {
    case 'architecture': {
      if (isContainer(entry)) {
        const kind = typeof fields.kind === 'string' ? fields.kind : entry.item.type === 'zone' ? entry.item.zoneKind : 'plain';
        const title = typeof fields.title === 'string' ? fields.title : entry.label;
        return { type: 'architecture', nodes: [], zones: [{ id: 'z', title, kind, nodes: [] }], edges: [] };
      }
      const base = entry.create ? fields : { title: entry.item.type === 'box' ? 'Nuevo nodo' : entry.label };
      return { type: 'architecture', nodes: [{ id: 'n', ...base, ...sized }], zones: [], edges: [] };
    }
    case 'flow': {
      const base = entry.create
        ? fields
        : entry.item.type === 'flow'
          ? { kind: entry.item.shape, label: entry.label }
          : { kind: 'action', label: entry.label };
      return { type: 'flow', nodes: [{ id: 'n', ...base, ...sized }], edges: [] };
    }
    case 'state': {
      if (isContainer(entry)) {
        return { type: 'state', states: [{ id: 'c', label: 'Compuesto', states: [{ id: 's', label: 'Uno' }] }], transitions: [] };
      }
      const shape = entry.item.type === 'state' ? entry.item.shape : 'state';
      return { type: 'state', states: [{ id: 'n', kind: shape, label: entry.label, ...sized }], transitions: [] };
    }
    case 'class': {
      const base = entry.create ? fields : { ...(entry.match.stereotype === 'interface' ? { stereotype: 'interface' } : {}), label: entry.label };
      return { type: 'class', classes: [{ id: 'n', ...base, ...sized }], relations: [] };
    }
    case 'er': {
      const base = entry.create ? fields : { label: entry.label, columns: [{ name: 'id', type: 'uuid', key: 'pk' }] };
      return { type: 'er', entities: [{ id: 'n', ...base, ...sized }], relations: [] };
    }
    case 'free': {
      const kind = typeof fields.kind === 'string' ? fields.kind : 'rect';
      const text = fields.text === undefined ? { text: entry.label } : {};
      const shape =
        kind === 'arrow'
          ? { ...fields, ...text, x: 0, y: 0, ...(size ? { x2: size.w, y2: size.h } : { x2: entry.size.w, y2: entry.size.h }) }
          : { ...fields, ...text, x: 0, y: 0, ...(size ? { width: size.w, height: size.h } : {}) };
      return { type: 'flow', nodes: [], edges: [], shapes: [{ id: 'n', ...shape }] };
    }
  }
}

interface NodeGroup {
  box: Bounds;
  inner: string;
}

function groupsOf(svg: string, cls: string): NodeGroup[] {
  const out: NodeGroup[] = [];
  for (const m of svg.matchAll(new RegExp(`<g class="${cls}(?: [^"]*)?"([^>]*)>([\\s\\S]*?)<\\/g>`, 'g'))) {
    const tag = m[1] ?? '';
    const inner = m[2] ?? '';
    out.push({
      box: { x: numAttr(tag, 'data-x'), y: numAttr(tag, 'data-y'), width: numAttr(tag, 'data-w'), height: numAttr(tag, 'data-h') },
      inner,
    });
  }
  return out;
}

const nodeGroups = (svg: string): NodeGroup[] => groupsOf(svg, 'oak-node');
const shapeGroups = (svg: string): NodeGroup[] => groupsOf(svg, 'oak-shape');
const groupsFor = (entry: CatalogEntry, svg: string): NodeGroup[] => (entry.kind === 'free' ? shapeGroups(svg) : nodeGroups(svg));

const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/g;
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

function arcSamples(x1: number, y1: number, rxIn: number, ryIn: number, phiDeg: number, large: number, sweep: number, x2: number, y2: number): [number, number][] {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [[x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    const a = Math.acos(clamp(dot / len, -1, 1));
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dtheta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dtheta > 0) dtheta -= 2 * Math.PI;
  else if (sweep && dtheta < 0) dtheta += 2 * Math.PI;
  const pts: [number, number][] = [];
  for (let i = 1; i <= 64; i++) {
    const t = theta1 + (dtheta * i) / 64;
    const xp = rx * Math.cos(t);
    const yp = ry * Math.sin(t);
    pts.push([cos * xp - sin * yp + cx, sin * xp + cos * yp + cy]);
  }
  return pts;
}

function pathBounds(d: string): Bounds {
  const tokens = [...d.matchAll(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g)].map((m) => m[0]);
  let i = 0;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let cmd = '';
  const points: [number, number][] = [];
  const add = (px: number, py: number): void => {
    points.push([px, py]);
  };
  const next = (): number => Number(tokens[i++] ?? 'NaN');
  while (i < tokens.length) {
    const token = tokens[i] ?? '';
    if (/^[A-Za-z]$/.test(token)) {
      cmd = token;
      i++;
      if (cmd === 'Z' || cmd === 'z') {
        x = startX;
        y = startY;
        add(x, y);
        continue;
      }
    }
    switch (cmd) {
      case 'M': {
        x = next();
        y = next();
        startX = x;
        startY = y;
        add(x, y);
        cmd = 'L';
        break;
      }
      case 'L': {
        x = next();
        y = next();
        add(x, y);
        break;
      }
      case 'H': {
        x = next();
        add(x, y);
        break;
      }
      case 'V': {
        y = next();
        add(x, y);
        break;
      }
      case 'Q': {
        const cx = next();
        const cy = next();
        const ex = next();
        const ey = next();
        const sx = x;
        const sy = y;
        for (let k = 1; k <= 16; k++) {
          const t = k / 16;
          const u = 1 - t;
          add(u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey);
        }
        x = ex;
        y = ey;
        break;
      }
      case 'C': {
        const c1x = next();
        const c1y = next();
        const c2x = next();
        const c2y = next();
        const ex = next();
        const ey = next();
        const sx = x;
        const sy = y;
        for (let k = 1; k <= 16; k++) {
          const t = k / 16;
          const u = 1 - t;
          add(
            u * u * u * sx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex,
            u * u * u * sy + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey,
          );
        }
        x = ex;
        y = ey;
        break;
      }
      case 'A': {
        const rx = next();
        const ry = next();
        const rot = next();
        const large = next();
        const sweep = next();
        const ex = next();
        const ey = next();
        for (const [px, py] of arcSamples(x, y, rx, ry, rot, large, sweep, ex, ey)) add(px, py);
        x = ex;
        y = ey;
        break;
      }
      default:
        i++;
        break;
    }
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}

function elementBounds(tag: string): Bounds | undefined {
  const local = /^<([a-z]+)/.exec(tag)?.[1];
  if (local === 'rect') return { x: numAttr(tag, 'x'), y: numAttr(tag, 'y'), width: numAttr(tag, 'width'), height: numAttr(tag, 'height') };
  if (local === 'ellipse') {
    const rx = numAttr(tag, 'rx');
    const ry = numAttr(tag, 'ry');
    return { x: numAttr(tag, 'cx') - rx, y: numAttr(tag, 'cy') - ry, width: 2 * rx, height: 2 * ry };
  }
  if (local === 'circle') {
    const rad = numAttr(tag, 'r');
    return { x: numAttr(tag, 'cx') - rad, y: numAttr(tag, 'cy') - rad, width: 2 * rad, height: 2 * rad };
  }
  if (local === 'path') {
    const d = attr(tag, 'd');
    return d ? pathBounds(d) : undefined;
  }
  return undefined;
}

const BODY = /<(?:rect|ellipse|circle|path)\b[^>]*\bdata-body(?=[\s/>])[^>]*>/g;

async function renderEntry(entry: CatalogEntry, size?: { w: number; h: number }): Promise<DiagramSpec> {
  return parseDiagram(specFor(entry, size));
}

describe('curated shape library renders', () => {
  for (const entry of CATALOG) {
    it(`${entry.id}: renders with one marked body`, async () => {
      const spec = await renderEntry(entry);
      const out = await renderDiagram(spec);
      if (isContainer(entry)) {
        expect(out.svg).toContain('class="oak-zone"');
        return;
      }
      const nodes = groupsFor(entry, out.svg);
      expect(nodes).toHaveLength(1);
      const node = nodes[0];
      if (!node) return;
      if (entry.kind === 'free' && (entry.geometry === 'text' || entry.geometry === 'line')) return;
      const markers = [...node.inner.matchAll(BODY)];
      expect(markers).toHaveLength(1);
      const marker = markers[0]?.[0] ?? '';
      if (/\bclass="[^"]*\boak-body\b/.test(marker)) return;
      const bounds = elementBounds(marker);
      expect(bounds, entry.id).toBeDefined();
      if (!bounds) return;
      if (recipeOf(entry.geometry).fit.mode === 'caption' || entry.kind === 'free') {
        expect(bounds.x, `${entry.id} x`).toBeGreaterThanOrEqual(node.box.x - 1);
        expect(bounds.y, `${entry.id} y`).toBeGreaterThanOrEqual(node.box.y - 1);
        expect(bounds.x + bounds.width, `${entry.id} right`).toBeLessThanOrEqual(node.box.x + node.box.width + 1);
        expect(bounds.y + bounds.height, `${entry.id} bottom`).toBeLessThanOrEqual(node.box.y + node.box.height + 1);
      } else {
        expect(Math.abs(bounds.x - node.box.x), `${entry.id} x`).toBeLessThanOrEqual(1);
        expect(Math.abs(bounds.y - node.box.y), `${entry.id} y`).toBeLessThanOrEqual(1);
        expect(Math.abs(bounds.width - node.box.width), `${entry.id} w`).toBeLessThanOrEqual(1);
        expect(Math.abs(bounds.height - node.box.height), `${entry.id} h`).toBeLessThanOrEqual(1);
      }
    });
  }

  it('draws the decision body as a path', async () => {
    const entry = CATALOG.find((e) => e.id === 'flow-decision');
    if (!entry) throw new Error('sin flow-decision');
    const out = await renderDiagram(await renderEntry(entry));
    const node = nodeGroups(out.svg)[0];
    if (!node) throw new Error('sin nodo');
    const marker = [...node.inner.matchAll(BODY)][0]?.[0] ?? '';
    expect(marker.startsWith('<path')).toBe(true);
  });

  it('grows the box when w and h request a bigger size', async () => {
    for (const entry of CATALOG) {
      if (isContainer(entry)) continue;
      const base = groupsFor(entry, (await renderDiagram(await renderEntry(entry))).svg)[0];
      if (!base) throw new Error(`sin nodo en ${entry.id}`);
      const w = Math.ceil(base.box.width) + 120;
      const h = Math.ceil(base.box.height) + 80;
      const grown = groupsFor(entry, (await renderDiagram(await renderEntry(entry, { w, h }))).svg)[0];
      if (!grown) throw new Error(`sin nodo crecido en ${entry.id}`);
      expect(grown.box.width, `${entry.id} w`).toBeGreaterThanOrEqual(w - 0.01);
      expect(grown.box.height, `${entry.id} h`).toBeGreaterThanOrEqual(h - 0.01);
      expect(grown.box.width, `${entry.id} grow w`).toBeGreaterThan(base.box.width);
      expect(grown.box.height, `${entry.id} grow h`).toBeGreaterThan(base.box.height);
    }
  });

  it('wraps a narrow width into more lines while keeping the text size floor', async () => {
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    const baseSpec = parseDiagram({ type: 'flow', nodes: [{ id: 'n', kind: 'terminator', label }], edges: [] });
    const base = nodeGroups((await renderDiagram(baseSpec)).svg)[0];
    if (!base) throw new Error('sin terminator');
    const narrowSpec = parseDiagram({ type: 'flow', nodes: [{ id: 'n', kind: 'terminator', label, w: 70 }], edges: [] });
    const narrow = nodeGroups((await renderDiagram(narrowSpec)).svg)[0];
    if (!narrow) throw new Error('sin terminator estrecho');
    const countText = (inner: string): number => inner.match(/<text\b/g)?.length ?? 0;
    expect(countText(narrow.inner)).toBeGreaterThan(countText(base.inner));
    expect(narrow.box.height).toBeGreaterThanOrEqual(base.box.height);
    expect(narrow.box.width).toBeGreaterThanOrEqual(measure('nueve', { size: 11.5 }));
    expect(narrow.box.height).toBeGreaterThanOrEqual(countText(narrow.inner) * 14);
  });

  it('wraps legacy action, decision and note with a narrow width override', async () => {
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    for (const kind of ['action', 'decision', 'note'] as const) {
      const base = nodeGroups((await renderDiagram(parseDiagram({ type: 'flow', nodes: [{ id: 'n', kind, label }], edges: [] }))).svg)[0];
      const narrow = nodeGroups(
        (await renderDiagram(parseDiagram({ type: 'flow', nodes: [{ id: 'n', kind, label, w: 90 }], edges: [] }))).svg,
      )[0];
      if (!base || !narrow) throw new Error(`sin ${kind}`);
      const lines = (inner: string): number => inner.match(/<text\b/g)?.length ?? 0;
      expect(lines(narrow.inner), kind).toBeGreaterThan(lines(base.inner));
      if (kind === 'decision') expect(narrow.box.width, kind).toBeLessThanOrEqual(base.box.width);
      else expect(narrow.box.height, kind).toBeGreaterThanOrEqual(base.box.height);
    }
  });

  it('keeps the catalog natural sizes without an override', async () => {
    const flow = await renderDiagram(
      parseDiagram({
        type: 'flow',
        direction: 'down',
        nodes: [
          { id: 's', kind: 'start' },
          { id: 'e', kind: 'end' },
          { id: 'f', kind: 'fork' },
          { id: 'a', label: '' },
          { id: 'd', kind: 'decision', label: '' },
        ],
        edges: [],
      }),
    );
    const byId = (svg: string): Map<string, Bounds> => {
      const out = new Map<string, Bounds>();
      for (const m of svg.matchAll(/<g class="oak-node[^"]*"([^>]*)>/g)) {
        const tag = m[1] ?? '';
        const id = attr(tag, 'data-id');
        if (id) out.set(id, { x: numAttr(tag, 'data-x'), y: numAttr(tag, 'data-y'), width: numAttr(tag, 'data-w'), height: numAttr(tag, 'data-h') });
      }
      return out;
    };
    const fb = byId(flow.svg);
    expect(fb.get('s')).toMatchObject({ width: 24, height: 24 });
    expect(fb.get('e')).toMatchObject({ width: 24, height: 24 });
    expect(fb.get('f')).toMatchObject({ width: 80, height: 8 });
    expect(fb.get('a')).toMatchObject({ width: 120, height: 60 });
    expect(fb.get('d')).toMatchObject({ width: 120, height: 80 });

    const state = await renderDiagram(
      parseDiagram({ type: 'state', states: [{ id: 's', kind: 'start' }, { id: 'e', kind: 'end' }], transitions: [] }),
    );
    const sb = byId(state.svg);
    expect(sb.get('s')).toMatchObject({ width: 18, height: 18 });
    expect(sb.get('e')).toMatchObject({ width: 24, height: 24 });
  });
});
