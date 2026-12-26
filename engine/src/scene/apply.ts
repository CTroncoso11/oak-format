import { attributeOf, defsOf, hasClass, isElement, plainElement, readMarkup, writeMarkup } from '../motion/markup.js';
import { withOwnSymbols } from '../model/icons/own-svg.js';
import type { SceneDefinitions } from '../specs/look.js';
import { svgWithIconSymbols } from '../svg.js';
import { GROUND_RULE, moveBox } from './boxes.js';
import { Heads, moveLine } from './lines.js';
import { movesOf } from './moves.js';
import { addPackets } from './packets.js';
import { Parts } from './parts.js';
import { Sheet } from './sheet.js';
import type { Scene } from './types.js';
import { PRINT_RULE } from './usual-look.js';

export interface SceneDrawing {
  /** The own icons of the file, which its packets may have. */
  icons?: SceneDefinitions['icons'];
  /** How the names of its rules and of its definitions start: other drawings of the same page have theirs. */
  prefix?: string;
  /** The animations that a preset plays in a connection, which go in the same list as those of the scene. */
  written?: (index: number) => { line?: string; layer?: string };
}

const PREFIX = 'oaks';
const STILL = '.oak-packets{pointer-events:none}@media print{.oak-packets{display:none}}';

/** The drawing with all that moves in it: layers, packets, rules and definitions. The same text for a scene where nothing does. */
export function applyScene(svg: string, scene: Scene, { icons, prefix = PREFIX, written = () => ({}) }: SceneDrawing = {}): string {
  const root = readMarkup(svg);
  const drawing = root.children.filter(isElement).find(({ name }) => name === 'svg');
  if (!drawing) return svg;
  const sheet = new Sheet(scene.loop, prefix);
  const parts = new Parts(drawing);
  const heads = new Heads(drawing);
  const moves = movesOf(scene);
  const type = attributeOf(drawing, 'data-oak');
  let hasGrounds = false;
  addPackets(sheet, parts, scene, moves, icons);
  for (const piece of scene.pieces) {
    const own = moves.get(piece.index);
    if (!own || own.size === 0) continue;
    if (piece.ref.in === 'edge') {
      const line = parts.line(piece.ref.index);
      if (line) moveLine(sheet, heads, piece, own, line, written(piece.ref.index));
      continue;
    }
    const group = parts.box(piece.ref.in, piece.ref.id);
    if (!group) continue;
    if (piece.role === 'arrow') moveLine(sheet, heads, piece, own, { group, labels: [] }, {});
    else if (moveBox(sheet, piece, own, group, type)) hasGrounds = true;
  }
  const rules = sheet.rules.write();
  if (rules === '') return svg;
  const hasPackets = scene.trips.length > 0 || scene.cargo.length > 0;
  const style = `${hasPackets ? STILL : ''}${hasGrounds ? GROUND_RULE : ''}${rules.includes('var(--oak-') ? PRINT_RULE : ''}@media (prefers-reduced-motion: no-preference){${rules}}`;
  const head = [plainElement('style', [style]), ...(sheet.defs.length > 0 ? [defsOf(sheet.defs)] : [])];
  // After what the drawing defines, which the camera of the walkthrough leaves out too.
  const first = drawing.children.findIndex((child) => !isElement(child) || !(child.name === 'metadata' || (child.name === 'rect' && hasClass(child, 'oak-bg'))));
  drawing.children.splice(first < 0 ? drawing.children.length : first, 0, ...head);
  const out = writeMarkup(root);
  return hasPackets ? withOwnSymbols(svgWithIconSymbols(out, out), icons) : out;
}
