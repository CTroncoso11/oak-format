import { describe, expect, it } from 'vitest';
import { boxesFromSvg } from './boxes.js';
import { parseDiagram, renderDiagram } from './index.js';
import { ROWS_SAMPLE } from './test-samples.js';

describe('boxesFromSvg', () => {
  it('counts the boxes and not their rows', async () => {
    const { svg } = await renderDiagram(parseDiagram(ROWS_SAMPLE), { editor: true });
    expect(svg).toContain('data-id="b.crear"');
    expect(Object.keys(boxesFromSvg(svg).nodes)).toHaveLength(1);
  });

  it('reads escaped ids, zones and lanes, and skips groups without a key', () => {
    const svg =
      '<svg><g class="oak-node sel" data-id="a&amp;&quot;b" data-x="1" data-y="2" data-w="3" data-h="4"/><g class="oak-zone" data-id="z" data-x="0" data-y="0" data-w="9" data-h="9"/>' +
      '<g class="oak-lane" data-path="l.0" data-x="5" data-y="5" data-w="1" data-h="1"/><g class="oak-node"/></svg>';
    expect(boxesFromSvg(svg)).toEqual({
      nodes: { 'a&"b': { x: 1, y: 2, w: 3, h: 4 } },
      groups: { z: { x: 0, y: 0, w: 9, h: 9 }, 'l.0': { x: 5, y: 5, w: 1, h: 1 } },
    });
  });
});
