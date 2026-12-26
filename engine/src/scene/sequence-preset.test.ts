import { describe, expect, it } from 'vitest';
import { motionTimeline } from '../motion/apply.js';
import { motionOptionsOf } from '../motion/options.js';
import { parseDiagram, renderDiagram } from '../render/index.js';

const shown = async (preset: string): Promise<string[][]> => {
  const spec = parseDiagram({
    type: 'sequence',
    format: 3,
    participants: [{ id: 'a' }, { id: 'b' }],
    packets: { p: { label: 'x' } },
    steps: [{ from: 'a', to: 'b', label: 'uno' }, { from: 'a', to: 'b', label: 'dos' }],
    animate: {
      preset,
      steps: [{ actions: [{ do: 'send', packet: 'p', path: ['a', 'b'] }] }, { actions: [{ do: 'send', packet: 'p', path: ['a', 'b'] }] }],
    },
  });
  const timeline = motionTimeline((await renderDiagram(spec)).svg, motionOptionsOf(spec, { hover: false }));
  return timeline?.steps.map(({ nodes }) => nodes.filter((key) => key.startsWith('steps.'))) ?? [];
};

describe('a send in a sequence', () => {
  it.each(['build', 'walkthrough'])('reveals its message with %s, each journey the next one', async (preset) => {
    expect(await shown(preset)).toEqual([['steps.0'], ['steps.1']]);
  });
});
