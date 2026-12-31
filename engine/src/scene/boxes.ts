import { addStyle, attributeOf, classesOf, defsOf, elementsIn, hasClass, isElement, readMarkup, setAttribute, setClasses, wrapChildren, type MarkupElement } from '../motion/markup.js';
import { gradientStart } from '../render/body-paint.js';
import { center, r } from '../render/geometry.js';
import { gradientOf } from '../render/gradient.js';
import { CONTENT_PANEL } from '../render/nodes/content.js';
import { CONTENT_TEXT } from '../render/nodes/content-text.js';
import { ROW_TEXT } from '../render/nodes/endpoints.js';
import { inkColor } from '../render/text-style.js';
import { HEX_COLOR, PALETTE, cssColor, isSeeThrough, tint } from '../specs/color.js';
import { SHADOW_PROPERTIES, castMoving } from './cast.js';
import { roundestCorner } from './corners.js';
import { dashMove } from './dashes.js';
import { addFilters } from './filters.js';
import { Ground } from './ground.js';
import { pointsBetween } from './join.js';
import { paintMark } from './marks.js';
import type { Move, Moves } from './moves.js';
import { bodyParts, childWith, dressLayer, drawnIn, insetOf, isBody, textsIn, type BodyParts } from './parts.js';
import { isPlace } from './places.js';
import type { Sheet } from './sheet.js';
import { inLayer, type SceneProperty, type ScenePiece, type SceneValue } from './types.js';
import { INNER_LOOKS, OVER_DARK, OVER_LIGHT, THIN_IN_PRINT, bandInPrint, thinInPrint, usualLook } from './usual-look.js';

/*
 * What moves in a box, a zone or a free shape. From the outside: the group of today, which the presets use; `oak-own`, which moves,
 * grows and fades; the shadow; `oak-spin`, which turns; the fixed turn, and the drawing. Each layer is there only when it is used.
 */

const px = (value: SceneValue): string => `${String(value)}px`;
export const declares =
  (property: string, unit = '') =>
  (value: SceneValue): string =>
    `${property}:${String(value)}${unit}`;

const isShadow = (child: MarkupElement): boolean => classesOf(child).some((name) => name === 'oak-cast' || name === 'oak-cast-out');
const originOf = ({ box }: ScenePiece): string => {
  const c = center(box);
  return `transform-origin:${r(c.x)}px ${r(c.y)}px`;
};

/** `sideways` and `down` change in the same moments and in the same way, so one declaration moves both. */
const areTogether = (sideways: Move, down: Move): boolean =>
  sideways.totalMs === down.totalMs &&
  sideways.always === down.always &&
  sideways.points.length === down.points.length &&
  sideways.points.every(({ atMs, ease }, i) => down.points[i]?.atMs === atMs && (i === 0 || String(down.points[i]?.ease) === String(ease)));

const fine = (size: number): number => Math.round(size * 1e4) / 1e4 || 0;

/** The three sizes end in one declaration; without a size for a side it is the one of always. */
export function scaleMove(moves: Moves): Move | undefined {
  const [scale, across, down] = [moves.get('scale'), moves.get('scaleX'), moves.get('scaleY')];
  if (!across && !down) return scale;
  return pointsBetween([scale, across, down], [1, 1, 1], (seen) => {
    const [both = 1, x = 1, y = 1] = seen.map(Number);
    return `${fine(both * x)} ${fine(both * y)}`;
  });
}

function moveOwn(sheet: Sheet, piece: ScenePiece, moves: Moves, group: MarkupElement): MarkupElement {
  const [x, y, scale, opacity] = [moves.get('x'), moves.get('y'), scaleMove(moves), moves.get('opacity')];
  const known = childWith(group, 'oak-own');
  if (!x && !y && !scale && !opacity) return known ?? group;
  const own = known ?? wrapChildren(group, 'oak-own');
  sheet.play([own], opacity, declares('opacity'));
  if (scale) addStyle(own, originOf(piece));
  sheet.play([own], scale, declares('scale'));
  if (x && y && areTogether(x, y)) {
    sheet.run([own], { points: x.points.map(({ atMs, value, ease }, i) => ({ atMs, ease, value: `translate:${px(value)} ${px(y.points[i]?.value ?? 0)}` })), totalMs: x.totalMs }, x.always);
    return own;
  }
  sheet.play([own], x, (value) => `translate:${px(value)} 0`);
  sheet.play([x && y ? wrapChildren(group, 'oak-own') : own], y, (value) => `translate:0 ${px(value)}`);
  return own;
}

