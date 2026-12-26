import { describe, expect, it } from 'vitest';
import { SequenceSpecSchema, type SequenceSpec } from '../specs/sequence.js';
import { linePoints } from '../scene/line.js';
import { renderSequence } from './sequence.js';

const spec = (input: unknown): SequenceSpec => SequenceSpecSchema.parse(input);

const base = {
  type: 'sequence',
  participants: [
    { id: 'u', label: 'Usuario', kind: 'actor' },
    { id: 'api', label: 'API', kind: 'service' },
    { id: 'db', label: 'Base', kind: 'database' },
  ],
};

const count = (s: string, needle: string): number => s.split(needle).length - 1;

describe('renderSequence', () => {
  it('draws one header node per participant with data boxes', async () => {
    const out = await renderSequence(spec({ ...base, steps: [{ from: 'u', to: 'api', label: 'hola' }] }));
    expect(out.svg).toContain('data-oak="sequence"');
    expect(count(out.svg, 'class="oak-node"')).toBe(3);
    expect(out.svg).toMatch(/data-id="api" data-x="[-\d.]+" data-y="[-\d.]+" data-w="[\d.]+" data-h="[\d.]+"/);
    expect(count(out.svg, 'class="lifeline"')).toBe(3);
    expect(Number.isInteger(out.width) && Number.isInteger(out.height)).toBe(true);
  });

  it('styles messages by kind and numbers them when autonumber is on', async () => {
    const out = await renderSequence(
      spec({
        ...base,
        autonumber: true,
        steps: [
          { from: 'u', to: 'api', label: 'llamar' },
          { from: 'api', to: 'db', kind: 'async' },
          { from: 'db', to: 'api', kind: 'reply', status: 'risk' },
        ],
      }),
    );
    expect(out.svg).toContain('sq-k-sync');
    expect(out.svg).toContain('sq-k-async');
    expect(out.svg).toContain('sq-k-reply sq-risk');
    expect(count(out.svg, 'class="sq-num"')).toBe(3);
    expect(out.legend).toContain('Llamada síncrona');
    expect(out.legend).toContain('Respuesta');
    expect(out.legend).toContain('Mensaje en riesgo');
  });

  it('draws activation bars, self messages, notes, dividers and nested blocks', async () => {
    const out = await renderSequence(
      spec({
        ...base,
        steps: [
          { from: 'u', to: 'api', activate: true },
          { from: 'api', to: 'api', label: 'validar' },
          { note: 'ojo', over: ['api', 'db'] },
          { divider: 'Fase 2' },
          {
            block: 'alt',
            label: 'ok',
            steps: [{ block: 'loop', steps: [{ from: 'api', to: 'db' }] }],
            else: [{ steps: [{ from: 'api', to: 'u', kind: 'reply' }] }],
          },
          { from: 'api', to: 'u', kind: 'reply', deactivate: true },
        ],
      }),
    );
    expect(count(out.svg, 'class="activation"')).toBe(1);
    expect(out.svg).toContain('class="sq-note"');
    expect(out.svg).toContain('Fase 2');
    expect(out.svg).toContain('data-block="alt"');
    expect(out.svg).toContain('data-block="loop"');
    expect(out.svg).toContain('[en otro caso]');
    expect(out.legend).toContain('Activación');
  });

  it('places created participants at their row and ends destroyed lifelines with an X', async () => {
    const out = await renderSequence(
      spec({
        ...base,
        participants: [...base.participants, { id: 'w', label: 'Worker' }],
        steps: [
          { from: 'u', to: 'api' },
          { from: 'api', to: 'w', kind: 'create', label: 'crear' },
          { from: 'api', to: 'w', kind: 'destroy' },
        ],
      }),
    );
    const y = (id: string): number => Number(new RegExp(`data-id="${id}" data-x="[-\\d.]+" data-y="([-\\d.]+)"`).exec(out.svg)?.[1]);
    expect(y('w')).toBeGreaterThan(y('api'));
    expect(out.svg).toContain('class="sq-x"');
  });

  it('rejects unknown participants and duplicated ids', async () => {
    await expect(renderSequence(spec({ ...base, steps: [{ from: 'u', to: 'nadie' }] }))).rejects.toThrow('no existe el participante "nadie"');
    await expect(renderSequence(spec({ ...base, steps: [{ note: 'x', over: ['zz'] }] }))).rejects.toThrow('"zz"');
    await expect(
      renderSequence(spec({ ...base, participants: [...base.participants, { id: 'u' }], steps: [] })),
    ).rejects.toThrow('Id repetido');
  });

  it('hooks every participant and step to its JSON path for the editor', async () => {
    const out = await renderSequence(
      spec({
        ...base,
        steps: [
          { from: 'u', to: 'api', label: 'hola' },
          { note: 'ojo', over: ['api'] },
          { divider: 'Fase 2' },
          {
            block: 'alt',
            steps: [{ block: 'loop', steps: [{ from: 'api', to: 'db' }] }],
            else: [{ label: 'no', steps: [{ from: 'api', to: 'api', label: 'reintentar' }] }],
          },
        ],
      }),
    );
    const paths = [...out.svg.matchAll(/class="oak-node[^"]*" (?:data-id="[^"]*" )?(?:data-x="[^"]*" data-y="[^"]*" data-w="[^"]*" data-h="[^"]*" )?data-path="([^"]+)"/g)].map((m) => m[1]);
    for (const p of ['participants.0', 'participants.2', 'steps.0', 'steps.1', 'steps.2', 'steps.3', 'steps.3.steps.0', 'steps.3.steps.0.steps.0', 'steps.3.else.0', 'steps.3.else.0.steps.0']) {
      expect(paths, p).toContain(p);
    }
    expect(out.svg).toMatch(/data-path="steps\.0" data-x="[-\d.]+" data-y="[-\d.]+" data-w="[\d.]+" data-h="[\d.]+"/);
    expect(count(out.svg, 'data-path="steps.3"')).toBe(2);
    expect(out.svg).toContain('data-life="participants.1"');
  });
});

