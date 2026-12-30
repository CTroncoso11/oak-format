import type { MessageKind, Participant, SeqBlock, SeqBlockKind, SeqMessage, SeqNote, SeqStep, SequenceSpec, RenderedDiagram } from '../types.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { EDGE_LINE_H, EDGE_TEXT, dataBox, edgeLabel, esc, legendBox, legendHtml, r, roundedPathData, svgDoc, text, type LegendItem } from '../svg.js';
import { bodyMark, bodyMarkSize, bodyOf } from './body-mark.js';
import { word } from './lang.js';
import { measure, wrap } from '../text.js';
import { bounds } from './graph.js';
import { rayHitRotatedBox } from '../geometry-rotation.js';
import type { Box, Point } from './geometry.js';
import { GUARD_TEXT, SECTION_H, TAB_H, dividerSvg, frameSvg, guardText, partGroup, tabWidth, type Divider, type Frame } from './sequence-frames.js';
import { HEAD_OF, LINE_CLASS, openKind, foldedNote, measureNote, type NoteMetrics, arrowHead, destroyMark, connectionClass, drawHead, headMetrics, messageLegend, statusLegend, type HeadMetrics } from './sequence-shapes.js';
import { lookAt, placedBox } from './place.js';
import { titleOver } from './zone-title.js';
import { FORMAT_FIVE } from '../model/look/rules.js';
import { withOpenEnd } from './open-head.js';
import { KIND_COLOR, KIND_WIDTH, WEIGHT_WIDTH, paintHex, weightPx } from './paint.js';
import { LABEL_LIFT, SELF_H, SELF_W, selfLabel } from './sequence-label.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import { sequenceIssues } from '../analysis/names/sequence.js';
import type { PieceLook } from '../specs/dress.js';
import { serverTexts } from '../i18n/server.js';

const LABEL_MAX = 220;
const NOTE_MAX = 200;
const COL_GAP = 34;
const MSG_PAD = 40;
const ROW_GAP = 22;
/** The mark of a body goes under the middle of its message, or at the side of one that comes back. */
const MARK_DROP = 12;
const MARK_ROOM = 6;
const SELF_MARK = SELF_W + 12;
const BAR = 5;
const BAR_STEP = 4;
const NUM_R = 7.5;
const FRAME_PAD = 22;
const FRAME_NEST = 10;

const isMessage = (s: SeqStep): s is SeqMessage => 'from' in s;
const isNote = (s: SeqStep): s is SeqNote => 'note' in s;
const isBlock = (s: SeqStep): s is SeqBlock => 'block' in s;

/** What the left corner of a block takes from its first line, whatever its height is. */
const cornerRoom = (look: PieceLook | undefined): number => (look === undefined ? 0 : look.figure === undefined || look.figure === 'rect' ? Math.min(look.radius ?? 0, 64) : 24);

const elseLabel = (label: string | undefined, block: SeqBlockKind): string | undefined => label ?? (block === 'alt' ? word('en otro caso') : undefined);

function* messages(steps: SeqStep[]): Generator<SeqMessage> {
  for (const s of steps) {
    if (isMessage(s)) yield s;
    else if (isBlock(s)) {
      yield* messages(s.steps);
      for (const e of s.else) yield* messages(e.steps);
    }
  }
}

function* notes(steps: SeqStep[]): Generator<SeqNote> {
  for (const s of steps) {
    if (isNote(s)) yield s;
    else if (isBlock(s)) {
      yield* notes(s.steps);
      for (const e of s.else) yield* notes(e.steps);
    }
  }
}

export const namesParticipants = (steps: SeqStep[]): boolean => !messages(steps).next().done || !notes(steps).next().done;

const labelLines = (label: string | undefined): string[] => (label ? wrap(label, LABEL_MAX, EDGE_TEXT) : []);
const linesWidth = (lines: string[]): number => (lines.length > 0 ? Math.max(...lines.map((l) => measure(l, EDGE_TEXT))) : 0);