/** The body has a `fill` that hides what is under it, all the time. */
const isOpaque = ({ role, rest }: ScenePiece, moves: Moves, group: MarkupElement, { fill }: BodyParts): boolean =>
  fill.length > 0 && !(['fill', 'fillTo'] as const).some((key) => isSeeThrough(rest[key]) || moves.get(key)?.points.some(({ value }) => isSeeThrough(value))) && (role === 'shape' ? hasClass(group, 'sh-fill') : rest.fill !== 'none' && !fill.some((el) => hasClass(el, 'sm-comp')));

const stopColor = (value: SceneValue): string => `stop-color:${cssColor(String(value))}`;

/** Paints a body with two colours that may change. */
function paintGradient(sheet: Sheet, { rest, look }: ScenePiece, moves: Moves, bodies: readonly MarkupElement[], group: MarkupElement): void {
  const [fill, fillTo] = [moves.get('fill'), moves.get('fillTo')];
  const from = gradientStart(String(rest.fill ?? 'var(--surface)'));
  const end = ([start, to]: readonly (SceneValue | undefined)[]): string => gradientStart(String(to || (start ?? from)));
  const { def } = gradientOf(from, end([rest.fill, rest.fillTo]), typeof look.fillAngle === 'number' ? look.fillAngle : undefined);
  const [gradient] = readMarkup(def).children.filter(isElement);
  if (!gradient) return;
  const id = sheet.newId();
  setAttribute(gradient, 'id', id);
  const [first, last] = gradient.children.filter(isElement);
  if (first) sheet.play([first], fill, (value) => stopColor(gradientStart(String(value))));
  if (last) sheet.play([last], pointsBetween([fill, fillTo], [rest.fill, rest.fillTo], end), stopColor);
  // In its box, whose colours over a light one are those of the light theme.
  group.children.push(defsOf([gradient]));
  for (const el of bodies) addStyle(el, `fill:url(#${id})`);
}

/** Moves a value of the border. The lines and the solids inside the figure have their own one until it changes; `mark` is the class of those that have the one of the file. */
function playBorder(sheet: Sheet, borders: readonly MarkupElement[], move: Move | undefined, [property, mark]: readonly ['stroke' | 'weight', string], rest: SceneValue | undefined): void {
  const groups = new Map<SceneValue | undefined, MarkupElement[]>();
  for (const el of borders) {
    const usual = isBody(el) || hasClass(el, mark) ? undefined : usualLook(INNER_LOOKS, classesOf(el))?.[property];
    const own = property === 'weight' && !hasClass(el, mark) && THIN_IN_PRINT.some((name) => hasClass(el, name)) ? thinInPrint(usual ?? rest) : usual;
    groups.set(own, [...(groups.get(own) ?? []), el]);
  }
  const name = property === 'weight' ? 'stroke-width' : property;
  for (const [own, els] of groups) {
    const seen = (value: SceneValue): string => `${name}:${cssColor(String(value === rest ? (own ?? value) : value))}`;
    if (move && property === 'weight') for (const el of els) addStyle(el, seen(rest ?? 0));
    sheet.play(els, move, seen);
  }
}

function paintBody(sheet: Sheet, piece: ScenePiece, moves: Moves, body: BodyParts, group: MarkupElement): void {
  const { rest, look } = piece;
  if (moves.has('fillTo') || (moves.has('fill') && rest.fillTo)) paintGradient(sheet, piece, moves, body.fill, group);
  else sheet.play(body.fill, moves.get('fill'), (value) => `fill:${value === rest.fill && look.fill === undefined ? bandInPrint(String(value)) : cssColor(String(value))}`);
  playBorder(sheet, body.stroke, moves.get('stroke'), ['stroke', 'oak-bs'], rest.stroke);
}

