import { describe, expect, it } from 'vitest';
import { WIRE_CONTROLS, WireframeSpecSchema, type WireDevice } from '../types.js';
import { renderWireframe } from './wireframe.js';

const parse = (input: unknown) => WireframeSpecSchema.parse(input);

const LEAF_TEXT: Record<string, Record<string, unknown>> = {
  table: { items: ['Pedido|Estado', '#1|[Pagado]'] },
  list: { items: ['Leche|2 × $1.290|$2.580'] },
  checkbox: { text: 'Acepto', checked: true },
  toggle: { text: 'Avisos', checked: true },
  progress: { value: 40 },
  icon: { icon: 'user' },
};

describe('renderWireframe', () => {
  it.each<WireDevice>(['phone', 'tablet', 'desktop'])('dibuja todos los controles en %s', async (device) => {
    const elements = WIRE_CONTROLS.map((kind) => ({ kind, ...(LEAF_TEXT[kind] ?? {}) }));
    const out = await renderWireframe(parse({ type: 'wireframe', device, screens: [{ title: 'Todo', elements }] }));
    expect(out.svg).toContain('data-oak="wireframe"');
    expect(out.svg).not.toMatch(/NaN|Infinity|undefined/);
    WIRE_CONTROLS.forEach((_, i) => {
      expect(out.svg).toContain(`data-id="0.${i}"`);
    });
  });

  it('usa marcos reconocibles por dispositivo', async () => {
    const screen = (device: WireDevice) => ({ title: device, device, elements: [{ kind: 'button', text: 'Aceptar' }] });
    const out = await renderWireframe(parse({ type: 'wireframe', screens: [screen('phone'), screen('tablet'), screen('desktop')] }));
    expect(out.svg).toContain('wf-island');
    expect(out.svg).toContain('wf-tl-r');
    expect(out.svg).toContain('app.ejemplo.cl/desktop');
    expect(out.svg).toContain('Móvil · 390 px');
    expect(out.width).toBeGreaterThan(390 + 820 + 1280);
  });

  it('anida ids por ruta y respeta el ancho de las filas', async () => {
    const out = await renderWireframe(
      parse({
        type: 'wireframe',
        device: 'phone',
        screens: [
          { elements: [{ kind: 'title', text: 'Pago' }, { kind: 'row', children: [{ kind: 'input', width: 'fill' }, { kind: 'button', text: 'OK', width: 90 }] }] },
          { elements: [{ kind: 'card', text: 'Resumen', children: [{ kind: 'text', text: 'Hola' }] }] },
        ],
      }),
    );
    expect(out.svg).toContain('data-id="0.1.0"');
    expect(out.svg).toContain('data-id="1.0.0"');
    const ok = /data-id="0\.1\.1" data-x="[\d.]+" data-y="[\d.]+" data-w="([\d.]+)"/.exec(out.svg);
    expect(ok?.[1]).toBe('90');
    const field = /data-id="0\.1\.0" data-x="[\d.]+" data-y="[\d.]+" data-w="([\d.]+)"/.exec(out.svg);
    expect(Number(field?.[1])).toBeCloseTo(390 - 32 - 12 - 90, 0);
  });

  it('expone rutas JSON y el eje de los contenedores para el editor', async () => {
    const out = await renderWireframe(
      parse({
        type: 'wireframe',
        screens: [
          { elements: [{ kind: 'title', text: 'Hola' }] },
          { elements: [{ kind: 'row', children: [{ kind: 'card', children: [{ kind: 'button', text: 'OK' }] }] }] },
        ],
      }),
    );
    expect(out.svg).toMatch(/<g class="oak-node oak-screen" data-path="screens\.1" data-id="1" [^>]*data-axis="y">/);
    expect(out.svg).toMatch(/data-path="screens\.0\.elements\.0" data-id="0\.0" data-x="[\d.]+" data-y="[\d.]+" data-w="[\d.]+" data-h="[\d.]+">/);
    expect(out.svg).toMatch(/data-path="screens\.1\.elements\.0" [^>]*data-axis="x">/);
    expect(out.svg).toMatch(/data-path="screens\.1\.elements\.0\.children\.0" [^>]*data-axis="y">/);
    expect(out.svg).toContain('data-path="screens.1.elements.0.children.0.children.0"');
  });

  it('dibuja notas al costado y el modal sobre la pantalla', async () => {
    const out = await renderWireframe(
      parse({
        type: 'wireframe',
        device: 'desktop',
        screens: [
          {
            elements: [
              { kind: 'button', text: 'Pagar', variant: 'primary', note: 'Validar con negocio' },
              { kind: 'modal', text: '¿Eliminar?', variant: 'danger', items: ['Cancelar', 'Eliminar'] },
            ],
          },
        ],
      }),
    );
    expect(out.svg).toContain('wf-note');
    expect(out.svg).toContain('Validar con negocio');
    expect(out.svg).toContain('wf-dim');
    expect(out.svg).toContain('wf-btn-danger');
    expect(out.width).toBeGreaterThan(1280 + 150);
  });

  it('marca la primera pestaña y el paso actual', async () => {
    const out = await renderWireframe(
      parse({
        type: 'wireframe',
        screens: [{ elements: [{ kind: 'tabs', items: ['Hoy', 'Mes'] }, { kind: 'stepper', items: ['A', 'B', 'C'], value: 50 }] }],
      }),
    );
    expect(out.svg).toContain('wf-accent-line');
    expect(out.svg.match(/wf-step-done/g)?.length).toBe(1);
    expect(out.svg.match(/wf-step-cur/g)?.length).toBe(1);
  });
});
