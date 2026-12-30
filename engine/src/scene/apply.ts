import { attributeOf, defsOf, hasClass, isElement, plainElement, readMarkup, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { withOwnSymbols } from '../model/icons/own-svg.js';
import { Tones } from '../render/palette.js';
import { svgWithIconSymbols } from '../svg.js';
import { GROUND_RULE, moveBox } from './boxes.js';
import { drawContents } from './content/draw.js';
import { Heads, moveLife, moveLine } from './lines.js';
import { movesOf } from './moves.js';
import { addPackets } from './packets.js';
import { Parts } from './parts.js';
import { Sheet } from './sheet.js';
import { addShine } from './shine.js';
import { addCamera } from './shot.js';
import { addRipples } from './ripples.js';
import { addTags } from './tags.js';
import { addSparks } from './sparks.js';
import type { Scene, SceneOwnDefinitions } from './types.js';
import { PRINT_RULE } from './usual-look.js';

export interface SceneDrawing {
  /** The own icons of the file, which its packets may have. */
  icons?: SceneOwnDefinitions['icons'];
  /** The colours of the packages of the file, which are others in a dark page. */
  palette?: SceneOwnDefinitions['palette'];
  /** How the names of its rules and of its definitions start: other drawings of the same page have theirs. */
  prefix?: string;
  /** The animations that a preset plays in a connection, which go in the same list as those of the scene. */
  written?: (index: number) => { line?: string; layer?: string };
}

const PREFIX = 'oaks';
const STILL = '.oak-packets{pointer-events:none}@media print{.oak-packets{display:none}}';
const OVER = ':is(.oak-cards,.oak-sparks,.oak-trip-tags){pointer-events:none}@media print{.oak-cards,.oak-sparks,.oak-trip-tags{display:none}}';

const ON_PIECES = '.oak-ripples,.oak-shine{pointer-events:none}@media print{.oak-ripples,.oak-shine{display:none}}';

/** Where what is seen starts, after the backdrop and these elements. */
function firstDrawn(drawing: MarkupElement, outside: readonly string[] = ['metadata', 'style', 'defs']): number {
  const first = drawing.children.findIndex((child) => !isElement(child) || !(outside.includes(child.name) || (child.name === 'rect' && hasClass(child, 'oak-bg'))));
  return first < 0 ? drawing.children.length : first;
}

/** The drawing with all that moves in it: layers, packets, rules and definitions. The same text for a scene where nothing does. */
export function applyScene(svg: string, scene: Scene, { icons, palette, prefix = PREFIX, written = () => ({}) }: SceneDrawing = {}): string {
  const root = readMarkup(svg);
  const drawing = root.children.filter(isElement).find(({ name }) => name === 'svg');
  if (!drawing) return svg;
  const sheet = new Sheet(scene.loop, prefix, new Tones(palette));
  const parts = new Parts(drawing);
  const heads = new Heads(drawing);
  const moves = movesOf(scene);
  const type = attributeOf(drawing, 'data-oak');
  let hasGrounds = false;
  addPackets(sheet, parts, scene, moves, icons);
  addTags(parts, scene);
  drawContents(sheet, parts, scene);
  for (const piece of scene.pieces) {
    const own = moves.get(piece.index);
    if (!own || own.size === 0) continue;
    if (piece.ref.in === 'edge') {
      const line = parts.line(piece.ref.index);
      if (line) moveLine(sheet, heads, piece, own, line, written(piece.ref.index));
      continue;
    }
    moveLife(sheet, parts, piece, own);
    const group = parts.box(piece.ref.in, piece.ref.id);
    if (!group) continue;
    if (piece.role === 'arrow') moveLine(sheet, heads, piece, own, { group, labels: [] }, {});
    else if (moveBox(sheet, piece, own, group, type)) hasGrounds = true;
  }
  addSparks(sheet, drawing, scene.bursts ?? [], scene.totalMs);
  const byIndex = new Map(scene.pieces.map((piece) => [piece.index, piece]));
  for (const burst of scene.bursts ?? []) {
    const piece = burst.piece === undefined ? undefined : byIndex.get(burst.piece);
    if (!piece) continue;
    const group = piece.ref.in === 'edge' || piece.role === 'arrow' ? undefined : parts.box(piece.ref.in, piece.ref.id);
    // A shine and the rings go with the figures of the box, inside the layer of its look.
    const inside = group && piece.base ? { ...burst, box: piece.base } : burst;
    if (group && burst.shine) addShine(sheet, piece, group, inside, scene.totalMs);
    addRipples(sheet, drawing, piece, group, inside, scene.totalMs);
  }
  if (scene.camera) addCamera(sheet, drawing, firstDrawn(drawing), scene.camera, scene.totalMs);
  const { tones } = sheet;
  const rules = tones.inRules(sheet.rules.write());
  if (rules === '') return scene.tags ? writeMarkup(root) : svg;
  const calm = tones.inRules(sheet.writeCalm());
  const hasPackets = scene.trips.length > 0 || scene.cargo.length > 0;
  const hasOver = scene.bursts !== undefined || scene.trips.some(({ card, tags }) => card !== undefined || tags !== undefined);
  const style = `${hasPackets ? STILL : ''}${hasOver ? OVER : ''}${scene.bursts?.some(({ piece }) => piece !== undefined) ? ON_PIECES : ''}${hasGrounds ? GROUND_RULE : ''}${rules.includes('var(--oak-') ? PRINT_RULE : ''}@media (prefers-reduced-motion: no-preference){${rules}}${calm && `@media (prefers-reduced-motion: reduce){${calm}}`}`;
  const head = [plainElement('style', [style]), ...(sheet.defs.length > 0 ? [defsOf(sheet.defs)] : [])];
  // After what the drawing defines, which the camera of the walkthrough leaves out too.
  drawing.children.splice(firstDrawn(drawing, ['metadata']), 0, ...head);
  const out = tones.inDrawing(writeMarkup(root));
  return hasPackets ? withOwnSymbols(svgWithIconSymbols(out, out), icons) : out;
}
