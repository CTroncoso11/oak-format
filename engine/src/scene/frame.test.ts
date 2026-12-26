import { describe, expect, it } from 'vitest';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { viewBoxOf } from '../svg.js';
import { withSceneFrame } from './frame.js';

const doc = (frame: Record<string, number>) => parseDiagram({ type: 'flow', format: 2, edges: [], motions: { m: { durationMs: 1000, frames: [{ at: 50, ...frame }] } }, nodes: [{ id: 'a', label: 'A', motion: 'm' }] });

describe('the frame of a drawing that moves', () => {
  it('is the same object without a scene', async () => {
    const spec = parseDiagram({ type: 'flow', edges: [], nodes: [{ id: 'a', label: 'A' }] });
    const drawn = await renderDiagram(spec);
    expect(withSceneFrame(spec, drawn)).toBe(drawn);
  });

  it('holds what goes far, in the still image too, and does not grow twice', async () => {
    const [near, far] = await Promise.all([renderDiagram(doc({ opacity: 0.5 })), renderDiagram(doc({ x: 200 }))]);
    expect(far.width).toBeGreaterThanOrEqual(near.width + 180);
    expect(viewBoxOf(far.svg)?.width).toBe(far.width);
    expect(withSceneFrame(doc({ x: 200 }), far)).toBe(far);
  });
});
