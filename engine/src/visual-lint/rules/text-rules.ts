import type { Box, Point } from '../../render/geometry.js';
import { isUnder, type Check } from '../check.js';
import { apart, areaOutside, bottom, boxOfRegion, insideRegion, mix, regionOfBox, right, type Region } from '../geometry.js';
import type { LabelItem, NodeItem, TextRun } from '../types.js';
import type { Rule } from './index.js';
import { center } from '../../geometry-rotation.js';

/** Under this opacity a text is a ghost that nobody is asked to read. */
const GHOST = 0.3;
/** The least area that a person sees, in square pixels. */
const SEEN = 0.5;

interface Line {
  label: LabelItem;
  run: TextRun;
  /** The name of a piece, and not what goes with it. */
  isMain: boolean;
}

const grouped = <T>(items: readonly T[], keyOf: (item: T) => string): [string, T[]][] => {
  const out = new Map<string, T[]>();
  for (const item of items) out.set(keyOf(item), [...(out.get(keyOf(item)) ?? []), item]);
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
};

function linesOf({ snapshot, nodes }: Check): Line[] {
  const biggest = new Map<string, number>();
  for (const { owner, runs } of snapshot.labels) if (owner !== undefined) biggest.set(owner, Math.max(biggest.get(owner) ?? 0, ...runs.map((r) => r.size)));
  // A note is drawn as a piece, but its text is not the name of anything.
  const notes = new Set(snapshot.paints.flatMap((p) => (p.owner !== undefined && [...p.classes].some((name) => /(?:^|-)note(?:-|$)/.test(name)) ? [p.owner] : [])));
  return snapshot.labels.flatMap((label) =>
    label.runs
      .filter((run) => run.opacity >= GHOST)
      .map((run) => ({ label, run, isMain: label.role === 'node' && label.owner !== undefined && !notes.has(label.owner) && nodes.get(label.owner)?.kind === 'node' && run.size >= (biggest.get(label.owner) ?? 0) })),
  );
}

const inOrder = (a: Line, b: Line): number => a.run.shown - b.run.shown || (a.label.id < b.label.id ? -1 : a.label.id > b.label.id ? 1 : 0);

/* ---------- T01 ---------- */

/** Nobody sees that a letter is less than half a pixel smaller than its target. The floor has no such room. */
const HALF = 0.5;

export function fontSize(check: Check): void {
  const { limits, snapshot } = check;
  const lines = linesOf(check);
  if (lines.length === 0) return check.na();
  const { scale } = snapshot.context;
  check.unknown(
    check.texts.missingFont,
    lines.filter(({ run }) => run.isSubstituted).length,
  );
  const known = lines.filter(({ run }) => !run.isSubstituted);
  const targetOf = ({ isMain }: Line): number => (isMain ? limits.fontMainPx : limits.fontSmallPx);
  const isSmall = (line: Line): boolean => isUnder(line.run.shown, Math.max(targetOf(line) - HALF, limits.fontFloorPx));
  const small = known.filter(isSmall);
  check.pass(known.length - small.length);
  const report = (all: readonly Line[], isFit: boolean, anchor: string): void => {
    const [first] = [...all].sort(inOrder);
    if (!first) return;
    const { run } = first;
    const target = targetOf(first);
    const zoom = Math.max(...all.map((line) => targetOf(line) / line.run.shown));
    check.fail(
      {
        severity: isUnder(run.shown, limits.fontFloorPx) ? 'high' : 'medium',
        on: isFit ? ['drawing'] : all.map((line) => line.label.id),
        anchor,
        measurement: { value: run.shown, unit: 'px', operator: '>=', threshold: target, floor: limits.fontFloorPx, nominalSize: run.size, thinnest: run.thinnest, scale, zoom, affected: all.length, family: run.family },
        at: center(run.box),
        box: run.box,
        // A size is read from the file: it is not one of the things that are estimated.
        say: (t) => (isFit ? t.drawingSmall(all.length, run.shown, target, zoom) : t.smallText(run.text, all.length - 1, run.shown, target)),
        suggestions: isFit ? [{ kind: 'viewport-fit', candidate: zoom }, { kind: 'layout' }] : [{ kind: 'font-size', candidate: target / (run.shown / run.size) }],
      },
      all.length,
    );
  };
  // Most names are small only because the whole drawing is: that is one cause.
  const main = known.filter((line) => line.isMain);
  const smallMain = small.filter((line) => line.isMain);
  const fine = (line: Line): boolean => !isUnder(line.run.shown / scale, targetOf(line) - HALF);
  const isFit = scale < 1 && smallMain.length * 2 > main.length && smallMain.filter(fine).length >= smallMain.length * 0.9;
  if (isFit) report(small.filter(fine), true, 'viewport-fit');
  for (const [anchor, all] of grouped(isFit ? small.filter((line) => !fine(line)) : small, (line) => `${line.isMain ? 'main' : 'small'}/${line.run.size}`)) report(all, false, anchor);
}

/* ---------- T02 ---------- */

