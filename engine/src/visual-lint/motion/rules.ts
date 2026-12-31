import type { Box } from '../../render/geometry.js';
import { captioned } from '../../motion/captions.js';
import { MOTION_TIMING } from '../../motion/timeline.js';
import { Playback } from '../../player/playback.js';
import { cameraAt } from '../../scene/camera.js';
import { pointsAt } from '../../scene/content/data.js';
import type { Scene, ScenePiece } from '../../scene/types.js';
import type { Check, Fault } from '../check.js';
import { contrast, faded, over, type Rgba } from '../color.js';
import { boxGap, contains, regionArea, regionOfBox, type Region } from '../geometry.js';
import type { NodeItem, Snapshot } from '../types.js';
import { Budget, coveredSpans, endOf, joined, lengthOfSpans, placeAt, startOf, touches, without, worstOf, type Mover, type Shape, type Span } from './contact.js';
import { causesOf, waitFault } from './events.js';
import { FLASHES_MAX, flashesOf, type Sample } from './flashes.js';
import type { Packet, Round } from './rounds.js';
import { center } from '../../geometry-rotation.js';

/** A round with what the rules of time read of it. */
export interface Played {
  round: Round;
  packets: readonly Packet[];
  colours: ReadonlyMap<string, Rgba>;
  /** Who sees it can stop it. */
  hasControls: boolean;
}

/** Tells a fault at an instant of the round, with its place in the file. */
function tell(check: Check, atMs: number, path: readonly (string | number)[] | undefined, fault: Fault): void {
  const { context } = check.snapshot;
  const before = context.timeMs;
  context.timeMs = Math.round(atMs);
  check.fail(fault);
  context.timeMs = before;
  const told = check.findings.at(-1);
  // The step is where a person changes it; the lines and the boxes come after.
  if (told && path) told.paths = [path, ...told.paths];
}

const spanOf = (from: number, to: number): { fromMs: number; toMs: number } => ({ fromMs: from, toMs: to });

/** Work of one drawing: a pair of straight runs is one. */
const WORK = 600_000;

/** Something that stays where it is during the whole life of a packet. */
const stillAs = (packet: Mover, box: Box): Mover => ({ shapes: [{ box }], keys: [{ t: startOf(packet), x: 0, y: 0 }, { t: endOf(packet), x: 0, y: 0 }] });

const wayBox = ({ keys, shapes }: Mover): Box => {
  const [xs, ys] = [keys.map((k) => k.x), keys.map((k) => k.y)];
  const reach = Math.max(...shapes.map((s) => ('disc' in s ? s.disc : Math.max(-s.box.x, -s.box.y, s.box.x + s.box.width, s.box.y + s.box.height))));
  const [x, y] = [Math.min(...xs) - reach, Math.min(...ys) - reach];
  return { x, y, width: Math.max(...xs) + reach - x, height: Math.max(...ys) + reach - y };
};

const areaOfShape = (shape: Shape): number => ('disc' in shape ? Math.PI * shape.disc ** 2 : shape.box.width * shape.box.height);
const areaOf = ({ shapes }: Mover): number => shapes.reduce((sum, s) => sum + areaOfShape(s), 0);

/** The pieces of the scene by the id of their box in the snapshot. */
const piecesByNode = (scene: Scene): ReadonlyMap<string, ScenePiece> => new Map(scene.pieces.flatMap((p) => (p.ref.in === 'node' ? [[`node:${p.ref.id}`, p] as const] : [])));

/** How much a piece is seen at an instant, with what its steps do to it. */
function opacityAt(scene: Scene, piece: ScenePiece | undefined, atMs: number): number {
  const track = piece && scene.tracks.find((t) => t.piece === piece.index && t.property === 'opacity');
  const value = track ? pointsAt(track.points, atMs) : piece?.rest.opacity;
  return typeof value === 'number' ? value : 1;
}

