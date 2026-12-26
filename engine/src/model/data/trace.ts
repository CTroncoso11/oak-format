import { add } from './query.js';
import type { Trace, TraceCall } from './types.js';

export interface TraceSpan {
  from: string;
  to: string;
  depth: number;
  startMs: number;
  ms: number;
  own: number;
  decides: boolean;
}

export interface TraceBreakdown {
  spans: TraceSpan[];
  totalMs: number;
  over: boolean;
  missing: { from: string; to: string }[];
}

interface Work {
  span: TraceSpan;
  slowest: number;
  children: Work[];
}

interface Walk {
  spans: TraceSpan[];
  missing: Map<string, { from: string; to: string }>;
}

function walkCall(call: TraceCall, depth: number, startMs: number, latency: (from: string, to: string) => number | undefined, out: Walk): Work {
  const raw = latency(call.from, call.to);
  let own = 0;
  if (raw === undefined || !Number.isFinite(raw)) out.missing.set(JSON.stringify([call.from, call.to]), { from: call.from, to: call.to });
  else own = Math.max(0, raw);

  const span: TraceSpan = { from: call.from, to: call.to, depth, startMs, ms: own, own, decides: false };
  out.spans.push(span);
  const childStart = add(startMs, own / 2);
  const children = (call.calls ?? []).map((child) => walkCall(child, depth + 1, childStart, latency, out));
  const slowest = children.length === 0 ? 0 : Math.max(...children.map((child) => child.span.ms));
  span.ms = add(own, slowest);
  return { span, slowest, children };
}

function markDecides(root: Work, onPath: boolean): void {
  root.span.decides = onPath;
  for (const child of root.children) markDecides(child, onPath && child.span.ms === root.slowest);
}

export function spansOf(trace: Trace, latency: (from: string, to: string) => number | undefined): TraceBreakdown {
  const out: Walk = { spans: [], missing: new Map() };
  const roots = trace.calls.map((call) => walkCall(call, 0, 0, latency, out));
  const totalMs = roots.length === 0 ? 0 : Math.max(...roots.map((root) => root.span.ms));
  for (const root of roots) markDecides(root, root.span.ms === totalMs);
  const limit = trace.limitMs;
  const over = limit !== undefined && Number.isFinite(limit) && totalMs > limit;
  return { spans: out.spans, totalMs, over, missing: [...out.missing.values()] };
}