/** How much longer or shorter than its estimate a text can be, and how much higher or lower, as a part of its size. */
const DOUBT = 0.05;
const DOUBT_UP = 0.1;

/** The number of a bar or the name of a row can stand over the edge of its piece: only a box, a group or a shape holds its text. */
const roomOf = ({ label }: Line, node: NodeItem | undefined): Region | undefined => (label.room ? regionOfBox(label.room) : node?.kind === 'part' ? undefined : node?.body);

/** The ink that is there for sure: without the ends of the letters, which are not known so well. */
function sureInk({ ink, size }: TextRun): Region {
  const [a, b, c, d] = ink[0] ?? [];
  if (!a || !b || !c || !d) return ink;
  const up = Math.min(0.4, (size * DOUBT_UP) / (apart(a, d) || 1));
  const at = (u: number, v: number): Point => mix(mix(a, b, u), mix(d, c, u), v);
  return [[at(DOUBT, up), at(1 - DOUBT, up), at(1 - DOUBT, 1 - up), at(DOUBT, 1 - up)]];
}

function excess(ink: Box, room: Box): { left: number; top: number; right: number; bottom: number } {
  return { left: Math.max(0, room.x - ink.x), top: Math.max(0, room.y - ink.y), right: Math.max(0, right(ink) - right(room)), bottom: Math.max(0, bottom(ink) - bottom(room)) };
}

export function textOverflow(check: Check): void {
  const { nodes } = check;
  let looked = 0;
  let failed = 0;
  let doubts = 0;
  for (const line of linesOf(check).sort((a, b) => (a.run.id < b.run.id ? -1 : 1))) {
    const { label, run } = line;
    const owner = label.owner === undefined ? undefined : nodes.get(label.owner);
    const body = roomOf(line, owner);
    // A text whose middle is out of the body was put beside it, or below it, on purpose.
    const holder = body && insideRegion(center(run.box), body) ? body : undefined;
    // What is out of a clip is not seen at all, so it goes first.
    const isCut = run.clip !== undefined && check.px(check.px(areaOutside(run.ink, run.clip).area)) > SEEN;
    const room = isCut ? run.clip : holder;
    if (!room) {
      if (run.clip) looked++;
      continue;
    }
    looked++;
    const outside = (ink: Region): ReturnType<typeof areaOutside> => areaOutside(ink, room);
    const out = outside(run.ink);
    if (check.px(check.px(out.area)) <= SEEN) continue;
    const sure = run.confidence === 'estimated' ? outside(sureInk(run)) : out;
    if (check.px(check.px(sure.area)) <= SEEN) {
      doubts++;
      continue;
    }
    failed++;
    const box = boxOfRegion(room) as Box;
    const by = excess(run.box, box);
    const most = check.px(Math.max(by.left, by.top, by.right, by.bottom));
    const area = check.px(check.px(out.area));
    check.fail({
      severity: 'critical',
      on: [label.id, ...(owner ? [owner.id] : [])],
      anchor: run.text,
      measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN, by: most, left: check.px(by.left), top: check.px(by.top), right: check.px(by.right), bottom: check.px(by.bottom), needs: run.box.width + 2 * Math.max(by.left, by.right) },
      ...(out.box ? { at: center(out.box), box: out.box } : {}),
      confidence: run.confidence,
      say: (t) => (isCut ? t.textCut(run.text, most, area) : t.textOut(run.text, owner?.name ?? '', most, area)),
      suggestions: [{ kind: 'widen', candidate: Math.ceil(box.width + 2 * Math.max(by.left, by.right)) }, { kind: 'wrap' }],
    });
  }
  if (looked === 0) return check.na();
  check.pass(looked - failed - doubts);
  check.unknown(check.texts.pending.glyphs, doubts);
}

/* ---------- T03 ---------- */

const splitter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const plain = (text: string): string[] => [...splitter.segment(text.normalize('NFC').replace(/\s+/g, ''))].map((s) => s.segment);
const ELLIPSIS = /(?:…|\.\.\.)\s*$/;

export interface Loss {
  /** What the drawing does not show, without its spaces. */
  lost: string[];
  /** From 0 to 1. */
  kept: number;
  /** A sign, a number or a unit went away: the text now says another thing. */
  isMeaning: boolean;
}

