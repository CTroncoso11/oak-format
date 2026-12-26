import { describe, expect, it } from 'vitest';
import type { Trace, TraceCall } from './types.js';
import { spansOf } from './trace.js';

const latencyOf = (times: Record<string, number>) => (from: string, to: string): number | undefined =>
  Object.hasOwn(times, `${from}>${to}`) ? times[`${from}>${to}`] : undefined;

const chain = (n: number): TraceCall => {
  let call: TraceCall = { from: 'n198', to: 'n199' };
  for (let i = n - 2; i >= 0; i--) call = { from: `n${i}`, to: `n${i + 1}`, calls: [call] };
  return call;
};

const flatLatency = (ms: number) => (): number => ms;

describe('spansOf', () => {
  it('starts siblings together after half of the parent work and adds the slowest child', () => {
    const trace: Trace = {
      title: 'GET /inicio',
      calls: [
        {
          from: 'cliente',
          to: 'api',
          calls: [
            { from: 'api', to: 'catalogo' },
            { from: 'api', to: 'carro' },
          ],
        },
      ],
    };
    const times = { 'cliente>api': 20, 'api>catalogo': 120, 'api>carro': 80 };
    const out = spansOf(trace, latencyOf(times));
    expect(out.totalMs).toBe(140);
    expect(out.over).toBe(false);
    expect(out.missing).toEqual([]);
    expect(out.spans).toEqual([
      { from: 'cliente', to: 'api', depth: 0, startMs: 0, ms: 140, own: 20, decides: true },
      { from: 'api', to: 'catalogo', depth: 1, startMs: 10, ms: 120, own: 120, decides: true },
      { from: 'api', to: 'carro', depth: 1, startMs: 10, ms: 80, own: 80, decides: false },
    ]);
  });

  it('marks every tie on the critical path', () => {
    const trace: Trace = {
      title: 'ties',
      calls: [
        { from: 'a', to: 'b', calls: [{ from: 'b', to: 'c' }, { from: 'b', to: 'd' }] },
        { from: 'a', to: 'e' },
      ],
    };
    const times = { 'a>b': 10, 'b>c': 30, 'b>d': 30, 'a>e': 40 };
    const out = spansOf(trace, latencyOf(times));
    expect(out.totalMs).toBe(40);
    expect(out.spans.map((s) => s.decides)).toEqual([true, true, true, true]);
  });

  it('does not mark children of a branch that is not on the critical path', () => {
    const trace: Trace = {
      title: 'branches',
      calls: [
        { from: 'a', to: 'b', calls: [{ from: 'b', to: 'c' }] },
        { from: 'a', to: 'd' },
      ],
    };
    const times = { 'a>b': 10, 'b>c': 30, 'a>d': 100 };
    const out = spansOf(trace, latencyOf(times));
    expect(out.spans.map((s) => s.decides)).toEqual([false, false, true]);
  });

  it('nests start times by half of each parent work', () => {
    const trace: Trace = {
      title: 'nested',
      calls: [{ from: 'a', to: 'b', calls: [{ from: 'b', to: 'c', calls: [{ from: 'c', to: 'd' }] }] }],
    };
    const times = { 'a>b': 20, 'b>c': 10, 'c>d': 4 };
    const out = spansOf(trace, latencyOf(times));
    expect(out.spans.map((s) => [s.depth, s.startMs, s.own, s.ms])).toEqual([
      [0, 0, 20, 34],
      [1, 10, 10, 14],
      [2, 15, 4, 4],
    ]);
    expect(out.totalMs).toBe(34);
  });

  it('compares the total with the limit and keeps the boundary within it', () => {
    const trace: Trace = { title: 'limit', limitMs: 250, calls: [{ from: 'cliente', to: 'api' }] };
    const over = spansOf(trace, latencyOf({ 'cliente>api': 260 }));
    expect(over).toMatchObject({ totalMs: 260, over: true });
    const equal = spansOf(trace, latencyOf({ 'cliente>api': 250 }));
    expect(equal.over).toBe(false);
    const lower = spansOf(trace, latencyOf({ 'cliente>api': 250 }));
    expect(lower.over).toBe(false);
    const noLimit = spansOf({ title: 'x', calls: [{ from: 'a', to: 'b' }] }, flatLatency(9999));
    expect(noLimit.over).toBe(false);
  });

  it('reports calls without latency and counts their own time as zero', () => {
    const trace: Trace = {
      title: 'missing',
      calls: [
        { from: 'a', to: 'b', calls: [{ from: 'b', to: 'c' }] },
        { from: 'a', to: 'ghost' },
      ],
    };
    const out = spansOf(trace, latencyOf({ 'b>c': 7 }));
    expect(out.missing).toEqual([
      { from: 'a', to: 'b' },
      { from: 'a', to: 'ghost' },
    ]);
    expect(out.spans.map((s) => [s.ms, s.own])).toEqual([
      [7, 0],
      [7, 7],
      [0, 0],
    ]);
    expect(out.totalMs).toBe(7);
  });

  it('handles 200 deep nested calls', () => {
    const times = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`n${i}>n${i + 1}`, 1]));
    const out = spansOf({ title: 'deep', calls: [chain(200)] }, latencyOf(times));
    expect(out.spans).toHaveLength(200);
    expect(out.totalMs).toBe(200);
    const last = out.spans[199];
    expect(last).toMatchObject({ depth: 199, startMs: 99.5, ms: 1, own: 1, decides: true });
    expect(out.spans.every((s) => s.decides)).toBe(true);
  });

  it('handles 200 calls at the same level', () => {
    const calls = Array.from({ length: 200 }, (_, i) => ({ from: 'api', to: `s${i}` }));
    const times = Object.fromEntries(calls.map((c, i) => [`api>${c.to}`, i === 75 || i === 150 ? 500 : 10 + i]));
    const out = spansOf({ title: 'wide', calls }, latencyOf(times));
    expect(out.spans).toHaveLength(200);
    expect(out.totalMs).toBe(500);
    expect(out.spans.filter((s) => s.decides).map((s) => s.to)).toEqual(['s75', 's150']);
    expect(out.spans.every((s) => s.startMs === 0 && s.depth === 0)).toBe(true);
  });

  it('handles an empty trace and fractional latencies', () => {
    expect(spansOf({ title: 'empty', calls: [] }, () => undefined)).toEqual({ spans: [], totalMs: 0, over: false, missing: [] });
    const out = spansOf({ title: 'half', calls: [{ from: 'a', to: 'b' }] }, () => 0.5);
    expect(out.totalMs).toBe(0.5);
  });
});

describe('spansOf noise and repeats', () => {
  it('keeps a tie between decimal times and lists a missing pair once', () => {
    const out = spansOf(
      {
        title: 'decimals',
        calls: [
          { from: 'a', to: 'b', calls: [{ from: 'b', to: 'c' }] },
          { from: 'a', to: 'd' },
          { from: 'x', to: 'y' },
          { from: 'x', to: 'y' },
        ],
      },
      latencyOf({ 'a>b': 0.1, 'b>c': 0.2, 'a>d': 0.3 }),
    );
    expect(out.totalMs).toBe(0.3);
    expect(out.spans.slice(0, 3).map((s) => s.decides)).toEqual([true, true, true]);
    expect(out.missing).toEqual([{ from: 'x', to: 'y' }]);
  });
});
