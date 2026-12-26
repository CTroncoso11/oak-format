interface FixtureNode {
  id: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
}

interface FixtureEdge {
  from: string;
  to: string;
  kind?: string;
  cls?: string;
  label?: boolean;
}

const node = (n: FixtureNode): string =>
  `<g class="oak-node" data-id="${n.id}" data-x="${n.x}" data-y="${n.y}" data-w="${n.w ?? 100}" data-h="${n.h ?? 40}"><rect class="n" x="${n.x}" y="${n.y}" width="${n.w ?? 100}" height="${n.h ?? 40}"/></g>`;

function edge(e: FixtureEdge, i: number): string {
  const d = `M${i * 10} 0L${i * 10 + 50} 0`;
  return `<g class="oak-edge" data-index="${i}" data-from="${e.from}" data-to="${e.to}" data-kind="${e.kind ?? 'flow'}"><path class="${e.cls ?? 'e-flow'}" d="${d}"/><path class="oak-hit" d="${d}"/></g>`;
}

const label = (e: FixtureEdge, i: number): string =>
  e.label ? `<g class="oak-elabel" data-index="${i}" data-x="0" data-y="0" data-w="20" data-h="12"><text x="2" y="10" class="t-edge">lbl</text></g>` : '';

/** A open-arch-kit SVG shaped like src/render/edges.ts + svgDoc output. */
export function fixtureSvg(nodes: FixtureNode[], edges: FixtureEdge[] = [], view = '0 0 800 400'): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-oak="flow" viewBox="${view}" width="800" height="400" preserveAspectRatio="xMidYMid meet">` +
    edges.map(edge).join('') +
    nodes.map(node).join('') +
    edges.map(label).join('') +
    '</svg>'
  );
}

export const CHAIN = fixtureSvg(
  [
    { id: 'c', x: 400, y: 0 },
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 200, y: 0 },
  ],
  [
    { from: 'a', to: 'b', label: true },
    { from: 'b', to: 'c', kind: 'both', cls: 'e-both' },
  ],
);
