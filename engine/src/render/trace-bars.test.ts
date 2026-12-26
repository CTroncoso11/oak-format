import { describe, expect, it } from 'vitest';
import type { Trace } from '../model/data/types.js';
import { drawTraces, type TraceTexts } from './trace-bars.js';

const texts: TraceTexts = {
  total: 'Total',
  limit: 'Limit',
  over: 'over the limit',
  within: 'within the limit',
  missing: 'Missing latency',
};

const titles = (id: string): string =>
  ({ cliente: 'Cliente', api: 'API', catalogo: 'Catálogo', carro: 'Carro' })[id] ?? id;

const latencies = new Map<string, number>([
  ['cliente>api', 20],
  ['api>catalogo', 120],
  ['api>carro', 80],
]);
const latency = (from: string, to: string): number | undefined => latencies.get(`${from}>${to}`);

const trace: Trace = {
  title: 'GET /inicio',
  limitMs: 250,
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

const rects = (svg: string): { x: number; y: number; w: number; h: number; cls: string }[] =>
  [...svg.matchAll(/<rect class="([^"]*)" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)].map((m) => ({
    cls: m[1] ?? '',
    x: Number(m[2]),
    y: Number(m[3]),
    w: Number(m[4]),
    h: Number(m[5]),
  }));

const textX = (svg: string, content: string): number => {
  const m = new RegExp(`<text x="([^"]+)"[^>]*>${content}</text>`).exec(svg);
  if (!m) throw new Error(`no text ${content}`);
  return Number(m[1]);
};

