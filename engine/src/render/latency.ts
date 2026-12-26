import { FORMAT_DATA } from '../model/look/rules.js';
import type { DiagramSpec } from '../types.js';
import { shortNumber } from './heat-paint.js';

export const latencyText = (ms: number): string => `${shortNumber(ms)} ms`;

export const latencySuffix = (ms: number): string => ` · ${latencyText(ms)}`;

function timed<T extends { label?: string | undefined; latencyMs?: number | undefined }>(line: T): T {
  const { label, latencyMs } = line;
  if (latencyMs === undefined) return line;
  return { ...line, label: label ? `${label}${latencySuffix(latencyMs)}` : latencyText(latencyMs) };
}

/** Puts the latency of each connection in its text. Call it in the language of the diagram. */
export function withLatency(spec: DiagramSpec): DiagramSpec {
  if ((spec.format ?? 0) < FORMAT_DATA) return spec;
  switch (spec.type) {
    case 'flow':
      return { ...spec, edges: spec.edges.map(timed) };
    case 'architecture':
      return { ...spec, edges: spec.edges.map(timed) };
    case 'state':
      return { ...spec, transitions: spec.transitions.map(timed) };
    default:
      return spec;
  }
}