function noteMetrics(n: SeqNote, room = 0): NoteMetrics {
  return measureNote(n.note, Math.max(NOTE_MAX, room));
}

/** The participants and the messages are pieces that the actions of a scene name. */
const hasPieces = ({ format }: SequenceSpec): boolean => format !== undefined && format >= FORMAT_DATA;
const carried = (spec: SequenceSpec, m: SeqMessage): ReturnType<typeof bodyOf> => (hasPieces(spec) ? bodyOf(m.body, spec.bodies) : undefined);
const markWidth = (spec: SequenceSpec, m: SeqMessage): number => {
  const body = carried(spec, m);
  return body ? bodyMarkSize(body.format).width : 0;
};
/** What a message to itself takes at the right of its line. */
const selfWidth = (spec: SequenceSpec, m: SeqMessage): number => {
  const mark = markWidth(spec, m);
  const texts = SELF_W + 14 + linesWidth(labelLines(m.label));
  return mark > 0 ? Math.max(texts, SELF_MARK + mark) : texts;
};

interface Columns {
  index: Map<string, number>;
  cx: number[];
}

function columns(spec: SequenceSpec, heads: HeadMetrics[]): Columns {
  const index = new Map(spec.participants.map((p, i) => [p.id, i]));
  const n = spec.participants.length;
  const width = (i: number): number => heads[i]?.width ?? 0;
  const gaps = Array.from({ length: Math.max(0, n - 1) }, (_, i) => (width(i) + width(i + 1)) / 2 + COL_GAP);
  const needs: { a: number; b: number; need: number }[] = [];
  const at = (id: string): number => index.get(id) ?? 0;

  for (const m of messages(spec.steps)) {
    const a = at(m.from);
    const b = at(m.to);
    const w = linesWidth(labelLines(m.label));
    if (a === b) {
      if (a < n - 1) needs.push({ a, b: a + 1, need: selfWidth(spec, m) + 16 });
      continue;
    }
    const created = m.kind === 'create' ? width(b) / 2 : 0;
    needs.push({ a: Math.min(a, b), b: Math.max(a, b), need: Math.max(w, markWidth(spec, m)) + MSG_PAD + created });
  }
  for (const note of notes(spec.steps)) {
    const i = at(note.over[0] ?? '');
    const w = noteMetrics(note).width + 24;
    if (note.side === 'right' && i < n - 1) needs.push({ a: i, b: i + 1, need: w });
    if (note.side === 'left' && i > 0) needs.push({ a: i - 1, b: i, need: w });
  }

  needs.sort((x, y) => x.b - x.a - (y.b - y.a));
  for (const { a, b, need } of needs) {
    let have = 0;
    for (let i = a; i < b; i++) have += gaps[i] ?? 0;
    if (have >= need) continue;
    const add = (need - have) / (b - a);
    for (let i = a; i < b; i++) gaps[i] = (gaps[i] ?? 0) + add;
  }

  const cx: number[] = [width(0) / 2];
  for (let i = 1; i < n; i++) cx.push((cx[i - 1] ?? 0) + (gaps[i - 1] ?? 0));
  return { index, cx };
}

interface Span {
  x0: number;
  x1: number;
}

const join = (a: Span | undefined, b: Span | undefined): Span | undefined =>
  !a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1) };


class SequenceLayout {
  private readonly heads: HeadMetrics[];
  private readonly cols: Columns;
  private readonly createdAt = new Set<string>();
  private readonly stacks = new Map<string, number[]>();
  private readonly destroyed = new Map<string, number>();
  private readonly headTop = new Map<string, number>();
  private readonly headerH: number;
  private y: number;
  private num = 0;
  private messageCount = 0;
  private readonly frames: Frame[] = [];
  private readonly dividers: Divider[] = [];
  private readonly boxes: Box[] = [];
  private bars = '';
  private msgs = '';
  private readonly openHeads = new Map<string, string>();
  private noteSvg = '';
  private readonly kinds = new Set<MessageKind>();
  private readonly statuses = new Set<'prop' | 'risk'>();
  private usedBars = false;
  /** How far to the side the look of each participant takes it: its line and its messages go with it. */
  private readonly aside: number[];