/** The width and the line of a border. Only the outline of a free shape has dashes. A width that the box has already is written where a rule cannot stop it from moving. */
function drawBorder(sheet: Sheet, piece: ScenePiece, moves: Moves, borders: readonly MarkupElement[], casts: readonly MarkupElement[]): void {
  const weight = moves.get('weight');
  if (weight) {
    playBorder(sheet, borders.filter((el) => !hasClass(el, 'sh-detail')), weight, ['weight', 'oak-bw'], piece.rest.weight);
    for (const el of borders) if (hasClass(el, 'oak-bw')) setClasses(el, classesOf(el).filter((name) => name !== 'oak-bw'));
    sheet.play(casts, weight, declares('stroke-width'));
  }
  // The dashes of a zone are the ones of its kind, whatever its width is.
  if (piece.role !== 'zone') sheet.play(piece.role === 'shape' ? borders.filter(isBody) : borders, dashMove(piece, moves), String);
}

const BAND_TEXTS: readonly string[] = ['er-title', 'er-phys', 'cls-name', 'cls-stereo'];

/** What has the colours of the light theme while its box is light; only in a dark theme, where the others are not those. */
const GROUND = 'oak-ground';
export const GROUND_RULE = `.${GROUND}:not(.oak-theme-dark *){animation:none!important}`;
const groundColors = (isLight: boolean): string => Object.entries(OVER_LIGHT).map(([name, [overLight, usual]]) => `${name}:${isLight ? overLight : usual}`).join(';');

/** Gives whether something of the ground moves. */
function moveGround(sheet: Sheet, group: MarkupElement, move: Move | undefined): boolean {
  if (move) sheet.play([wrapChildren(group, GROUND)], move, String);
  return move !== undefined;
}

/** The path of an endpoint: the ink of the theme until its row has another colour. */
function rowInk({ rest }: ScenePiece, ground: Ground, [ink, fill, fillTo]: readonly (SceneValue | undefined)[]): string {
  if (ink !== undefined && ink !== rest.textColor) return String(ink);
  return ground.inPages(fill, fillTo, (...seen) => inkColor(ground.ink(...seen)));
}

/** Seen or hidden, when it is not the same in a light page and in a dark one. */
const seenInTheme = (light: string): string => (light === '1' ? 'calc(100% - var(--oak-dark, 0%))' : 'var(--oak-dark, 0%)');

/** The texts, the icons and the rest of what has to be read over the background. */
function paintOver(sheet: Sheet, piece: ScenePiece, moves: Moves, group: MarkupElement, ground: Ground): boolean {
  const { rest, band } = piece;
  const over = (value: (fill: SceneValue | undefined, fillTo: SceneValue | undefined) => string): Move | undefined =>
    pointsBetween([moves.get('fill'), moves.get('fillTo')], [rest.fill, rest.fillTo], ([fill, fillTo]) => value(fill, fillTo));
  for (const el of textsIn(group)) {
    if (hasClass(el, CONTENT_TEXT)) continue;
    if (hasClass(el, ROW_TEXT)) {
      sheet.play([el], pointsBetween([moves.get('textColor'), moves.get('fill'), moves.get('fillTo')], [rest.textColor, rest.fill, rest.fillTo], (seen) => rowInk(piece, ground, seen)), declares('fill'));
      continue;
    }
    if (band && !BAND_TEXTS.some((name) => hasClass(el, name))) continue;
    const color = pointsBetween([moves.get('textColor'), moves.get('fill'), moves.get('fillTo')], [rest.textColor, rest.fill, rest.fillTo], ([ink, fill, fillTo]) => ground.textOf(el, ink, fill, fillTo));
    sheet.play([el], color, declares('fill'));
  }
  const panels = [...drawnIn(group)].filter((el) => hasClass(el, CONTENT_PANEL));
  const isPanelSeen = attributeOf(panels[0] ?? group, 'opacity') !== '0';
  sheet.play(panels, over((fill, fillTo) => (fill === rest.fill && fillTo === rest.fillTo ? String(Number(isPanelSeen)) : ground.inPages(fill, fillTo, (from, to) => String(Number(Boolean(to) || ground.ink(from, to) === 'light')), seenInTheme))), declares('opacity'));
  for (const el of drawnIn(group)) {
    const [, look] = Object.entries(OVER_DARK).find(([name]) => hasClass(el, name)) ?? [];
    if (!look || attributeOf(el, 'style')) continue;
    const [property, overDark, usual] = look;
    sheet.play([el], over((fill, fillTo) => ground.inPages(fill, fillTo, (...seen) => (ground.ink(...seen) === 'light' ? overDark : usual))), declares(property));
  }
  return moveGround(sheet, group, over((fill, fillTo) => groundColors(ground.inkInDark(fill, fillTo) === 'dark')));
}