/** A piece that is somewhere else at an instant is not in the way there. */
const isAtHome = (scene: Scene, piece: ScenePiece | undefined, atMs: number): boolean =>
  piece === undefined ||
  scene.tracks.every((t) => {
    if (t.piece !== piece.index || (t.property !== 'x' && t.property !== 'y')) return true;
    const value = pointsAt(t.points, atMs);
    return typeof value !== 'number' || Math.abs(value) < 1;
  });

/** The packets that differ in something: many of the same action go through the same places. */
function kindsOf(packets: readonly Packet[]): Packet[] {
  const seen = new Set<string>();
  return packets.filter((p) => {
    const key = JSON.stringify([p.name, p.routes, p.path, p.isCargo]);
    return !seen.has(key) && seen.add(key);
  });
}

/** While a packet comes out of a piece, passes under it or gets into it: that is how it leaves and arrives. */
const hiddenByOwn = (packet: Packet, check: Check): Span[] => joined([...packet.own].flatMap((id) => {
  const node = check.nodes.get(id);
  return node ? touches(packet, stillAs(packet, node.box)) : [];
}));

const obstaclesOf = (packet: Packet, { nodes }: Snapshot): NodeItem[] => {
  const room = wayBox(packet);
  return nodes.filter((n) => n.kind === 'node' && !packet.own.has(n.id) && boxGap(room, n.box) === 0);
};

const saysSomething = ({ packet: { label, icon } }: Packet): boolean => label !== undefined || icon !== undefined;

/** The part of a packet that has to be covered to lose something of it. */
const COVERED = 0.15;

export function animationCollision(check: Check, { round: { scene }, packets }: Played): void {
  if (!scene || packets.length === 0) return check.na();
  const { snapshot } = check;
  const budget = new Budget(WORK);
  const byNode = piecesByNode(scene);
  let [looked, failed] = [0, 0];
  for (const packet of kindsOf(packets)) {
    const nodes = obstaclesOf(packet, snapshot);
    looked += nodes.length;
    for (const node of nodes) {
      const still = stillAs(packet, node.box);
      const piece = byNode.get(node.id);
      const hits = touches(packet, still, budget)
        .map((span) => ({ span, worst: worstOf(packet, still, span, node.body) }))
        .filter(({ worst }) => worst.area / areaOf(packet) > COVERED && (packet.isCargo || (opacityAt(scene, piece, worst.t) > 0.5 && isAtHome(scene, piece, worst.t))))
        .sort((a, b) => b.worst.area - a.worst.area || a.worst.t - b.worst.t);
      const [hit] = hits;
      if (!hit) continue;
      failed++;
      const share = hit.worst.area / areaOf(packet);
      tell(check, hit.worst.t, packet.path, {
        severity: 'high',
        on: [...packet.routes, node.id],
        anchor: packet.name,
        measurement: { value: hit.span[1] - hit.span[0], unit: 'ms', operator: '<=', threshold: 0, ...spanOf(...hit.span), area: check.px(check.px(hit.worst.area)), share, packet: packet.name },
        at: placeAt(packet, hit.worst.t),
        say: (t) => t.packetOnNode(packet.name, node.name, hit.span[1] - hit.span[0], share),
        suggestions: [{ kind: 'reroute' }],
      });
    }
  }
  // Two packets: only the one below loses something, and a row of the same one is a flow.
  const busy = new Map<Packet, Span[]>();
  const worst = new Map<string, { under: Packet; top: Packet; span: Span; t: number; area: number; share: number }>();
  const travelling = packets.filter((p) => !p.isCargo);
  const sorted = [...travelling].sort((a, b) => startOf(a) - startOf(b) || a.order - b.order);
  sorted.forEach((a, i) => {
    for (let k = i + 1; k < sorted.length; k++) {
      const b = sorted[k];
      if (!b || startOf(b) >= endOf(a) || budget.isOver) break;
      const [under, top] = a.order < b.order ? [a, b] : [b, a];
      if (!saysSomething(under) || (under.name === top.name && under.packet.color === top.packet.color)) continue;
      looked++;
      const met = touches(under, top, budget);
      if (met.length === 0) continue;
      const own = [under, top].flatMap((p) => {
        const known = busy.get(p) ?? hiddenByOwn(p, check);
        busy.set(p, known);
        return known;
      });
      for (const span of without(met, own)) {
        const { t, area } = worstOf(under, top, span);
        const share = area / areaOf(under);
        if (share <= COVERED) continue;
        const key = JSON.stringify([under.name, under.routes, top.name, top.routes]);
        if ((worst.get(key)?.area ?? 0) < area) worst.set(key, { under, top, span, t, area, share });
      }
    }
  });
  for (const { under, top, span, t: at, area, share } of worst.values()) {
    failed++;
    const lasts = span[1] - span[0];
    tell(check, at, top.path, {
      severity: 'high',
      on: [...under.routes, ...top.routes],
      anchor: `${under.name}/${top.name}`,
      measurement: { value: lasts, unit: 'ms', operator: '<=', threshold: 0, ...spanOf(...span), area: check.px(check.px(area)), share, packet: under.name, other: top.name },
      at: placeAt(under, at),
      say: (t) => t.packetsMeet(top.name, under.name, lasts, share),
      suggestions: [{ kind: 'delay', candidate: Math.ceil(lasts) }],
    });
  }
  if (budget.isOver) check.unknown(check.texts.motionBudget);
  check.pass(Math.max(1, looked) - failed);
}