describe('drawTraces', () => {
  it('draws one indented row per call with name, bar, ms and critical marks', () => {
    const out = drawTraces([trace], titles, latency, 320, texts);
    expect(out.height).toBeGreaterThan(60);
    expect(out.svg).toContain('data-oak="trace"');
    expect(out.svg).toContain('viewBox="0 0 320');
    expect(out.svg).toContain('>GET /inicio<');
    expect(out.svg).toContain('>Cliente → API<');
    expect(out.svg).toContain('>API → Catálogo<');
    expect(out.svg).toContain('>API → Carro<');
    expect(out.svg).toContain('>140 ms<');
    expect(out.svg).toContain('>120 ms<');
    expect(out.svg).toContain('>80 ms<');
    expect(out.svg).toContain('>Limit: 250 ms<');
    expect(out.svg).toContain('Total: 140 ms · within the limit');
    expect(out.svg).toContain('class="g-today"');

    expect((out.svg.match(/<g data-depth="/g) ?? []).length).toBe(3);
    expect((out.svg.match(/data-decides="true"/g) ?? []).length).toBe(2);
    expect(out.svg).toContain('class="g-ms"');

    const deep = textX(out.svg, 'API → Catálogo');
    const shallow = textX(out.svg, 'Cliente → API');
    expect(deep).toBeGreaterThan(shallow);

    const bars = rects(out.svg);
    const critical = bars.filter((r) => r.cls === 'ch-bar ch-c0' && r.h === 14);
    const normal = bars.filter((r) => r.cls === 'ch-bar ch-c0' && r.h === 10);
    expect(critical).toHaveLength(2);
    expect(normal).toHaveLength(1);
    expect(out.svg).toContain('class="g-crit"');
    expect(out.svg).toContain('fill-opacity="0.45"');
    expect(bars.some((r) => r.cls === 'g-crit')).toBe(true);
  });

  it('places bars by time at the same scale as the limit', () => {
    const out = drawTraces([{ ...trace, limitMs: 100 }], titles, latency, 640, texts);
    expect(out.svg).toContain('over the limit');
    expect(out.svg).not.toContain('within the limit');
    expect(out.svg).toContain('class="ch-bar ch-risk"');
    const bars = rects(out.svg).filter((r) => r.cls === 'ch-bar ch-c0' && r.h === 14);
    expect(bars).toHaveLength(2);
    const [child, top] = [...bars].sort((a, b) => a.w - b.w);
    expect(child).toBeDefined();
    expect(top).toBeDefined();
    if (child && top) {
      expect(child.x).toBeGreaterThan(top.x);
      expect(top.w).toBeGreaterThan(child.w);
    }
  });

  it('fits within width from 320 px on and never overflows', () => {
    for (const width of [320, 420, 900]) {
      const out = drawTraces([trace], titles, latency, width, texts);
      expect(out.svg).toContain(`viewBox="0 0 ${width} `);
      expect(out.svg).not.toMatch(/NaN|Infinity|undefined/);
      for (const r of rects(out.svg)) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(width + 0.01);
      }
      for (const m of out.svg.matchAll(/<path class="[^"]*" d="M([^ ]+) [^V]*V?/g)) {
        expect(Number(m[1])).toBeLessThanOrEqual(width);
      }
    }
    const narrow = drawTraces([trace], titles, latency, 200, texts);
    expect(narrow.svg).toContain('viewBox="0 0 320 ');
  });

  it('escapes titles, call names, missing names and texts', () => {
    const bad = {
      title: '<script>&"',
      limitMs: 50,
      calls: [{ from: 'a', to: 'b' }],
    };
    const out = drawTraces([bad], (id) => `<${id}> & "`, () => undefined, 320, { ...texts, missing: 'Falta <latencia>' });
    expect(out.svg).toContain('&lt;script&gt;&amp;&quot;');
    expect(out.svg).toContain('&lt;a&gt; &amp; &quot; → &lt;b&gt; &amp; &quot;');
    expect(out.svg).toContain('Falta &lt;latencia&gt;');
    expect(out.svg).not.toContain('<script>');
    expect(out.svg).toContain('Falta &lt;latencia&gt;:');
  });

  it('draws all traces, missing lines and no limit', () => {
    const second: Trace = { title: 'Segunda', calls: [{ from: 'api', to: 'catalogo' }] };
    const out = drawTraces([{ title: 'Sin límite', calls: [{ from: 'api', to: 'carro' }] }, second], titles, (f, t) =>
      f === 'api' && t === 'carro' ? 80 : undefined,
      480,
      texts,
    );
    expect(out.svg).toContain('>Sin límite<');
    expect(out.svg).toContain('>Segunda<');
    expect(out.svg).not.toContain('within the limit');
    expect(out.svg).not.toContain('over the limit');
    expect(out.svg).not.toContain('class="g-today"');
    expect((out.svg.match(/Missing latency/g) ?? []).length).toBe(1);
  });

  it('handles 200 deep calls without invalid numbers', () => {
    let call: Trace['calls'][number] = { from: 'n199', to: 'n200' };
    for (let i = 198; i >= 0; i--) call = { from: `n${i}`, to: `n${i + 1}`, calls: [call] };
    const out = drawTraces([{ title: 'Deep', limitMs: 1000, calls: [call] }], (id) => id, () => 1, 320, texts);
    expect(out.svg).not.toMatch(/NaN|Infinity|undefined/);
    expect((out.svg.match(/<g data-depth="/g) ?? []).length).toBe(200);
    expect(out.svg).toContain('>200 ms<');
    expect(out.svg).toContain('within the limit');
    expect(out.height).toBeGreaterThan(200 * 20);
    for (const r of rects(out.svg)) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(320.01);
    }
  });

  it('returns a valid svg for no traces', () => {
    const out = drawTraces([], titles, latency, 320, texts);
    expect(out.svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" data-oak="trace"/);
    expect(out.height).toBeGreaterThan(0);
    expect(out.svg).not.toMatch(/NaN|undefined/);
  });
});

describe('drawTraces long times', () => {
  it('leaves room for a long ms text beside the bars', () => {
    const out = drawTraces([trace], titles, () => 1234567.89, 320, texts);
    const right = Math.max(...rects(out.svg).map((r) => r.x + r.w));
    expect(right).toBeLessThan(320 - 12 - 70);
  });
});