/** The soft colour under a free shape of this colour. */
function softOf(color: string): string {
  if (HEX_COLOR.test(color)) return tint(color, 0.86);
  const mixed = /^color-mix\(in srgb, (\S+) ([\d.]+%), (\S+)\)$/.exec(color);
  if (mixed) return `color-mix(in srgb, ${softOf(mixed[1] ?? '')} ${mixed[2] ?? ''}, ${softOf(mixed[3] ?? '')})`;
  return color === 'var(--blue)' ? 'var(--zone-gcp)' : color.replace(/^var\((--c-\w+)\)$/, 'var($1-soft)');
}

/** A free shape with a colour of the palette has the one of the theme, and what moves has it as a number. */
const NAMED_COLORS: ReadonlyMap<string, string> = new Map(Object.entries(PALETTE).map(([name, hex]) => [hex, `var(--c-${name})`]));

/** The colour that a free shape shows for a value of its `color`. */
export const shapeColor = ({ tones }: Sheet, { rest }: ScenePiece, value: SceneValue | undefined): string =>
  (value === rest.color ? undefined : tones.has(String(value)) ? tones.inRules(String(value)) : NAMED_COLORS.get(String(value))) ?? String(value);

/** All that a free shape paints comes from its `--sh`: it takes the colour of its group, which does change little by little. Gives whether something of its ground moves. */
export function paintShape(sheet: Sheet, piece: ScenePiece, moves: Moves, group: MarkupElement): boolean {
  const { rest } = piece;
  const color = moves.get('color');
  if (!color) return false;
  const seen = (value: SceneValue | undefined): string => shapeColor(sheet, piece, value);
  const soft = (value: SceneValue): string => (value !== rest.color && sheet.tones.has(String(value)) ? sheet.tones.softOf(String(value)) : softOf(seen(value)));
  addStyle(group, `--sh:currentColor;color:${String(rest.color)}`);
  sheet.play([group], color, (value) => `color:${seen(value)}`);
  const isFilled = hasClass(group, 'sh-fill');
  sheet.play([...drawnIn(group)].filter((el) => hasClass(el, 'sh-shade') || (isFilled && hasClass(el, 'sh-body'))), color, (value) => `fill:${soft(value)}`);
  // The soft colour of one that is not of the theme is light in every theme.
  return isFilled && moveGround(sheet, group, pointsBetween([color], [rest.color], ([value]) => groundColors(HEX_COLOR.test(seen(value)))));
}

/** The band of the title follows the corners of its table: a table cuts it. Gives that table. It keeps its own size, which is the one of its gradient. */
function roundBand(sheet: Sheet, { box }: ScenePiece, band: MarkupElement, corner: string): MarkupElement[] {
  const bottom = band.name === 'path' ? Number(/^M[\d.-]+ ([\d.-]+)/.exec(attributeOf(band, 'd') ?? '')?.[1]) : Number(attributeOf(band, 'y')) + Number(attributeOf(band, 'height'));
  if (!Number.isFinite(bottom)) return [];
  const id = sheet.newId();
  const place = `x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}"`;
  const table = readMarkup(`<clipPath id="${id}"><rect ${place} height="${r(box.height)}" rx="${corner}"/></clipPath>`);
  sheet.defs.push(...table.children.filter(isElement));
  const classes = attributeOf(band, 'class') ?? '';
  const style = attributeOf(band, 'style');
  band.name = 'rect';
  band.open = `<rect class="${classes}" ${place} height="${r(bottom - box.y)}" clip-path="url(#${id})"/>`;
  band.close = '';
  if (style) addStyle(band, style);
  return [...elementsIn(table)].filter(({ name }) => name === 'rect');
}