  constructor(
    private readonly spec: SequenceSpec,
    private readonly brand: boolean,
  ) {
    this.heads = spec.participants.map(headMetrics);
    this.cols = columns(spec, this.heads);
    this.aside = spec.participants.map((_, i) => lookAt(spec.pieceLooks, `participants.${i}`)?.shiftX ?? 0);
    this.headerH = Math.max(...this.heads.map((h) => h.height));
    for (const m of messages(spec.steps)) if (m.kind === 'create') this.createdAt.add(m.to);
    for (const p of spec.participants) if (!this.createdAt.has(p.id)) this.headTop.set(p.id, 0);
    this.y = this.headerH + 26;
  }

  private col(id: string): number {
    const i = this.cols.index.get(id);
    if (i === undefined) throw new Error(serverTexts().render.noParticipant(id));
    return (this.cols.cx[i] ?? 0) + (this.aside[i] ?? 0);
  }

  /** The head of a participant that a message creates, where its look puts it. */
  private createdHead(id: string, top: number): Box {
    const i = this.cols.index.get(id) ?? 0;
    const { width, height } = this.head(id);
    return placedBox(lookAt(this.spec.pieceLooks, `participants.${i}`), { x: (this.cols.cx[i] ?? 0) - width / 2, y: top, width, height });
  }

  private head(id: string): HeadMetrics {
    const i = this.cols.index.get(id) ?? 0;
    return this.heads[i] as HeadMetrics;
  }

  private depth(id: string): number {
    return this.stacks.get(id)?.length ?? 0;
  }

  private edgeX(id: string, side: 1 | -1): number {
    const cx = this.col(id);
    const d = this.depth(id);
    return d === 0 ? cx : cx + BAR_STEP * (d - 1) + BAR * side;
  }

  private open(id: string, y: number): void {
    this.usedBars = true;
    this.stacks.set(id, [...(this.stacks.get(id) ?? []), y]);
  }

  private close(id: string, y: number): void {
    const stack = this.stacks.get(id);
    const start = stack?.pop();
    if (start === undefined) return;
    const cx = this.col(id) + BAR_STEP * (stack?.length ?? 0);
    this.bars += `<rect class="activation" x="${r(cx - BAR)}" y="${r(start)}" width="${BAR * 2}" height="${r(Math.max(8, y - start))}"/>`;
  }

  private span(steps: SeqStep[], list: string): Span | undefined {
    let out: Span | undefined;
    steps.forEach((s, i) => {
      out = join(out, this.stepSpan(s, `${list}.${i}`));
    });
    return out;
  }

  private blockSpan(b: SeqBlock, path: string): Span {
    const look = lookAt(this.spec.pieceLooks, path);
    let inner = this.span(b.steps, `${path}.steps`);
    b.else.forEach((e, k) => {
      inner = join(inner, this.span(e.steps, `${path}.else.${k}.steps`));
    });
    const all = this.cols.cx;
    const base = inner ?? { x0: Math.min(...all) - FRAME_PAD, x1: Math.max(...all) + FRAME_PAD };
    const head = tabWidth(b.block) + cornerRoom(look) + (b.label ? measure(guardText(b.label) ?? '', GUARD_TEXT) + 16 : 0) + 8;
    const elseW = Math.max(0, ...b.else.map((e) => measure(guardText(elseLabel(e.label, b.block)) ?? '', GUARD_TEXT) + 20));
    return { x0: base.x0, x1: Math.max(base.x1, base.x0 + head, base.x0 + elseW) };
  }