/* ---------- Reading ---------- */

const ORIENT_MS = 250;
/** How fast a person reads is not known better than this: a text that lacks less is left alone. */
const READING_MARGIN = 0.1;
/** What a person needs to read a text once, in milliseconds: three words or fifteen letters each second. */
export function readingMs(text: string): number {
  const words = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  // A letter with its accent, or an emoji of several parts, is one.
  const letters = text.match(/(?:\P{M}\p{M}*(?:\u200d\P{M}\p{M}*)*)/gu)?.filter((one) => one.trim() !== '').length ?? 0;
  return ORIENT_MS + 1000 * Math.max(0.8, words / 3, letters / 15);
}

interface Message {
  text: string;
  shown: Span;
  path: readonly (string | number)[];
  on: string[];
}

/** The texts that come and go. The card of a packet is not one: it is data, which is looked at with the round stopped. */
function messagesOf({ timeline, scene, path, scenario }: Round): Message[] {
  if (!timeline) return [];
  const { totalMs, loop } = timeline;
  const captions = captioned(timeline).map(({ index, step: { startMs, holdMs }, label }): Message => {
    const endMs = startMs + holdMs;
    // Half of the time that it takes to come in, and to go away.
    const fadeMs = Math.min(MOTION_TIMING.revealMs, holdMs) / 4;
    const [isFirst, isLast] = [startMs <= 0, endMs >= totalMs];
    const stays = isLast && (!loop || isFirst);
    return { text: label, shown: [isFirst ? 0 : startMs + fadeMs, stays ? Infinity : isLast ? totalMs : endMs - fadeMs], path: [...path, ...(scenario?.startsWith('tap:') ? [] : ['steps', index])], on: [label] };
  });
  const written = (scene?.contents ?? []).flatMap(({ piece, slot, frames }) =>
    frames.flatMap((frame, i): Message[] => {
      if (frame.isPassing || !('text' in frame.content) || !frame.content.text.trim()) return [];
      const place = scene?.pieces.find((p) => p.index === piece);
      const id = place && place.ref.in !== 'edge' ? place.ref.id : '';
      const nextMs = frames[i + 1]?.atMs;
      const { text } = frame.content;
      return [{ text, shown: [frame.atMs + (frame.overMs ?? 0) / 2, nextMs ?? (loop ? totalMs : Infinity)], path: place?.path ?? path, on: [`node:${id}`, `${slot}:${text}`] }];
    }),
  );
  return [...captions, ...written];
}

/** Under this, an eye does not follow something from one place to another one. */
const FOLLOWED_MS = 300;

