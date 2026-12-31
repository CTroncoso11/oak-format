import { dslTexts } from '../../i18n/dsl.js';
import { arrowHint, nearHint, type Hint } from '../hints.js';
import { flatten, formatText, formatWord, looksLikeArrow, type SourceLine } from '../lexer.js';
import { isArrowTok, isPunct, writeAttrs, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { isObject, list, type FieldTable, type JsonObject, type JsonValue } from '../values.js';
import { BLOCK_KINDS, MESSAGE_KINDS, NOTE_SIDES, PARTICIPANT_KINDS, STATUSES, includes } from '../vocab.js';
import { readOnlyLink } from './links.js';
import { asRecord, declLine, idOf, join, readDeclTail, readLinkTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

const PARTICIPANT: FieldTable = { label: 'str', kind: { enum: PARTICIPANT_KINDS }, tech: 'str', icon: 'str', status: { enum: STATUSES } };
const PARTICIPANT_4: FieldTable = { ...PARTICIPANT, as: 'str' };
const MESSAGE: FieldTable = { label: 'str', kind: { enum: MESSAGE_KINDS }, activate: 'bool', deactivate: 'bool', status: { enum: STATUSES }, labelAt: 'num' };
const MESSAGE_3: FieldTable = { ...MESSAGE, body: 'str' };
const NOTE: FieldTable = { note: 'str', over: 'strs', side: { enum: NOTE_SIDES } };
const DIVIDER: FieldTable = { divider: 'str' };
const BLOCK: FieldTable = { label: 'str', block: { enum: BLOCK_KINDS }, steps: 'any', else: 'any' };
const ELSE: FieldTable = { label: 'str', steps: 'any' };

const ARROW_KIND: Record<string, string | undefined> = { '->': undefined, '->>': 'async', '-->': 'reply', '-->>': 'reply' };
const KIND_ARROW: Record<string, string> = { async: '->>', reply: '-->' };

const word = (line: SourceLine | undefined): string | undefined => (line?.tokens[0]?.kind === 'word' && !isArrowTok(line.tokens[1]) ? line.tokens[0].value : undefined);

function readParticipant(doc: DocParser, line: SourceLine, kw: string): void {
  const participants = list(doc.data, 'participants');
  const path: Path = ['participants', participants.length];
  const id = idOf(line.tokens[1]);
  if (id === undefined) {
    doc.error(line, dslTexts().sequence.missingId(kw), line.tokens[0]);
    return;
  }
  const p: JsonObject = { id };
  if (kw !== 'participant') p.kind = kw;
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, line.tokens[1]);
  readDeclTail(doc, line, 2, p, path, 'label', doc.dress(doc.hasFour ? PARTICIPANT_4 : PARTICIPANT, 'piece'), dslTexts().what.participant);
  participants.push(p);
}

function readNote(doc: DocParser, line: SourceLine, obj: JsonObject, path: Path): void {
  const t = line.tokens;
  let i = 1;
  const a = t[1];
  if (a?.kind === 'word' && a.value === 'over') {
    obj.side = 'over';
    i = 2;
  } else if (a?.kind === 'word' && (a.value === 'left' || a.value === 'right') && t[2]?.kind === 'word' && t[2].value === 'of') {
    obj.side = a.value;
    i = 3;
  }
  const tail = doc.tail(line, i, false);
  let colon = i;
  while (colon < tail.end && !isPunct(t[colon], ':')) colon++;
  const over: JsonValue[] = [];
  for (let k = i; k < colon; k++) {
    const tok = t[k];
    if (isPunct(tok, ',')) continue;
    const id = idOf(tok);
    if (id === undefined) doc.error(line, dslTexts().sequence.expectedParticipantId, tok);
    else {
      doc.mark([...path, 'over', over.length], line, tok);
      over.push(id);
    }
  }
  obj.over = over;
  const text = colon < tail.end ? doc.text(line, colon + 1, tail.end) : undefined;
  if (text === undefined) doc.error(line, dslTexts().sequence.missingNoteText, t[tail.end - 1]);
  obj.note = text ?? '';
  doc.applyAttrs(line, tail.attrs, doc.dress(NOTE, 'piece'), obj, path, dslTexts().what.note);
}

function readMessage(doc: DocParser, line: SourceLine, steps: JsonValue[], stepPath: Path): void {
  const t = line.tokens;
  const arrow = t[1]?.value ?? '';
  const from = idOf(t[0]);
  const to = idOf(t[2]);
  if (!(arrow in ARROW_KIND) || from === undefined || to === undefined) {
    doc.error(line, arrow in ARROW_KIND ? dslTexts().sequence.incompleteMessage : dslTexts().sequence.badArrow(arrow), t[1], undefined, [], [arrow in ARROW_KIND ? undefined : arrowHint(t[1], '->', '->')]);
    return;
  }
  const msg: JsonObject = { from, to };
  const kind = ARROW_KIND[arrow];
  if (kind !== undefined) msg.kind = kind;
  doc.mark(stepPath, line);
  doc.mark([...stepPath, 'from'], line, t[0]);
  doc.mark([...stepPath, 'to'], line, t[2]);
  readLinkTail(doc, line, 3, msg, stepPath, doc.dress(doc.hasData ? MESSAGE_3 : MESSAGE, 'link'), dslTexts().what.message);
  steps.push(msg);
}

function readSimple(doc: DocParser, line: SourceLine, steps: JsonValue[], path: Path): void {
  doc.consume(line);
  const t = line.tokens;
  const stepPath: Path = [...path, steps.length];
  const w = word(line);
  if (isArrowTok(t[1])) {
    readOnlyLink(doc, line, (own) => readMessage(doc, own, steps, stepPath));
  } else if (w === 'note') {
    const note: JsonObject = {};
    doc.mark(stepPath, line);
    readNote(doc, line, note, stepPath);
    steps.push(note);
  } else if (w === 'divider') {
    const div: JsonObject = {};
    doc.mark(stepPath, line);
    readDeclTail(doc, line, 1, div, stepPath, 'divider', doc.dress(DIVIDER, 'piece'), dslTexts().what.divider);
    if (div.divider === undefined) {
      doc.error(line, dslTexts().sequence.missingDividerText, t[0]);
      div.divider = '';
    }
    steps.push(div);
  } else if (w !== undefined && includes(PARTICIPANT_KINDS, w)) readParticipant(doc, line, w);
  else
    doc.error(line, dslTexts().sequence.expectedStatement(BLOCK_KINDS.join(', '), t[0]?.value ?? ''), t[0], undefined, [], [looksLikeArrow(t[1]?.value ?? '') ? arrowHint(t[1], '->', '->') : nearHint(t[0], [...PARTICIPANT_KINDS, ...BLOCK_KINDS, 'note', 'divider', 'else', 'end'])]);
}

/** How many of the blocks in these lines would take an `end` written after them. */
function openBlocks(lines: readonly SourceLine[]): number {
  /** For each one, whether its lines are further in: then it also ends at the next line. */
  const open: boolean[] = [];
  for (const line of lines) {
    const w = word(line);
    if (w === 'end') open.pop();
    else if (w === 'else') {
      if (open.length > 0) open[open.length - 1] = line.children.length > 0;
    } else {
      while (open.at(-1)) open.pop();
      if (w !== undefined && includes(BLOCK_KINDS, w)) open.push(line.children.length > 0);
    }
  }
  return open.length;
}

/** Every line after the block is its own, so it ends with the last of them. */
function endHint(lines: readonly SourceLine[], line: SourceLine): Hint | undefined {
  const last = flatten([...lines]).at(-1);
  const at = last?.raw.length ?? 0;
  // A line of the block can be less far in than its first one, and `end` is not inside of it.
  const [least = line] = [line, ...lines.slice(-1)].sort((a, b) => a.indent - b.indent);
  const end = `\n${least.raw.slice(0, least.tokens[0]?.start)}end`;
  const ends = 1 + openBlocks(lines.slice(lines.indexOf(line) + 1));
  return last && { kind: 'close', text: 'end', edits: [{ line: last.no, from: at, to: at, insert: end.repeat(ends) }] };
}

function readBlock(doc: DocParser, lines: SourceLine[], i: number, steps: JsonValue[], path: Path): number {
  const line = lines[i];
  if (!line) return i + 1;
  doc.consume(line);
  const blockPath: Path = [...path, steps.length];
  const block: JsonObject = { block: line.tokens[0]?.value ?? '', steps: [] };
  doc.mark(blockPath, line);
  readDeclTail(doc, line, 1, block, blockPath, 'label', doc.dress(BLOCK, 'zone'), dslTexts().what.block);
  steps.push(block);
  let section = list(block, 'steps');
  let sectionPath: Path = [...blockPath, 'steps'];
  let indented = line.children.length > 0;
  readSteps(doc, line.children, section, sectionPath);
  i++;
  for (;;) {
    const next = lines[i];
    const w = word(next);
    if (!next) {
      if (!indented) doc.error(line, dslTexts().sequence.missingEnd(String(block.block)), line.tokens[0], undefined, [], [endHint(lines, line)]);
      return i;
    }
    if (w === 'end') {
      doc.consume(next);
      if (next.tokens.length > 1) doc.error(next, dslTexts().sequence.endAlone, next.tokens[1]);
      return i + 1;
    }
    if (w === 'else') {
      doc.consume(next);
      const elses = list(block, 'else');
      const elsePath: Path = [...blockPath, 'else', elses.length];
      const branch: JsonObject = { steps: [] };
      doc.mark(elsePath, next);
      readDeclTail(doc, next, 1, branch, elsePath, 'label', doc.dress(ELSE, 'zone'), dslTexts().what.elseBranch);
      elses.push(branch);
      section = list(branch, 'steps');
      sectionPath = [...elsePath, 'steps'];
      indented = next.children.length > 0;
      readSteps(doc, next.children, section, sectionPath);
      i++;
      continue;
    }
    if (indented) return i;
    i = readOne(doc, lines, i, section, sectionPath);
  }
}

function readOne(doc: DocParser, lines: SourceLine[], i: number, steps: JsonValue[], path: Path): number {
  const line = lines[i];
  if (!line) return i + 1;
  const w = word(line);
  if (w !== undefined && includes(BLOCK_KINDS, w)) return readBlock(doc, lines, i, steps, path);
  if (w === 'else' || w === 'end') {
    doc.consume(line);
    doc.error(line, dslTexts().sequence.noOpenBlock(w, BLOCK_KINDS.join(', ')), line.tokens[0]);
  } else readSimple(doc, line, steps, path);
  readSteps(doc, line.children, steps, path);
  return i + 1;
}

function readSteps(doc: DocParser, lines: SourceLine[], steps: JsonValue[], path: Path): void {
  let i = 0;
  while (i < lines.length) i = readOne(doc, lines, i, steps, path);
}

/* ---------- writing ---------- */

function writeStep(w: DocWriter, raw: unknown, depth: number): void {
  if (!isObject(raw)) return;
  if ('block' in raw) {
    const known = includes(BLOCK_KINDS, raw.block);
    w.line(depth, declLine([known ? String(raw.block) : 'opt'], raw.label, raw, w.dress(BLOCK, 'zone'), { labelKey: 'label', skip: known ? ['block'] : [], structural: ['steps', 'else'] }));
    for (const s of listOf(raw.steps)) writeStep(w, s, depth + 1);
    for (const e of listOf(raw.else)) {
      const branch = asRecord(e);
      w.line(depth, declLine(['else'], branch.label, branch, w.dress(ELSE, 'zone'), { labelKey: 'label', structural: ['steps'] }));
      for (const s of listOf(branch.steps)) writeStep(w, s, depth + 1);
    }
    w.line(depth, 'end');
  } else if ('note' in raw) {
    const side = includes(NOTE_SIDES, raw.side) ? raw.side : undefined;
    const ids = Array.isArray(raw.over) && raw.over.every((o) => typeof o === 'string') ? raw.over : undefined;
    const idText = ids?.map((id, k) => (k === 0 && side === undefined && includes(NOTE_SIDES, id) ? JSON.stringify(id) : formatWord(id))).join(', ');
    const sidePart = side === undefined ? undefined : side === 'over' ? 'over' : `${side} of`;
    const text = typeof raw.note === 'string' ? `: ${formatText(raw.note)}` : undefined;
    const skip = [...(side ? ['side'] : []), ...(ids ? ['over'] : []), ...(text ? ['note'] : [])];
    w.line(depth, join('note', sidePart, idText, text, writeAttrs(raw, w.dress(NOTE, 'piece'), { skip })));
  } else if ('divider' in raw) {
    const text = typeof raw.divider === 'string' ? formatText(raw.divider) : undefined;
    w.line(depth, join('divider', text, writeAttrs(raw, w.dress(DIVIDER, 'piece'), { skip: text ? ['divider'] : [] })));
  } else {
    const arrow = raw.kind === undefined ? '->' : typeof raw.kind === 'string' && Object.hasOwn(KIND_ARROW, raw.kind) ? KIND_ARROW[raw.kind] : undefined;
    const label = typeof raw.label === 'string' ? `: ${formatText(raw.label)}` : undefined;
    const skip = ['from', 'to', ...(arrow && raw.kind !== undefined ? ['kind'] : []), ...(label ? ['label'] : [])];
    w.line(depth, join(formatWord(String(raw.from)), arrow ?? '->', formatWord(String(raw.to)), label, writeAttrs(raw, w.dress(w.hasData ? MESSAGE_3 : MESSAGE, 'link'), { skip })));
  }
}

export const sequence: Family = {
  directives: { autonumber: 'bool' },
  bodyKeys: ['participants', 'steps'],
  keywords: [...PARTICIPANT_KINDS, ...BLOCK_KINDS, 'note', 'divider', 'else', 'end'],
  parse(lines, doc) {
    list(doc.data, 'participants');
    readSteps(doc, lines, list(doc.data, 'steps'), ['steps']);
  },
  write(w) {
    for (const raw of listOf(w.data.participants)) {
      const p = asRecord(raw);
      const kw = includes(PARTICIPANT_KINDS, p.kind) && p.kind !== 'participant' ? p.kind : 'participant';
      w.line(0, declLine([kw, formatWord(String(p.id))], p.label, p, w.dress(w.hasFour ? PARTICIPANT_4 : PARTICIPANT, 'piece'), { labelKey: 'label', skip: kw === 'participant' ? ['id'] : ['id', 'kind'] }));
    }
    w.blank();
    for (const s of listOf(w.data.steps)) writeStep(w, s, 0);
  },
};