  private stepSpan(s: SeqStep, path: string): Span | undefined {
    if (isMessage(s)) {
      const a = this.col(s.from);
      const b = this.col(s.to);
      if (a === b) return { x0: a - FRAME_PAD, x1: a + selfWidth(this.spec, s) + 10 };
      const created = s.kind === 'create' ? this.head(s.to).width / 2 : 0;
      return { x0: Math.min(a, b) - FRAME_PAD - (b < a ? created : 0), x1: Math.max(a, b) + FRAME_PAD + (b > a ? created : 0) };
    }
    if (isNote(s)) {
      const box = this.noteBox(s, this.noteSize(s), 0);
      return { x0: box.x - 10, x1: box.x + box.width + 10 };
    }
    if (isBlock(s)) {
      const b = this.blockSpan(s, path);
      return { x0: b.x0 - FRAME_NEST, x1: b.x1 + FRAME_NEST };
    }
    return undefined;
  }

  private noteSize(n: SeqNote): NoteMetrics {
    if (n.side !== 'over' || n.over.length < 2) return noteMetrics(n);
    const xs = n.over.map((id) => this.col(id));
    return noteMetrics(n, Math.max(...xs) - Math.min(...xs) + 80);
  }

  private noteBox(n: SeqNote, m: NoteMetrics, y: number): Box {
    const xs = n.over.map((id) => this.col(id));
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    if (n.side === 'left') return { x: this.edgeX(n.over[0] ?? '', -1) - 10 - m.width, y, width: m.width, height: m.height };
    if (n.side === 'right') return { x: this.edgeX(n.over[0] ?? '', 1) + 10, y, width: m.width, height: m.height };
    const width = Math.max(m.width, hi - lo + 48, 90);
    return { x: (lo + hi) / 2 - width / 2, y, width, height: m.height };
  }

  run(): void {
    this.walk(this.spec.steps, 'steps');
  }

  private walk(steps: SeqStep[], list: string): void {
    steps.forEach((s, i) => {
      const path = `${list}.${i}`;
      if (isMessage(s)) this.message(s, path);
      else if (isNote(s)) this.note(s, path);
      else if (isBlock(s)) this.block(s, path);
      else this.divider(s.divider, path);
    });
  }

  private divider(label: string, path: string): void {
    this.dividers.push({ path, y: this.y + 8, label });
    this.y += 34;
  }

  private note(n: SeqNote, path: string): void {
    const m = this.noteSize(n);
    const b = this.noteBox(n, m, this.y);
    this.noteSvg += partGroup(path, b, `<g class="sq-note">${foldedNote(b, m.lines)}</g>`);
    this.boxes.push(b);
    this.y += m.height + 16;
  }

  private block(b: SeqBlock, path: string): void {
    const span = this.blockSpan(b, path);
    // Its tab over the border takes some of the room above.
    this.y += titleOver(lookAt(this.spec.pieceLooks, path)) / 2;
    const frame: Frame = { path, kind: b.block, label: b.label, x0: span.x0, x1: span.x1, y0: this.y, y1: 0, sections: [] };
    this.frames.push(frame);
    this.y += TAB_H + 14;
    this.walk(b.steps, `${path}.steps`);
    b.else.forEach((e, k) => {
      const branch = `${path}.else.${k}`;
      frame.sections.push({ path: branch, y: this.y, label: elseLabel(e.label, b.block) });
      this.y += SECTION_H;
      this.walk(e.steps, `${branch}.steps`);
    });
    frame.y1 = this.y;
    this.y += 16;
  }