/** What a shown text leaves out of the whole one; `undefined` when it is another text, and nothing can be said. */
export function lossOf(whole: string, shown: string): Loss | undefined {
  const [all, seen] = [plain(whole), plain(ELLIPSIS.test(whole) ? shown : shown.replace(ELLIPSIS, ''))];
  if (all.length === 0) return undefined;
  const fold = (c: string | undefined): string | undefined => c?.toLocaleLowerCase('und');
  // From the end when the end is what they share: `−12 ms` as `12 ms` lost its start.
  let head = 0;
  while (head < seen.length && fold(all[head]) === fold(seen[head])) head++;
  const gone: { from: number; to: number }[] = [];
  let at = 0;
  let k = 0;
  if (head === seen.length) at = k = head;
  for (; k < seen.length; k++) {
    const next = all.findIndex((c, i) => i >= at && fold(c) === fold(seen[k]));
    if (next < 0) return undefined;
    if (next > at) gone.push({ from: at, to: next });
    at = next + 1;
  }
  if (at < all.length) gone.push({ from: at, to: all.length });
  const lost = gone.map(({ from, to }) => all.slice(from, to).join(''));
  const isMeaning = gone.some(({ from, to }) => {
    const [part, before = '', after = ''] = [all.slice(from, to).join(''), all[from - 1], all[to]];
    const isSign = /[-−+±<>≤≥]$/.test(part) && /\d/.test(after);
    const isCutNumber = /\d/.test(before) && /^[.,]?\d/.test(part);
    const isUnit = /\d/.test(before) && to === all.length && /^(?:%|°|[a-zµ]{1,3}(?:\/[a-z]{1,3})?|[$€])$/i.test(part);
    return isSign || isCutNumber || isUnit;
  });
  return { lost, kept: 1 - gone.reduce((sum, { from, to }) => sum + to - from, 0) / all.length, isMeaning };
}

export function textTruncation(check: Check): void {
  let looked = 0;
  for (const label of [...check.snapshot.labels].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (label.whole === undefined) continue;
    const { whole } = label;
    const loss = lossOf(whole, label.runs.map((run) => run.text).join(' '));
    if (!loss) continue;
    looked++;
    // Shortened, but the drawing also says it whole: nothing is lost.
    if (loss.lost.length === 0 || label.isToldElsewhere) {
      check.pass();
      continue;
    }
    check.fail({
      severity: loss.isMeaning ? 'critical' : 'high',
      on: [label.id],
      measurement: { value: loss.kept, unit: 'ratio', operator: '=', threshold: 1, lost: loss.lost, whole },
      at: center(label.box),
      box: label.box,
      say: (t) => t.textLost(whole, loss.lost.join(' … '), loss.kept),
      suggestions: [{ kind: 'widen' }, { kind: 'wrap' }],
    });
  }
  if (looked === 0) check.na();
}

/* ---------- T04 ---------- */

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return sorted.length % 2 === 1 ? (sorted[Math.floor(half)] as number) : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
};

/** How many alike there must be before one of them can be the odd one. */
const ALIKE = 4;

export function hierarchy(check: Check): void {
  const { nodes } = check;
  const depthOf = (node: NodeItem | undefined): number => {
    let depth = 0;
    for (let up = node?.parent; up !== undefined && depth < 32; up = nodes.get(up)?.parent) depth++;
    return depth;
  };
  const { scale } = check.snapshot.context;
  const looks = new Map<string, Set<string>>();
  for (const { owner, classes } of check.snapshot.paints) {
    if (owner === undefined) continue;
    const all = looks.get(owner) ?? new Set();
    for (const name of classes) all.add(name);
    looks.set(owner, all);
  }
  // Only the names are alike: what goes with them (a chip, a value, a unit) has a size for each job. A piece with a scale of its own
  // was made bigger or smaller on purpose.
  const names = linesOf(check).filter(({ label, run, isMain }) => (isMain || label.role === 'edge' || label.role === 'frame') && Math.abs(run.shown / (run.size * scale) - 1) < 0.01);
  const groups = grouped(names, ({ label, run, isMain }) => {
    const owner = label.owner === undefined ? undefined : nodes.get(label.owner);
    // A group and what is inside it are different levels, and the topics of a mind map get smaller with each one.
    return [label.role, owner?.kind ?? '', label.role === 'frame' ? depthOf(owner) : '', label.role === 'edge' ? '' : run.weight, run.family, isMain && label.owner !== undefined ? [...(looks.get(label.owner) ?? [])].sort().join(' ') : ''].join('/');
  }).filter(([, all]) => all.length >= ALIKE);
  if (groups.length === 0 || check.snapshot.type === 'mindmap') return check.na();
  for (const [, all] of groups) {
    const usual = median(all.map(({ run }) => run.shown));
    const spread = median(all.map(({ run }) => Math.abs(run.shown - usual)));
    const most = Math.max(1, 0.1 * usual, 3 * 1.4826 * spread);
    let failed = 0;
    for (const { label, run } of all) {
      const off = Math.abs(run.shown - usual);
      if (off <= most + 1e-6) continue;
      failed++;
      check.fail({
        severity: 'medium',
        on: [label.id],
        anchor: run.text,
        measurement: { value: off, unit: 'px', operator: '<=', threshold: most, size: run.shown, median: usual, alike: all.length },
        at: center(run.box),
        box: run.box,
        say: (t) => t.oddSize(run.text, run.shown, usual),
        suggestions: [{ kind: 'font-size', candidate: usual / (run.shown / run.size) }],
      });
    }
    check.pass(all.length - failed);
  }
}

export const TEXT_RULES: readonly Rule[] = [
  { id: 'T01', run: fontSize },
  { id: 'T02', run: textOverflow },
  { id: 'T03', run: textTruncation },
  { id: 'T04', run: hierarchy },
];
