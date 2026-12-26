import type { Point } from '../geometry.js';

const COMMAND = /([MLHVACQZ])([^MLHVACQZ]*)/g;
const NUMBER = /-?[\d.]+/g;
const CURVE_STEPS = 12;
/** Runs of a full ellipse; a quarter takes a quarter of them. */
const TURN_STEPS = 48;

const steps = (n: number, at: (share: number) => Point): Point[] => Array.from({ length: n }, (_, i) => at((i + 1) / n));

/** Points of an SVG arc without axis rotation, from `from` (left out) to `to`. */
function arc(from: Point, to: Point, rx: number, ry: number, large: boolean, sweep: boolean): Point[] {
  if (rx === 0 || ry === 0) return [to];
  const dx = (from.x - to.x) / 2 / rx;
  const dy = (from.y - to.y) / 2 / ry;
  const half = dx * dx + dy * dy;
  if (half === 0) return [to];
  const grow = Math.max(1, Math.sqrt(half));
  const [a, b] = [rx * grow, ry * grow];
  const out = Math.sqrt(Math.max(0, (grow * grow) / half - 1)) * (large === sweep ? -1 : 1);
  const c = { x: (from.x + to.x) / 2 + a * out * (dy / grow), y: (from.y + to.y) / 2 - b * out * (dx / grow) };
  const start = Math.atan2((from.y - c.y) / b, (from.x - c.x) / a);
  const end = Math.atan2((to.y - c.y) / b, (to.x - c.x) / a);
  const full = 2 * Math.PI;
  const span = sweep ? (end - start + full) % full : -((start - end + full) % full);
  const count = Math.max(2, Math.ceil((Math.abs(span) / full) * TURN_STEPS));
  return steps(count, (u) => ({ x: c.x + a * Math.cos(start + span * u), y: c.y + b * Math.sin(start + span * u) }));
}

/** The outline of a geometry (absolute `M L H V A C Q Z` commands) as polylines, one for each `M`; `Z` returns to its first point. */
export function outlineLines(d: string): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  for (const [, command, args = ''] of d.matchAll(COMMAND)) {
    const n = (args.match(NUMBER) ?? []).map(Number);
    const num = (i: number): number => n[i] ?? 0;
    const at = (i: number): Point => ({ x: num(i), y: num(i + 1) });
    const from = line[line.length - 1] ?? { x: 0, y: 0 };
    if (command === 'M') {
      line = [at(0)];
      lines.push(line);
    } else if (command === 'L') line.push(at(0));
    else if (command === 'H') line.push({ x: num(0), y: from.y });
    else if (command === 'V') line.push({ x: from.x, y: num(0) });
    else if (command === 'A') line.push(...arc(from, at(5), num(0), num(1), num(3) === 1, num(4) === 1));
    else if (command === 'Q') {
      const [p, q] = [at(0), at(2)];
      const mix = (a: number, b: number, c: number, u: number): number => (1 - u) ** 2 * a + 2 * (1 - u) * u * b + u * u * c;
      line.push(...steps(CURVE_STEPS, (u) => ({ x: mix(from.x, p.x, q.x, u), y: mix(from.y, p.y, q.y, u) })));
    } else if (command === 'C') {
      const [p, q, s] = [at(0), at(2), at(4)];
      const mix = (a: number, b: number, c: number, e: number, u: number): number => (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u ** 3 * e;
      line.push(...steps(CURVE_STEPS, (u) => ({ x: mix(from.x, p.x, q.x, s.x, u), y: mix(from.y, p.y, q.y, s.y, u) })));
    } else if (line[0]) line.push(line[0]);
  }
  return lines;
}