  private message(m: SeqMessage, path: string): void {
    this.kinds.add(m.kind);
    if (m.status === 'prop' || m.status === 'risk') this.statuses.add(m.status);
    const lines = labelLines(m.label);
    const labelH = lines.length * EDGE_LINE_H;
    const self = m.from === m.to;
    const create = m.kind === 'create' && !this.headTop.has(m.to);
    const target = this.head(m.to);
    const arrowY = this.y + (create ? Math.max(labelH + LABEL_LIFT + 2, target.height / 2 + 2) : labelH + LABEL_LIFT + 2);
    const cls = `sq-msg sq-k-${m.kind}${m.status === 'prop' || m.status === 'risk' ? ` sq-${m.status}` : ''}`;
    const style = HEAD_OF[m.kind];
    const body = carried(this.spec, m);
    let over = '';

    if (self) {
      const x = this.edgeX(m.from, 1);
      if (m.activate) this.open(m.from, arrowY + SELF_H - 4);
      const back = this.edgeX(m.from, 1);
      if (m.deactivate) this.close(m.from, arrowY + SELF_H);
      const pts = `M${r(x)} ${r(arrowY)}H${r(x + SELF_W)}Q${r(x + SELF_W + 6)} ${r(arrowY)} ${r(x + SELF_W + 6)} ${r(arrowY + 6)}V${r(arrowY + SELF_H - 6)}Q${r(x + SELF_W + 6)} ${r(arrowY + SELF_H)} ${r(x + SELF_W)} ${r(arrowY + SELF_H)}H${r(back + 2)}`;
      if (lines.length > 0) {
        const at = selfLabel(m.labelAt ?? 0, x, arrowY, (lines.length - 1) * EDGE_LINE_H);
        over += edgeLabel(at.x, at.y, lines, 'start');
      }
      const box: Box = { x, y: arrowY - labelH - LABEL_LIFT, width: selfWidth(this.spec, m), height: labelH + SELF_H + LABEL_LIFT };
      this.boxes.push(box);
      if (this.spec.autonumber) over += this.number(x, arrowY);
      if (body) over += bodyMark(body, { x: x + SELF_MARK + bodyMarkSize(body.format).width / 2, y: arrowY + SELF_H / 2 });
      const right = x + SELF_W + 6;
      const points = [{ x, y: arrowY }, { x: right, y: arrowY }, { x: right, y: arrowY + SELF_H }, { x: back, y: arrowY + SELF_H }];
      this.msgs += partGroup(path, box, this.drawn(path, m, cls, { d: pts, points, head: arrowHead(style, back, arrowY + SELF_H, -1) }, over));
      this.y = arrowY + SELF_H + ROW_GAP + (lines.length > 0 && (m.labelAt ?? 0) > 0.75 ? labelH : 0);
      return;
    }

    const dir: 1 | -1 = this.col(m.to) > this.col(m.from) ? 1 : -1;
    const x1 = this.edgeX(m.from, dir);
    if (m.deactivate) this.close(m.from, arrowY);
    let x2: number;
    if (create) {
      const top = arrowY - target.height / 2;
      this.headTop.set(m.to, top);
      const head = this.createdHead(m.to, top);
      // One that its look takes up or down leaves the message at its line.
      const isInFront = arrowY >= head.y && arrowY <= head.y + head.height;
      x2 = this.col(m.to) - (isInFront ? (dir * head.width) / 2 : 0);
      if (m.activate) this.open(m.to, Math.max(arrowY, head.y + head.height));
    } else {
      if (m.activate) this.open(m.to, arrowY - 4);
      x2 = this.edgeX(m.to, dir === 1 ? -1 : 1);
    }
    const lineEnd = style === 'filled' ? x2 - dir * 6 : x2 - dir;
    if (m.kind === 'destroy') {
      over += destroyMark(this.col(m.to), arrowY);
      while (this.depth(m.to) > 0) this.close(m.to, arrowY);
      this.destroyed.set(m.to, arrowY);
    }
    const lx = m.labelAt !== undefined ? x1 + (x2 - x1) * m.labelAt : this.spec.autonumber ? (x1 + x2) / 2 + dir * NUM_R : (x1 + x2) / 2;
    if (lines.length > 0) over += edgeLabel(lx, arrowY - LABEL_LIFT - (lines.length - 1) * EDGE_LINE_H, lines, 'middle');
    if (this.spec.autonumber) over += this.number(x1 + dir * (NUM_R + 1), arrowY);
    if (body) over += bodyMark(body, { x: (x1 + x2) / 2, y: arrowY + MARK_DROP });
    const half = linesWidth(lines) / 2;
    const left = Math.min(x1, x2, lx - half);
    const top = arrowY - Math.max(LABEL_LIFT + labelH, NUM_R + 1);
    const box: Box = { x: left, y: top, width: Math.max(x1, x2, lx + half) - left, height: arrowY + (body ? MARK_DROP + bodyMarkSize(body.format).height / 2 : NUM_R + 1) - top };
    // Near one of its ends it can go out of what the others take.
    if (m.labelAt !== undefined) this.boxes.push(box);
    const line = { d: `M${r(x1)} ${r(arrowY)}H${r(lineEnd)}`, hit: `M${r(x1)} ${r(arrowY)}H${r(x2)}`, points: [{ x: x1, y: arrowY }, { x: x2, y: arrowY }], head: arrowHead(style, x2, arrowY, dir) };
    this.msgs += partGroup(path, box, this.drawn(path, m, cls, line, over));
    this.y = (create ? arrowY + Math.max(target.height / 2, body ? MARK_ROOM : 0) : arrowY + (body ? MARK_ROOM : 0)) + ROW_GAP;
  }