export function motionReadability(check: Check, { round, packets, hasControls }: Played): void {
  const messages = messagesOf(round);
  const fast = kindsOf(packets).filter((p) => !p.isCargo);
  if (messages.length + fast.length === 0) return check.na();
  const canAgain = hasControls || round.isAsked || round.timeline?.loop === true;
  for (const { text, shown, path, on } of messages) {
    const needed = readingMs(text);
    const shownMs = shown[1] - shown[0];
    if (shownMs >= needed * (1 - READING_MARGIN)) {
      check.pass();
      continue;
    }
    tell(check, shown[0], path, {
      severity: canAgain ? 'medium' : 'high',
      on: on.slice(0, 1),
      anchor: on.slice(1).join(),
      measurement: { value: shownMs, unit: 'ms', operator: '>=', threshold: needed, missing: needed - shownMs, ...spanOf(...shown) },
      confidence: 'estimated',
      say: (t) => t.tooBrief(text, shownMs, needed),
      suggestions: [{ kind: 'hold', candidate: Math.ceil((needed - shownMs) / 100) * 100 }],
    });
  }
  for (const packet of fast) {
    const lasts = endOf(packet) - startOf(packet);
    if (lasts >= FOLLOWED_MS - 1e-6 || packet.hasEffect) {
      check.pass();
      continue;
    }
    tell(check, startOf(packet), packet.path, {
      severity: 'medium',
      on: [...packet.routes],
      anchor: `fast:${packet.name}`,
      measurement: { value: lasts, unit: 'ms', operator: '>=', threshold: FOLLOWED_MS },
      say: (t) => t.tooFast(packet.name, lasts, FOLLOWED_MS),
      suggestions: [{ kind: 'slow', candidate: FOLLOWED_MS }],
    });
  }
}

/* ---------- Seeing a packet ---------- */

const HIDDEN_MS = 100;
const HIDDEN_SHARE = 0.1;
const SEEN_CONTRAST = 3;

interface Cover {
  name: string;
  spans: Span[];
}

/** What is painted over the packets and hides them: the other boxes, the texts of other lines with a plate, and the cards of data. */
function coversOf(packet: Packet, check: Check, scene: Scene, most: number): Cover[] {
  const { snapshot } = check;
  const byNode = piecesByNode(scene);
  const covers: Cover[] = obstaclesOf(packet, snapshot).map((node) => ({
    name: check.texts.boxOf(node.name),
    spans: coveredSpans(packet, stillAs(packet, node.box), most).filter(([from, to]) => {
      const mid = (from + to) / 2;
      const piece = byNode.get(node.id);
      return packet.isCargo || (opacityAt(scene, piece, mid) > most && isAtHome(scene, piece, mid));
    }),
  }));
  // In a sequence the packets go over the texts; in the others the texts of the lines go over them.
  if (snapshot.type !== 'sequence') {
    const room = wayBox(packet);
    for (const { mask, owner, id } of snapshot.labels) {
      const [first] = mask ?? [];
      if (!first || (owner !== undefined && packet.routes.includes(owner))) continue;
      const box = boxOfRing(first);
      if (boxGap(room, box) === 0) covers.push({ name: check.texts.labelOf(check.nameOf(id)), spans: coveredSpans(packet, stillAs(packet, box), most) });
    }
  }
  if (packet.isCargo) return covers;
  for (const { card, way } of scene.trips) {
    const end = way.at(-1);
    if (!card || !end) continue;
    const [from, to] = [Math.max(card.openMs, startOf(packet)), Math.min(card.closeMs, endOf(packet))];
    if (from >= to) continue;
    const box = { x: end.x + card.x, y: end.y + card.y, width: card.width, height: card.height };
    covers.push({ name: check.texts.cardOf(card.looks[0]?.look.title ?? packet.name), spans: coveredSpans(packet, { shapes: [{ box }], keys: [{ t: from, x: 0, y: 0 }, { t: to, x: 0, y: 0 }] }, most) });
  }
  return covers;
}

const longestOf = (spans: readonly Span[]): Span | undefined => spans.reduce<Span | undefined>((best, s) => (!best || s[1] - s[0] > best[1] - best[0] ? s : best), undefined);

