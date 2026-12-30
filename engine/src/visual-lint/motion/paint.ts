import type { SceneOwnDefinitions } from '../../scene/types.js';
import { Tones } from '../../render/palette.js';
import { esc } from '../../svg.js';
import type { RenderedDiagram } from '../../types.js';
import type { Rgba } from '../color.js';
import { snapshotOf } from '../snapshot.js';
import type { Snapshot } from '../types.js';

/** What each colour of a scene is in this theme. They are read as the ones of the drawing: painted in it, in its page and with its sheet. */
export function coloursIn(drawn: RenderedDiagram, still: Snapshot, texts: Iterable<string>, palette: SceneOwnDefinitions['palette']): ReadonlyMap<string, Rgba> {
  const asked = [...new Set(texts)].filter((text) => text !== '');
  const open = /<svg\b[^>]*>/.exec(drawn.svg)?.[0];
  if (asked.length === 0 || !open) return new Map();
  const styles = drawn.svg.match(/<style\b[^>]*>[\s\S]*?<\/style>/g)?.join('') ?? '';
  const tones = new Tones(palette);
  // Each one in its own place: what paints nothing leaves no trace, and the others must not take its turn.
  const rects = asked.map((text, i) => `<rect x="${2 * i}" y="0" width="1" height="1" style="fill:${esc(tones.inRules(text))}"/>`).join('');
  const { paints } = snapshotOf({ ...drawn, svg: `${open}${styles}${rects}</svg>` }, undefined, { theme: still.context.theme });
  return new Map(paints.flatMap(({ box, fill }) => {
    const text = asked[Math.round(box.x / 2)];
    return text !== undefined && fill && !('gradient' in fill) ? [[text, fill] as const] : [];
  }));
}