  /** A message as today, or as a connection that a scene can move: its line, its hit area and all that is over it, apart. */
  private drawn(path: string, m: SeqMessage, cls: string, { d, hit = d, points, head }: { d: string; hit?: string; points: Point[]; head: string }, over: string): string {
    const index = this.messageCount++;
    if (!hasPieces(this.spec)) return `<g class="${cls}"><path class="oak-hit" d="${hit}"/><path class="${LINE_CLASS[m.kind]}" d="${d}"/>${head}${over}</g>`;
    const way = roundedPathData(points);
    const line = connectionClass(m.kind, m.status);
    const kind = (this.spec.format ?? 1) < FORMAT_FIVE ? undefined : openKind(m.kind, m.status);
    if (kind) {
      const look = lookAt(this.spec.pieceLooks, path);
      const own = withOpenEnd(points, 'sq', { width: look?.weight === undefined ? KIND_WIDTH[kind] : weightPx(look.weight, WEIGHT_WIDTH), color: paintHex(look?.color) ?? KIND_COLOR[kind] });
      this.openHeads.set(own.marker.id, own.marker.svg);
      return `<g class="oak-msg ${cls}" data-index="${index}" data-from="${esc(m.from)}" data-to="${esc(m.to)}"><path class="${line}" style="marker-end:url(#${own.marker.id})" d="${roundedPathData(own.points)}"/><path class="oak-hit" d="${way}"/>${over && `<g class="oak-msg-over">${over}</g>`}</g>`;
    }
    return `<g class="oak-msg ${cls}" data-index="${index}" data-from="${esc(m.from)}" data-to="${esc(m.to)}"><path class="${connectionClass(m.kind, m.status)}" d="${way}"/><path class="oak-hit" d="${way}"/>${over && `<g class="oak-msg-over">${over}</g>`}</g>`;
  }

  private number(x: number, y: number): string {
    this.num += 1;
    return `<circle class="sq-num" cx="${r(x)}" cy="${r(y)}" r="${NUM_R}"/>${text(x, y + 3.2, String(this.num), 'sq-num-t', 'middle')}`;
  }