/** Rounds what follows its corners, never more than the still drawing does. */
function roundCorners(sheet: Sheet, piece: ScenePiece, moves: Moves, { corners, inner, bands }: BodyParts, shadows: readonly MarkupElement[], group: MarkupElement): void {
  const radius = moves.get('radius');
  const [body] = corners;
  if (!radius || !body) return;
  const most = r(roundestCorner(group, body));
  const seen = (value: SceneValue): number => Math.min(Number(value), most);
  const tables = bands.flatMap((band) => roundBand(sheet, piece, band, String(piece.rest.radius ?? 0)));
  const copies = shadows.flatMap((shadow) => [...drawnIn(shadow)]).filter((el) => insetOf(el, body) === 0);
  sheet.play([...corners, ...tables, ...copies], radius, (value) => `rx:${px(seen(value))}`);
  for (const el of inner) {
    const inset = Math.max(...corners.flatMap((outline) => insetOf(el, outline) ?? []));
    sheet.play([el], radius, (value) => `rx:${px(Math.max(0, seen(value) - inset))}`);
  }
}

const uses = (moves: Moves, properties: readonly SceneProperty[]): boolean => properties.some((property) => moves.has(property));

/** A zone has no shadow of a scene nor texts that follow its colour: it moves, turns, and changes its inside, its border and its light. */
function moveZone(sheet: Sheet, piece: ScenePiece, moves: Moves, group: MarkupElement, own: MarkupElement): false {
  const body = bodyParts(group);
  const turn = moves.get('rotate');
  if (turn) {
    const spun = wrapChildren(own, 'oak-spin');
    addStyle(spun, originOf(piece));
    sheet.play([spun], turn, declares('rotate', 'deg'));
  }
  paintBody(sheet, piece, moves, body, group);
  drawBorder(sheet, piece, moves, body.stroke, []);
  addFilters(sheet, piece, moves, own);
  return false;
}

/** `type`: the one of the diagram. Gives whether `GROUND_RULE` has something to do. */
export function moveBox(sheet: Sheet, seen: ScenePiece, moves: Moves, group: MarkupElement, type: string | undefined): boolean {
  const own = dressLayer(moveOwn(sheet, seen, moves, group));
  const piece = inLayer(seen);
  if (piece.role === 'zone') return moveZone(sheet, piece, moves, group, own);
  const body = bodyParts(group);
  const ground = new Ground(piece, group, body, type, sheet.tones);
  const shadow = own.children.filter(isElement).find((child) => classesOf(child).some((name) => name.startsWith('oak-shadow-'))) ?? own;
  const still = childWith(shadow, 'oak-cast');
  const casts = uses(moves, SHADOW_PROPERTIES) ? castMoving(sheet, piece, moves, shadow, isOpaque(piece, moves, group, body)) : [];
  const turn = moves.get('rotate');
  if (turn) {
    const copies = casts.length > 0 || !still ? casts : [wrapChildren(still, 'oak-spin', (child) => child.name === 'defs' || hasClass(child, 'oak-cast-room'))];
    const spun = [wrapChildren(shadow, 'oak-spin', isShadow), ...copies];
    for (const el of spun) addStyle(el, originOf(piece));
    sheet.play(spun, turn, declares('rotate', 'deg'));
  }
  const bodies: BodyParts = piece.role === 'shape' ? { ...body, stroke: [...drawnIn(group)].filter((el) => hasClass(el, 'sh-body') || hasClass(el, 'sh-detail')), bands: [...drawnIn(group)].filter((el) => hasClass(el, 'sh-band')) } : body;
  const isMark = piece.ref.in === 'node' && isPlace(piece.ref.id);
  if (isMark) {
    paintMark(sheet, piece, moves, group);
    playBorder(sheet, bodies.stroke, moves.get('stroke'), ['stroke', 'oak-bs'], piece.rest.stroke);
  } else if (piece.role === 'node') paintBody(sheet, piece, moves, bodies, group);
  drawBorder(sheet, piece, moves, bodies.stroke, casts);
  roundCorners(sheet, piece, moves, bodies, casts.length > 0 || !still ? casts : [still], group);
  // The last one, so all that is drawn goes in its ground.
  const groundMoves = isMark ? false : piece.role === 'node' ? paintOver(sheet, piece, moves, group, ground) : paintShape(sheet, piece, moves, group);
  addFilters(sheet, piece, moves, own);
  return groundMoves;
}