describe('a sequence with format 3', () => {
  const bodies = { pedido: { format: 'json', text: '{}' }, otro: { format: 'xml', text: '' } };
  const steps = [
    { from: 'u', to: 'api', label: 'uno', body: 'pedido', activate: true },
    { from: 'api', to: 'api', body: 'pedido' },
    { block: 'alt', steps: [{ from: 'api', to: 'db', body: 'otro', status: 'risk' }], else: [{ steps: [{ from: 'db', to: 'api', kind: 'reply', body: 'no-esta' }] }] },
    { from: 'api', to: 'u', kind: 'async', deactivate: true },
  ];
  const draw = async (format?: number, more: object = {}): Promise<string> => (await renderSequence(spec({ ...base, steps, bodies, ...(format === undefined ? {} : { format }), ...more }))).svg;
  const box = (svg: string, start: string): Record<'x' | 'y' | 'w' | 'h', number> => {
    const from = svg.slice(svg.indexOf(start));
    const at = (key: string): number => Number(new RegExp(`data-${key}="([-\\d.]+)"`).exec(from)?.[1]);
    return { x: at('x'), y: at('y'), w: at('w'), h: at('h') };
  };

  it('numbers its messages in the order of the file, also those inside blocks, with their ends', async () => {
    const found = [...(await draw(3)).matchAll(/class="oak-msg [^"]*" data-index="(\d+)" data-from="([^"]*)" data-to="([^"]*)"/g)].map(([, ...rest]) => rest.join(' '));
    expect(found).toEqual(['0 u api', '1 api api', '2 api db', '3 db api', '4 api u']);
  });

  it('draws a mark for each body that the file has', async () => {
    const svg = await draw(3);
    expect([...svg.matchAll(/class="oak-body-mark" data-body="([^"]*)"/g)].map(([, name]) => name)).toEqual(['pedido', 'pedido', 'otro']);
  });

  it('gives each mark its place inside the box of its message', async () => {
    const svg = await draw(3);
    for (const path of ['steps.0', 'steps.1']) {
      const part = svg.slice(svg.indexOf(`data-path="${path}"`));
      const [outer, mark] = [box(part, 'data-path'), box(part, 'oak-body-mark')];
      expect(mark.x).toBeGreaterThanOrEqual(outer.x);
      expect(mark.y).toBeGreaterThanOrEqual(outer.y);
      expect(mark.x + mark.w).toBeLessThanOrEqual(outer.x + outer.w);
      expect(mark.y + mark.h).toBeLessThanOrEqual(outer.y + outer.h);
    }
  });

  it('writes lines that a packet can follow, one of a message that comes back too', async () => {
    const lines = [...(await draw(3)).matchAll(/class="oak-msg [^"]*"[^>]*><path class="[^"]*" d="([^"]*)"/g)].map(([, d]) => d ?? '');
    expect(lines).toHaveLength(5);
    for (const d of lines) expect(linePoints(d).length).toBeGreaterThan(1);
  });

  it('says which part of each participant is its body', async () => {
    const kinds = ['participant', 'actor', 'service', 'database', 'queue', 'external'];
    const participants = kinds.map((kind) => ({ id: kind, kind }));
    const svg = await draw(3, { participants, steps: [] });
    expect(count(svg, ' data-body/>')).toBe(kinds.length);
  });

  it('changes nothing in another format', async () => {
    const plain = await draw();
    for (const format of [1, 2]) expect(await draw(format)).toBe(plain);
    expect(plain).not.toMatch(/oak-msg|oak-body-mark|data-body|data-from/);
  });
});