  render(): RenderedDiagram {
    this.run();
    const endY = this.y + 6;
    for (const p of this.spec.participants) while (this.depth(p.id) > 0) this.close(p.id, Math.min(endY - 6, this.destroyed.get(p.id) ?? Infinity));

    let heads = '';
    let lifelines = '';
    this.spec.participants.forEach((p: Participant, i) => {
      const m = this.heads[i] as HeadMetrics;
      const cx = this.cols.cx[i] ?? 0;
      const created = this.createdAt.has(p.id);
      const top = this.headTop.get(p.id) ?? 0;
      const y = !created && p.kind === 'actor' ? this.headerH - m.height : top;
      const b: Box = { x: cx - m.width / 2, y, width: m.width, height: created || p.kind === 'actor' ? m.height : this.headerH };
      this.boxes.push(b);
      heads += `<g class="oak-node" data-id="${esc(p.id)}" ${dataBox(b)} data-path="participants.${i}">${headHit(b)}${drawHead(p, m, b, this.brand, hasPieces(this.spec))}</g>`;
      const look = lookAt(this.spec.pieceLooks, `participants.${i}`);
      const seen = placedBox(look, b);
      const x = cx + (this.aside[i] ?? 0);
      const under = look ? (rayHitRotatedBox({ x, y: seen.y + seen.height + seen.width }, { x: 0, y: -1 }, seen, look.rotate ?? 0)?.y ?? seen.y + seen.height) : b.y + b.height;
      const bottom = Math.max(under, this.destroyed.get(p.id) ?? endY);
      lifelines += `<g class="sq-life" data-life="participants.${i}"><path class="lifeline" d="M${r(x)} ${r(under)}V${r(bottom)}"/></g>`;
    });

    const framed = this.frames.map(frameSvg);
    const frames = framed.map((f) => f.back).join('');
    const tabs = framed.map((f) => f.front).join('');
    const area = bounds([...this.boxes, ...this.frames.map((f) => ({ x: f.x0, y: f.y0, width: f.x1 - f.x0, height: f.y1 - f.y0 })), { x: 0, y: 0, width: 1, height: endY }], 0);
    const dividers = this.dividers.map((d) => dividerSvg(d, area)).join('');

    const frame = bounds([area], 12);
    frame.width = Math.ceil(frame.width);
    frame.height = Math.ceil(frame.height);
    const defs = this.openHeads.size > 0 ? `<defs>${[...this.openHeads.values()].join('')}</defs>` : '';
    const body = defs + frames + lifelines + dividers + this.bars + tabs + this.msgs + this.noteSvg + heads;
    return {
      svg: svgDoc(frame.width, frame.height, body, { x: frame.x, y: frame.y, kind: 'sequence' }),
      width: frame.width,
      height: frame.height,
      legend: this.spec.legend ? legendHtml(this.legend()) : '',
    };
  }

  private legend(): LegendItem[] {
    const order: MessageKind[] = ['sync', 'async', 'reply', 'create', 'destroy'];
    const items = order.filter((k) => this.kinds.has(k)).map(messageLegend);
    if (this.usedBars) items.push(legendBox('activation', 'Activación'));
    for (const s of ['prop', 'risk'] as const) if (this.statuses.has(s)) items.push(statusLegend(s));
    if (this.spec.participants.some((p) => p.kind === 'external')) items.push(legendBox('n-ext', 'Participante externo'));
    if (this.spec.participants.some((p) => p.status === 'prop')) items.push(legendBox('n-prop', 'Participante propuesto'));
    if (this.spec.participants.some((p) => p.status === 'risk')) items.push(legendBox('n-risk', 'Participante en riesgo'));
    return items;
  }
}

/** Invisible box under a participant head so open shapes (actor) are clickable on the canvas. */
const headHit = (b: { x: number; y: number; width: number; height: number }): string =>
  `<rect x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" fill="transparent" stroke="none"/>`;

export async function renderSequence(spec: SequenceSpec): Promise<RenderedDiagram> {
  refuseWrong(spec, sequenceIssues);
  return new SequenceLayout(spec, spec.iconColor === 'brand').render();
}
