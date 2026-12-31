import type { Point } from '../../render/geometry.js';
import { Backdrop, pairsOn, pointsOf, withHalo, type Group, type Pair } from '../backdrop.js';
import { Check, isUnder } from '../check.js';
import { colorGap, contrast, hexOf, oklab, readableOn, type Rgba } from '../color.js';
import { grownBox, insideRegion, lengthOf, pointAt, unit, sub } from '../geometry.js';
import type { Indexing } from '../indexing.js';
import { theme as themeFiles } from '../../theme.js';
import type { LabelItem, Profile, RouteItem, Severity, Snapshot, TextRun } from '../types.js';
import type { Rule } from './index.js';

/** What WCAG asks for: they do not change with the profile. */
const NORMAL = 4.5;
const LARGE = 3;
const GRAPHIC = 3;
/** Under this opacity a thing is a ghost that nobody is asked to read, and under this other one it was faded on purpose. */
const GHOST = 0.3;
const FADED = 0.7;
/** A line thinner than this, in pixels, is lost on some screens. */
const HAIR = 0.75;

const byId = <T extends { id: string }>(a: T, b: T): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function grouped<T>(items: readonly T[], keyOf: (item: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = out.get(key);
    if (list) list.push(item);
    else out.set(key, [item]);
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
}

const ratioOf = ({ ink, ground }: Pair): number => contrast(ink, ground);

/* ---------- C01 ---------- */

/** The two colours at fault, as the name of a cause. Over a gradient each place has another ground, and it is still one cause. */
const causeOf = (ink: Rgba, { ground }: Pair, isGradient: boolean, least: number, isFaded: boolean): string => [hexOf(ink), isGradient ? 'gradient' : hexOf(ground), least, ...(isFaded ? ['faded'] : [])].join('/');

interface Sample {
  at: Point;
  least: number;
  most: number;
  pair: Pair;
  isGradient: boolean;
}

/** The letters of one run against what they stand on. */
export interface Reading {
  id: string;
  label: LabelItem;
  run: TextRun;
  least: number;
  worst?: Sample;
  /** What it shares with the other texts that one change of colour puts right. */
  cause: string;
  samples: Sample[];
  status: 'pass' | 'fail' | 'unread' | 'gradient';
  /** Somebody faded it on purpose: it reads well without its opacity, or it has very little. */
  isFaded: boolean;
}

/** As large as WCAG says, at the size of the screen: a big letter in a small drawing is a small letter. */
const isLarge = ({ shown, weight }: TextRun): boolean => shown >= 24 || (weight >= 700 && shown >= (14 * 96) / 72);

/** What was read of each snapshot, which nobody changes once it is made: C04 looks at the same letters and lines as C01 and C02. It goes away with its snapshot. */
function keptBySnapshot<T>(read: (snapshot: Snapshot, indexing?: Indexing) => readonly T[]): (snapshot: Snapshot, indexing?: Indexing) => readonly T[] {
  const kept = { indexed: new WeakMap<Snapshot, readonly T[]>(), exhaustive: new WeakMap<Snapshot, readonly T[]>() };
  return (snapshot, indexing) => {
    const own = kept[indexing?.exhaustive ? 'exhaustive' : 'indexed'];
    const known = own.get(snapshot);
    if (known) return known;
    const fresh = Object.freeze(read(snapshot, indexing));
    own.set(snapshot, fresh);
    return fresh;
  };
}

export const readingsOf = keptBySnapshot((snapshot, indexing): Reading[] => {
  const backdrop = new Backdrop(snapshot, indexing);
  const { scale } = snapshot.context;
  const opacities = new Map(snapshot.nodes.map((n) => [n.id, n.opacity]));
  return snapshot.labels.flatMap((label) =>
    label.runs.flatMap((run): Reading[] => {
      if (run.opacity < GHOST) return [];
      const least = isLarge(run) ? LARGE : NORMAL;
      const base = { id: run.id, label, run, least, isFaded: false };
      if (!run.color) return [{ ...base, samples: [], cause: '', status: 'unread' }];
      const color = run.color;
      const opacity = label.owner === undefined ? undefined : opacities.get(label.owner);
      const group: Group | undefined = label.owner !== undefined && opacity !== undefined && opacity < 1 && opacity > 0 ? { owner: label.owner, opacity } : undefined;
      let isUnread = false;
      let isWholeFine = true;
      const samples = pointsOf(run, scale).map((at): Sample => {
        const spot = withHalo(backdrop.at(at, run.z, run.size / 2, group), run, scale);
        if (spot.isUnread) isUnread = true;
        const pairs = pairsOn(color, spot).map((pair) => ({ pair, ratio: ratioOf(pair) }));
        // A text faded by itself, and not with its box, is whole when its own opacity is taken away.
        const whole = group ? color : { ...color, a: Math.min(1, color.a / run.opacity) };
        if (pairsOn(whole, spot, true).some((pair) => isUnder(ratioOf(pair), least))) isWholeFine = false;
        const sorted = pairs.sort((a, b) => a.ratio - b.ratio);
        const first = sorted[0] as { pair: Pair; ratio: number };
        return { at, least: first.ratio, most: sorted.at(-1)?.ratio ?? first.ratio, pair: first.pair, isGradient: spot.isGradient };
      });
      const worst = samples.reduce<Sample | undefined>((a, b) => (!a || b.most < a.most - 1e-9 ? b : a), undefined);
      const status = isUnread ? 'unread' : samples.some((s) => isUnder(s.most, least)) ? 'fail' : samples.some((s) => isUnder(s.least, least)) ? 'gradient' : 'pass';
      const isFaded = run.opacity < FADED || (run.opacity < 1 && isWholeFine);
      return [{ ...base, samples, status, isFaded, cause: worst ? causeOf(worst.isGradient ? color : worst.pair.ink, worst.pair, worst.isGradient, least, isFaded) : '', ...(worst ? { worst } : {}) }];
    }),
  );
});

/** The faults that have the same ink, ground and target: one colour to change puts all of them right. */
const causesOf = (readings: readonly Reading[]): [string, Reading[]][] =>
  grouped(readings.filter((r) => r.status === 'fail'), (r) => r.cause);

const quantile = (sorted: readonly number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? NaN;

export function textContrast(check: Check): void {
  const readings = readingsOf(check.snapshot, check.indexing);
  if (readings.length === 0) return check.na();
  check.pass(readings.filter((r) => r.status === 'pass').length);
  check.unknown(check.texts.unreadGround, readings.filter((r) => r.status === 'unread').length);
  check.unknown(check.texts.gradientGround, readings.filter((r) => r.status === 'gradient').length);
  for (const [anchor, all] of causesOf(readings)) {
    const ordered = [...all].sort((a, b) => (a.worst?.most ?? 0) - (b.worst?.most ?? 0) || byId(a.label, b.label));
    const [first] = ordered;
    if (!first?.worst) continue;
    const { worst, run, least, isFaded } = first;
    const ratios = all.flatMap((r) => r.samples.map((s) => s.most)).sort((a, b) => a - b);
    const [color, ground] = [hexOf(worst.pair.ink), hexOf(worst.pair.ground)];
    const better = run.color && readableOn(run.color, all.flatMap((r) => r.samples.map((s) => s.pair.ground)), least);
    check.fail(
      {
        severity: isFaded ? 'medium' : 'critical',
        on: ordered.map((r) => r.label.id),
        anchor,
        measurement: { value: worst.most, unit: ':1', operator: '>=', threshold: least, color, ground, affected: all.length, p5: quantile(ratios, 0.05), median: quantile(ratios, 0.5), under: ratios.filter((v) => isUnder(v, least)).length / ratios.length, size: run.shown, nominalSize: run.size, weight: run.weight, opacity: run.opacity },
        at: worst.at,
        box: run.box,
        // The colours are the ones of the file: only the place of the letters is estimated.
        confidence: run.confidence,
        say: (t) => (isFaded ? t.fadedText : t.lowContrast)(run.text, all.length - 1, worst.most, least, color, ground),
        suggestions: better && !isFaded ? [{ kind: 'text-color', candidate: hexOf(better) }] : [],
      },
      all.length,
    );
  }
}

/* ---------- C02 ---------- */

interface Tone {
  id: string;
  ratio: number;
  /** How much of the line is under the limit, from 0 to 1. */
  share: number;
  at: Point;
  color: string;
  ground: string;
  cause: string;
  isFaded: boolean;
  isUnread: boolean;
}

/** How far apart are the points of a line that are looked at, in pixels, and how many at most. */
const STEP = 8;
const POINTS = 48;

function toneOfRoute(route: RouteItem, backdrop: Backdrop, scale: number): Tone | undefined {
  const color = route.color;
  if (!color || color.a < GHOST) return undefined;
  const found: { at: Point; most: number; pair: Pair; isWhole: boolean; isGradient: boolean }[] = [];
  let isUnread = false;
  for (const { points } of route.subpaths) {
    const length = lengthOf(points);
    if (length <= 0) continue;
    const count = Math.min(POINTS, Math.max(1, Math.ceil((length * scale) / STEP)));
    for (let i = 0; i < count; i++) {
      const middle = ((i + 0.5) * length) / count;
      const at = pointAt(points, middle);
      const way = unit(sub(pointAt(points, Math.min(length, middle + 0.5)), pointAt(points, Math.max(0, middle - 0.5))));
      const off = route.width / 2 + 1 / scale;
      for (const side of [-1, 1]) {
        const spot = backdrop.at({ x: at.x - way.y * off * side, y: at.y + way.x * off * side }, route.z, route.width * 3);
        if (spot.isUnread) isUnread = true;
        const best = pairsOn(color, spot).reduce<{ pair: Pair; ratio: number } | undefined>((a, pair) => (!a || ratioOf(pair) > a.ratio ? { pair, ratio: ratioOf(pair) } : a), undefined);
        if (best) found.push({ at, most: best.ratio, pair: best.pair, isWhole: pairsOn({ ...color, a: 1 }, spot).some((pair) => !isUnder(ratioOf(pair), GRAPHIC)), isGradient: spot.isGradient });
      }
    }
  }
  const low = found.filter((f) => isUnder(f.most, GRAPHIC));
  const worst = (low.length > 0 ? low : found).reduce<(typeof found)[number] | undefined>((a, b) => (!a || b.most < a.most - 1e-9 ? b : a), undefined);
  if (!worst) return undefined;
  const isFaded = color.a < 1 && low.every((f) => f.isWhole);
  return { id: route.id, ratio: worst.most, share: low.length / found.length, at: worst.at, color: hexOf(worst.pair.ink), ground: hexOf(worst.pair.ground), cause: causeOf(worst.isGradient ? color : worst.pair.ink, worst.pair, worst.isGradient, GRAPHIC, isFaded), isFaded, isUnread };
}

/** The bodies that say something only with their shape, because they have no text and no icon: a start point, a bar to join. */
function tonesOfBodies(snapshot: Snapshot, backdrop: Backdrop): Tone[] {
  const named = new Set([...snapshot.labels.flatMap((l) => l.owner ?? []), ...snapshot.paints.flatMap((p) => (p.isIcon && p.owner !== undefined ? [p.owner] : []))]);
  return snapshot.nodes.flatMap((node): Tone[] => {
    if (node.kind !== 'node' || named.has(node.id) || node.opacity < GHOST) return [];
    const { box } = node;
    // What stands on a body without a text of its own names it as well.
    if (snapshot.labels.some(({ box: b }) => insideRegion({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, node.body))) return [];
    const around = grownBox(box, 2);
    const at = { x: box.x + box.width / 2, y: around.y };
    const spot = backdrop.at(at, node.z, Infinity);
    const inks = snapshot.paints.filter((p) => p.owner === node.id).flatMap((p) => [...(p.fill && !('gradient' in p.fill) ? [p.fill] : []), ...(p.stroke ? [p.stroke] : [])]);
    const pairs = inks.flatMap((ink) => pairsOn(ink, spot)).sort((a, b) => ratioOf(b) - ratioOf(a));
    const [best] = pairs;
    if (!best) return [];
    const ratio = ratioOf(best);
    return [{ id: node.id, ratio, share: isUnder(ratio, GRAPHIC) ? 1 : 0, at, color: hexOf(best.ink), ground: hexOf(best.ground), cause: causeOf(best.ink, best, spot.isGradient, GRAPHIC, node.opacity < 1), isFaded: node.opacity < 1, isUnread: spot.isUnread }];
  });
}

/** Part of a line that can be weak: where it passes over another colour for a moment, the rest of the line still says where it goes. */
const WEAK = 0.25;

export const tonesOf = keptBySnapshot((snapshot, indexing): Tone[] => {
  const backdrop = new Backdrop(snapshot, indexing);
  return [...snapshot.routes.filter((r) => r.contract !== 'band').flatMap((r) => toneOfRoute(r, backdrop, snapshot.context.scale) ?? []), ...tonesOfBodies(snapshot, backdrop)];
});

const isWeak = (tone: Tone): boolean => tone.share >= WEAK;
const causesOfTones = (tones: readonly Tone[]): [string, Tone[]][] => grouped(tones.filter((t) => !t.isUnread && isWeak(t)), (t) => t.cause);

export function graphicContrast(check: Check): void {
  const { snapshot } = check;
  const tones = tonesOf(snapshot, check.indexing);
  const thin = snapshot.routes.filter((r) => r.contract !== 'band' && r.color && r.color.a >= GHOST && isUnder(check.px(r.width), HAIR));
  if (tones.length === 0) return check.na();
  check.pass(tones.filter((t) => !t.isUnread && !isWeak(t)).length);
  check.unknown(check.texts.unreadGround, tones.filter((t) => t.isUnread).length);
  for (const [anchor, all] of causesOfTones(tones)) {
    const ordered = [...all].sort((a, b) => a.ratio - b.ratio || byId(a, b));
    const [first] = ordered;
    if (!first) continue;
    check.fail(
      {
        severity: first.isFaded ? 'medium' : 'high',
        on: ordered.map((t) => t.id),
        anchor,
        measurement: { value: first.ratio, unit: ':1', operator: '>=', threshold: GRAPHIC, color: first.color, ground: first.ground, affected: all.length, share: first.share },
        at: first.at,
        say: (t) => t.lowGraphic(check.nameOf(first.id), all.length - 1, first.ratio, GRAPHIC, first.color, first.ground),
        suggestions: suggested(first.color, first.ground, GRAPHIC, 'line-color'),
      },
      all.length,
    );
  }
  for (const [, all] of grouped(thin, (r) => r.width.toFixed(3))) {
    const [first] = [...all].sort(byId);
    if (!first) continue;
    const width = check.px(first.width);
    check.fail({
      severity: 'medium',
      on: all.map((r) => r.id),
      anchor: 'thin',
      measurement: { value: width, unit: 'px', operator: '>=', threshold: HAIR, affected: all.length },
      ...(first.subpaths[0]?.points[0] ? { at: first.subpaths[0].points[0] } : {}),
      say: (t) => t.thinLine(check.nameOf(first.id), all.length - 1, width, HAIR),
    });
  }
}

const fromHex = (hex: string): Rgba => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255, a: 1 });

function suggested(color: string, ground: string, least: number, kind: string): { kind: string; candidate: string }[] {
  const better = readableOn(fromHex(color), [fromHex(ground)], least);
  return better ? [{ kind, candidate: hexOf(better) }] : [];
}

/* ---------- C03 ---------- */

/** Less colour than this is a grey, which says «the usual line» and not a meaning. */
const CHROMA = 0.05;
/** Two colours nearer than this are the same one for who looks. */
const SAME = 0.04;

/**
 * Two kinds of lines that only their colour tells apart. It looks only at colours that are not the usual one of the drawing, and at
 * lines that say nothing in another way: no text, the same dash, width and heads, and no legend.
 */
export function onlyColor(check: Check): void {
  const { snapshot } = check;
  // In these drawings the colour repeats what the place already says: the branch, the band.
  if (['mindmap', 'sankey', 'gitgraph'].includes(snapshot.type) || snapshot.legend) return check.na();
  const said = new Set(snapshot.labels.flatMap((l) => (l.role === 'edge' || l.role === 'end' ? (l.owner ?? []) : [])));
  const lines = snapshot.routes.filter((r) => r.color !== undefined && r.color.a >= GHOST && r.contract !== 'band');
  const kinds = grouped(lines, (r) => hexOf(r.color as Rgba)).map(([hex, routes]) => ({ hex, routes: routes.sort(byId), color: fromHex(hex) }));
  if (kinds.length < 2) return check.na();
  const usual = kinds.reduce((a, b) => (b.routes.length > a.routes.length ? b : a));
  const telling = kinds.filter(({ hex, color, routes }) => {
    const { a, b } = oklab(color);
    // One line of its own colour is a line that stands out; a kind has two at least.
    return routes.length > 1 && Math.hypot(a, b) >= CHROMA && (hex !== usual.hex || kinds.length === 2) && routes.every((r) => !said.has(r.id));
  });
  const looks = ({ routes }: (typeof kinds)[number]): string => [...new Set(routes.map((r) => `${r.isDashed}/${check.px(r.width).toFixed(1)}/${r.markers.map((m) => m.at).join()}`))].sort().join('|');
  // Lines that all go out of the same piece, or all come into it, are known by it.
  const place = ({ routes }: (typeof kinds)[number], end: 'from' | 'to'): Set<string | undefined> => new Set(routes.map((r) => r[end]));
  let failed = 0;
  let looked = 0;
  for (const [i, one] of telling.entries()) {
    for (const two of telling.slice(i + 1)) {
      looked++;
      const isApart = (['from', 'to'] as const).some((end) => place(one, end).size === 1 && place(two, end).size === 1 && [...place(one, end)][0] !== [...place(two, end)][0]);
      const difference = colorGap(one.color, two.color);
      // A clear difference of light is seen without seeing the colour.
      if (looks(one) !== looks(two) || isApart || difference < SAME || contrast(one.color, two.color) >= GRAPHIC) continue;
      const [first, second] = [one.routes[0], two.routes[0]];
      if (!first || !second) continue;
      failed++;
      check.fail({
        severity: 'high',
        on: [...one.routes, ...two.routes].map((r) => r.id),
        anchor: `${one.hex}/${two.hex}`,
        measurement: { value: contrast(one.color, two.color), unit: ':1', operator: '>=', threshold: GRAPHIC, colors: [one.hex, two.hex], colorGap: difference, affected: one.routes.length + two.routes.length },
        ...(first.subpaths[0] ? { at: pointAt(first.subpaths[0].points, lengthOf(first.subpaths[0].points) / 2) } : {}),
        say: (t) => t.onlyColor(check.nameOf(first.id), one.hex, check.nameOf(second.id), two.hex),
        suggestions: [{ kind: 'add-label' }, { kind: 'dash' }],
      });
    }
  }
  if (looked === 0) return check.na();
  check.pass(looked - failed);
}

/* ---------- C04 ---------- */

interface Seen {
  id: string;
  ratio: number;
  least: number;
  status: Reading['status'];
  cause: string;
  ink?: string;
  ground?: string;
  at?: Point;
  isFaded: boolean;
}

/** What each text and line measures, by a name that is the same one in all the themes. */
function seenIn(snapshot: Snapshot, indexing: Indexing | undefined): { texts: Map<string, Seen>; lines: Map<string, Seen> } {
  const [texts, lines, turns] = [new Map<string, Seen>(), new Map<string, Seen>(), new Map<string, number>()];
  for (const { label, run, least, worst, cause, status, isFaded } of readingsOf(snapshot, indexing)) {
    const name = [label.role, label.owner ?? '', run.text].join('|');
    const turn = turns.get(name) ?? 0;
    turns.set(name, turn + 1);
    texts.set(`${name}|${turn}`, { id: label.id, ratio: worst?.most ?? NaN, least, cause, status, isFaded, ...(worst ? { ink: hexOf(worst.pair.ink), ground: hexOf(worst.pair.ground), at: worst.at } : {}) });
  }
  for (const tone of tonesOf(snapshot, indexing)) lines.set(tone.id, { id: tone.id, ratio: tone.ratio, least: GRAPHIC, cause: tone.cause, status: tone.isUnread ? 'unread' : isWeak(tone) ? 'fail' : 'pass', ink: tone.color, ground: tone.ground, at: tone.at, isFaded: tone.isFaded });
  return { texts, lines };
}

/**
 * What reads in one theme and not in another one. The snapshots are the same drawing at the same width and moment, one for each theme.
 * `causes` holds the keys of the faults of C01 and C02 that each finding already tells, so that a cause is told once.
 */
export function checkThemes(snapshots: readonly Snapshot[], profile: Profile, { indexing, causes }: { indexing?: Indexing; causes?: Set<string> } = {}): Check {
  const all = snapshots.map((snapshot) => ({ snapshot, theme: snapshot.context.theme, ...seenIn(snapshot, indexing) }));
  const [first] = snapshots;
  if (!first) throw new Error('checkThemes needs a snapshot');
  // A check says where it is from its snapshot: the one that fails the most is the one to look at.
  const failsOf = ({ texts, lines }: (typeof all)[number]): number => [...texts.values(), ...lines.values()].filter((s) => s.status === 'fail').length;
  const worst = all.reduce((a, b) => (failsOf(b) > failsOf(a) ? b : a), all[0] as (typeof all)[number]);
  const check = new Check(worst.snapshot, profile, indexing);
  check.run('C04', () => {
    if (new Set(all.map((a) => a.theme)).size < 2) return check.na();
    for (const kind of ['texts', 'lines'] as const) {
      const names = [...new Set(all.flatMap((a) => [...a[kind].keys()]))].sort();
      const faults: { name: string; id: string; bad: Seen; good: Seen; theme: string; other: string; severity: Severity }[] = [];
      for (const name of names) {
        const here = all.map((a) => ({ theme: a.theme, seen: a[kind].get(name) }));
        const bad = here.filter((h) => h.seen?.status === 'fail').sort((a, b) => (a.seen?.ratio ?? 0) - (b.seen?.ratio ?? 0))[0];
        const good = here.filter((h) => h.seen?.status === 'pass').sort((a, b) => (b.seen?.ratio ?? 0) - (a.seen?.ratio ?? 0))[0];
        const gone = here.find((h) => h.seen === undefined);
        if (gone && here.some((h) => h.seen !== undefined)) {
          const there = here.find((h) => h.seen !== undefined);
          if (there?.seen) check.fail({ severity: 'high', on: [there.seen.id], anchor: `gone|${gone.theme}`, measurement: { value: 0, unit: 'count', operator: '>=', threshold: 1, theme: gone.theme, other: there.theme }, ...(there.seen.at ? { at: there.seen.at } : {}), say: (t) => t.themeGone(check.nameOf(there.seen?.id ?? ''), gone.theme) });
        } else if (bad?.seen && good?.seen) faults.push({ name, id: bad.seen.id, bad: bad.seen, good: good.seen, theme: bad.theme, other: good.theme, severity: bad.seen.isFaded ? 'medium' : kind === 'texts' ? 'critical' : 'high' });
        else if (here.every((h) => h.seen?.status !== 'fail') && here.some((h) => h.seen?.status !== 'pass')) check.unknown(check.texts.themeUnread);
        else check.pass();
      }
      for (const [anchor, group] of grouped(faults, (f) => [f.theme, f.bad.cause, f.other, f.good.cause].join('/'))) {
        const [one] = [...group].sort((a, b) => a.bad.ratio - b.bad.ratio || (a.name < b.name ? -1 : 1));
        if (!one) continue;
        const { bad, good, theme, other } = one;
        const [ink = '', ground = '', goodInk = '', goodGround = ''] = [bad.ink, bad.ground, good.ink, good.ground];
        const ids = group.map((f) => f.id);
        const same = all.find((a) => a.theme === theme);
        const twins = [...(same?.[kind].values() ?? [])].filter((s) => s.status === 'fail' && s.cause === bad.cause);
        if (twins.length === group.length) causes?.add([kind === 'texts' ? 'C01' : 'C02', [...ids].sort().join('+'), bad.cause].join('|'));
        check.fail(
          {
            severity: one.severity,
            on: ids,
            anchor,
            measurement: { value: bad.ratio, unit: ':1', operator: '>=', threshold: bad.least, theme, color: ink, ground, other, otherValue: good.ratio, otherColor: goodInk, otherGround: goodGround, affected: group.length },
            ...(bad.at ? { at: bad.at } : {}),
            say: (t) => t.oneTheme(check.nameOf(one.id), group.length - 1, theme, bad.ratio, other, good.ratio, bad.least),
            suggestions: suggested(ink, ground, bad.least, `${kind === 'texts' ? 'text' : 'line'}-color`),
          },
          group.length,
        );
      }
    }
  });
  return check;
}

/* ---------- C05 ---------- */

/** Colours this near are one colour that somebody wrote twice. */
const NEAR = 0.02;
const DIAMETER = 0.025;
/** How many times a colour is used before it is the usual one. */
const USUAL = 3;

interface Shade {
  hex: string;
  color: Rgba;
  ids: string[];
}

export function paletteConsistency(check: Check): void {
  const { snapshot } = check;
  // The theme has soft tones near each other by design, and a heat map goes from one colour to another: neither is a slip of the author.
  if (snapshot.legend) return check.na();
  const known = new Set((themeFiles().css.match(/#[\da-f]{6}\b/gi) ?? []).map((hex) => hex.toLowerCase()));
  const owned = new Set([...snapshot.nodes.map((n) => n.id), ...snapshot.routes.map((r) => r.id)]);
  const used: { role: string; id: string; color: Rgba }[] = [
    ...snapshot.labels.flatMap((l) => l.runs.flatMap((r) => (r.color ? [{ role: 'text', id: l.id, color: r.color }] : []))),
    ...snapshot.routes.flatMap((r) => (r.color ? [{ role: 'line', id: r.id, color: r.color }] : [])),
    ...snapshot.paints.flatMap((p) => (p.owner !== undefined && owned.has(p.owner) && !p.isIcon && p.fill && !('gradient' in p.fill) && !check.routes.has(p.owner) ? [{ role: 'fill', id: p.owner, color: p.fill }] : [])),
  ].filter(({ color }) => color.a >= 0.999 && !known.has(hexOf(color)));
  if (used.length === 0) return check.na();
  let [colors, families, single] = [0, 0, 0];
  for (const [role, uses] of grouped(used, (u) => u.role)) {
    const shades: Shade[] = grouped(uses, (u) => hexOf(u.color)).map(([hex, list]) => ({ hex, color: fromHex(hex), ids: [...new Set(list.map((u) => u.id))].sort() }));
    shades.sort((a, b) => b.ids.length - a.ids.length || (a.hex < b.hex ? -1 : 1));
    const groups: Shade[][] = [];
    for (const shade of shades) {
      const home = groups.find((g) => g.every((other) => colorGap(other.color, shade.color) <= DIAMETER));
      if (home) home.push(shade);
      else groups.push([shade]);
    }
    colors += shades.length;
    families += groups.length;
    single += shades.filter((s) => s.ids.length === 1).length;
    for (const group of groups) {
      const [main, ...rest] = group;
      for (const shade of rest) {
        const gap = main ? colorGap(main.color, shade.color) : 0;
        const id = shade.ids[0];
        if (!main || id === undefined || main.ids.length < USUAL || shade.ids.length > 1 || gap > NEAR) continue;
        check.fail({
          severity: 'medium',
          on: shade.ids,
          anchor: `${role}|${shade.hex}`,
          measurement: { value: gap, unit: 'ΔOK', operator: '=', threshold: 0, color: shade.hex, usual: main.hex, uses: main.ids.length },
          say: (t) => t.nearColor(check.nameOf(id), shade.hex, main.hex, main.ids.length),
          suggestions: [{ kind: `${role}-color`, candidate: main.hex }],
        });
      }
    }
  }
  check.metric('colors', colors);
  check.metric('colorFamilies', families);
  check.metric('singleColors', single);
  check.pass(colors);
}

export const COLOR_RULES: readonly Rule[] = [
  { id: 'C01', run: textContrast, isByTheme: true },
  { id: 'C02', run: graphicContrast, isByTheme: true },
  { id: 'C03', run: onlyColor, isByTheme: true },
  { id: 'C05', run: paletteConsistency, isByTheme: true },
];