const boxOfRing = (ring: Region[number]): Box => {
  const [xs, ys] = [ring.map((p) => p.x), ring.map((p) => p.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

/** What is under a packet at an instant: the page, and the frames that it goes through. */
function groundOf(packet: Packet, atMs: number, { paints, nodes, background }: Snapshot): Rgba {
  const at = placeAt(packet, atMs);
  const frames = new Set(nodes.filter((n) => n.kind === 'frame').map((n) => n.id));
  return paints
    .filter((p) => p.owner !== undefined && frames.has(p.owner) && p.region.length > 0 && contains(p.box, { ...at, width: 0, height: 0 }))
    .sort((a, b) => a.z - b.z)
    .reduce((ground, { fill }) => (fill && !('gradient' in fill) ? over(fill, ground) : ground), background);
}

export const colourOf = ({ packet }: Packet): string => packet.color ?? 'var(--accent)';

export function packetVisibility(check: Check, { round: { scene }, packets, colours }: Played): void {
  if (!scene || packets.length === 0) return check.na();
  const { snapshot, limits } = check;
  for (const packet of kindsOf(packets)) {
    let isRight = true;
    const fail = (atMs: number, fault: Omit<Fault, 'severity' | 'on'>): void => {
      isRight = false;
      tell(check, atMs, packet.path, { severity: 'high', on: [...packet.routes], ...fault, anchor: `${packet.name}|${fault.anchor ?? ''}` });
    };
    const [from, to] = [startOf(packet), endOf(packet)];
    const [figure] = packet.shapes;
    const free = without([[from, to]], hiddenByOwn(packet, check));
    const lasts = lengthOfSpans(free);
    if (figure && lasts > 0) {
      const covers = coversOf(packet, check, scene, 1 - limits.packetSeen).map((c) => ({ name: c.name, spans: without(c.spans, without([[-Infinity, Infinity]], free)) })).filter((c) => c.spans.length > 0);
      const hidden = joined(covers.flatMap((c) => c.spans), 1e-3);
      const longest = longestOf(hidden) ?? [0, 0];
      const all = lengthOfSpans(hidden);
      if (longest[1] - longest[0] >= HIDDEN_MS - 1e-3 || all / lasts >= HIDDEN_SHARE) {
        const mid = (longest[0] + longest[1]) / 2;
        const names = covers.filter((c) => c.spans.some(([a, b]) => a < longest[1] && b > longest[0])).map((c) => c.name);
        fail(mid, { anchor: 'hidden', measurement: { value: longest[1] - longest[0], unit: 'ms', operator: '<', threshold: HIDDEN_MS, ...spanOf(...longest), hiddenMs: all, hiddenShare: all / lasts, by: names }, at: placeAt(packet, mid), say: (t) => t.packetHidden(packet.name, names, all), suggestions: [{ kind: 'reroute' }] });
      }
    }
    // In the middle of its longest run outside of its own boxes, which is where it is looked at.
    const seen = longestOf(free) ?? [from, to];
    const middleMs = (seen[0] + seen[1]) / 2;
    const zoom = scene.camera ? cameraAt(scene.camera, middleMs).scale : 1;
    const wide = figure ? ('disc' in figure ? 2 * figure.disc : Math.min(figure.box.width, figure.box.height)) : 0;
    const shown = check.px(wide) * zoom;
    if (shown < limits.packetPx - 1e-6) fail(middleMs, { anchor: 'size', measurement: { value: shown, unit: 'px', operator: '>=', threshold: limits.packetPx }, at: placeAt(packet, middleMs), say: (t) => t.packetSmall(packet.name, shown, limits.packetPx), suggestions: [{ kind: 'grow' }] });
    // One that has a text or an icon is known by them, and their contrast is of the rules of colour.
    const colour = saysSomething(packet) ? undefined : colours.get(colourOf(packet));
    if (colour) {
      const ground = groundOf(packet, middleMs, snapshot);
      const ratio = contrast(over(faded(colour, packet.opacity), ground), ground);
      if (ratio < SEEN_CONTRAST - 1e-6) fail(middleMs, { anchor: 'contrast', measurement: { value: ratio, unit: 'ratio', operator: '>=', threshold: SEEN_CONTRAST }, at: placeAt(packet, middleMs), say: (t) => t.packetPale(packet.name, ratio, SEEN_CONTRAST), suggestions: [{ kind: 'recolor' }] });
    }
    if (isRight) check.pass();
  }
}

/* ---------- Order ---------- */

export function eventSynchronization(check: Check, { round }: Played): void {
  const { dependencies, isMute } = causesOf(round);
  if (dependencies.length === 0 && !isMute) return check.na();
  if (isMute) {
    tell(check, 0, round.path, {
      severity: 'high',
      on: ['drawing'],
      anchor: 'mute',
      measurement: { value: 0, unit: 'packets', operator: '>=', threshold: 1, expected: round.expect ?? null },
      say: (t) => t.noAnswer(String(round.expect)),
    });
  }
  for (const { kind, first, then, firstMs, thenMs, path } of dependencies) {
    const off = waitFault(thenMs - firstMs, { least: 0, most: Infinity }, 1e-6);
    // Marks that are the same instant, but for the error of the sums, are in order.
    if (off === undefined || off === 0) {
      check.pass();
      continue;
    }
    tell(check, thenMs, path, {
      severity: 'high',
      on: ['drawing'],
      anchor: `${kind}:${first}>${then}`,
      measurement: { value: thenMs - firstMs, unit: 'ms', operator: '>=', threshold: 0, firstMs, thenMs, first, then },
      say: (t) => t.tooEarly(then, first, -off, kind),
      suggestions: [{ kind: 'delay', candidate: Math.ceil(-off) }],
    });
  }
}

/* ---------- Controls ---------- */

/** What moves for longer than this next to something to read needs a way to stop it. */
const ALONE_MS = 5000;

/** Stops the round in the real player, lets its clock go on, and looks whether it moved; then it goes on from there. */
function canPause({ timeline }: Round): boolean {
  if (!timeline || timeline.totalMs <= 0) return true;
  const { totalMs } = timeline;
  let now = 0;
  const playback = new Playback({ getAnimations: () => [] }, timeline, { clock: () => now });
  now = totalMs / 4;
  playback.pause();
  const at = playback.now;
  now = totalMs / 2;
  const isStill = !playback.playing && playback.tick() === at;
  playback.play();
  now += totalMs / 8;
  return isStill && Math.abs(playback.now - at - totalMs / 8) < 1;
}

export function motionControls(check: Check, { round, hasControls }: Played): void {
  const { timeline, isEndless, isAsked, path } = round;
  const played = (timeline?.steps.length ?? 0) > 0 ? timeline : undefined;
  const lasts = isEndless || played?.loop ? Infinity : played?.totalMs ?? 0;
  if (lasts <= ALONE_MS) return check.na();
  // What a person starts is in a player, and so is what the editor shows.
  if ((hasControls || isAsked) && canPause(round)) return check.pass();
  tell(check, 0, path, {
    severity: 'high',
    on: ['drawing'],
    measurement: { value: lasts, unit: 'ms', operator: '<=', threshold: ALONE_MS, neverEnds: lasts === Infinity },
    say: (t) => t.noPause(lasts === Infinity ? undefined : lasts),
    suggestions: [{ kind: 'controls' }],
  });
}

/* ---------- Flashes ---------- */

const PAINTS = ['fill', 'color', 'opacity'] as const;

/** What is seen of the body of a piece at each instant where something of it changes, and the start of the next round when it repeats. */
export function paintSeries(piece: ScenePiece, scene: Scene): { t: number; paint: string; opacity: number }[] {
  const key = piece.role === 'node' ? 'fill' : 'color';
  const own = (value: unknown, usual: string): string => (typeof value === 'string' && value !== '' ? value : usual);
  const [restPaint, restOpacity] = [own(piece.rest[key], ''), typeof piece.rest.opacity === 'number' ? piece.rest.opacity : 1];
  const tracks = scene.tracks.filter((t) => t.piece === piece.index && PAINTS.some((p) => p === t.property));
  if (tracks.length > 0) {
    const of = (name: string) => tracks.find((t) => t.property === name)?.points;
    const [paints, opacities] = [of(key), of('opacity')];
    const at = (t: number): { t: number; paint: string; opacity: number } => {
      const opacity = opacities ? pointsAt(opacities, t) : restOpacity;
      return { t, paint: own(paints && pointsAt(paints, t), restPaint), opacity: typeof opacity === 'number' ? opacity : 1 };
    };
    // Just before a change at once there is still the other value.
    const times = [...new Set(tracks.flatMap(({ points }) => points.flatMap(({ atMs, ease }) => (ease === 'jump' ? [Math.max(0, atMs - 0.01), atMs] : [atMs]))))].sort((a, b) => a - b);
    const once = times.map(at);
    return scene.loop ? [...once, ...once.filter(({ t }) => t <= 1000).map((s) => ({ ...s, t: s.t + scene.totalMs }))] : once;
  }
  const loop = scene.loops.find((l) => l.pieces.includes(piece.index) && l.frames.some((f) => key in f || 'opacity' in f));
  if (!loop) return [];
  let [paint, opacity] = [restPaint, restOpacity];
  const turn = loop.frames.map((frame) => {
    paint = own(frame[key], paint);
    opacity = frame.opacity ?? opacity;
    return { t: (frame.at / 100) * loop.periodMs, paint, opacity };
  });
  return Array.from({ length: Math.ceil(2000 / loop.periodMs) + 1 }, (_, i) => turn.map((s) => ({ ...s, t: s.t + i * loop.periodMs }))).flat();
}

export function flashRisk(check: Check, { round: { scene }, colours }: Played): void {
  const { background } = check.snapshot;
  let looked = 0;
  for (const piece of scene?.pieces ?? []) {
    if (!scene || (piece.role !== 'node' && piece.role !== 'shape')) continue;
    const series = paintSeries(piece, scene);
    if (series.length < 2) continue;
    looked++;
    const known = series.flatMap(({ t, paint, opacity }): Sample[] => {
      const colour = colours.get(paint);
      return colour ? [{ t, color: over(faded(colour, opacity), background) }] : [];
    });
    if (known.length < series.length) {
      // Without its colour it could still not be a flash, when it changes too few times.
      const isQuick = series.some(({ t }, i) => i + 2 * FLASHES_MAX + 2 < series.length && (series[i + 2 * FLASHES_MAX + 2]?.t ?? Infinity) - t <= 1000);
      if (isQuick) check.unknown(check.texts.motionColour);
      else check.pass();
      continue;
    }
    const { flashes, from, to, isRed } = flashesOf(known);
    if (flashes <= FLASHES_MAX) {
      check.pass();
      continue;
    }
    const id = piece.ref.in === 'edge' ? '' : piece.ref.id;
    const node = check.nodes.get(`${piece.ref.in}:${id}`);
    const area = check.px(check.px(node ? regionArea(node.body) : regionArea(regionOfBox(piece.box))));
    tell(check, from, piece.path, {
      severity: 'critical',
      on: [node?.id ?? id],
      measurement: { value: flashes, unit: 'flashes/s', operator: '<=', threshold: FLASHES_MAX, ...spanOf(from, to), red: isRed, area },
      at: center(piece.box),
      box: piece.box,
      say: (t) => t.flashes(id, flashes, isRed),
      suggestions: [{ kind: 'slow' }],
    });
  }
  if (looked === 0) check.na();
}

/** The colours that the rules ask about. */
export function* paintsOf(round: Round, packets: readonly Packet[]): Generator<string> {
  for (const packet of packets) yield colourOf(packet);
  for (const piece of round.scene?.pieces ?? []) if (round.scene) for (const { paint } of paintSeries(piece, round.scene)) yield paint;
}
