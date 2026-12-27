import { dslTexts } from '../i18n/dsl.js';
import { formatText, formatWord, quote, type SourceLine, type Token } from './lexer.js';
import { areWritableActions, readActions, readTargets, writeActions } from './actions.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { STEP_KEYS } from '../model/scene/rules.js';
import { isArrowTok, isPunct, suggest, type Out, type Path } from './context.js';
import type { DocParser, DocWriter } from './document.js';
import { DURATION, durationMs, formatDuration } from '../model/duration.js';
import { fixesTime, nearHint, removes } from './hints.js';
import { isObject, type JsonObject } from './values.js';
import { MOTION_PRESETS } from '../model/kinds.js';
import { includes } from './vocab.js';

/**
 * Playback script, the same top-level block in every diagram type.
 *   animate build 8s loop
 *     step a, b
 *     step a -> c : "Etiqueta" hold 2s
 *       send pedido a -> c
 * A step without pieces has a text or actions (actions.ts).
 */
export const ANIMATE_KEYWORD = 'animate';

const HEADER_KEYS = new Set(['preset', 'durationMs', 'loop', 'steps']);

export function isAnimateLine(line: SourceLine): boolean {
  const first = line.tokens[0];
  return first?.kind === 'word' && first.value === ANIMATE_KEYWORD && !isArrowTok(line.tokens[1]);
}

function readDuration(text: string): number | undefined {
  const ms = durationMs(text);
  return ms === 0 ? undefined : ms;
}

interface StepItems {
  ids: string[];
  edges: { from: string; to: string }[];
}

function readItems(doc: DocParser, line: SourceLine, end: number, path: Path): StepItems | undefined {
  const written = readTargets(doc, line, 1, end);
  if (!written) return undefined;
  const targets = written.map(({ target }) => target);
  const ids = targets.flatMap((target) => (typeof target === 'string' ? [target] : [target.from, target.to]));
  const names = written.flatMap(({ first, last }) => (first === last ? [first] : [first, last]));
  const known = [...new Set(ids)];
  known.forEach((id, i) => doc.mark([...path, 'ids', i], line, names.find(({ value }) => value === id)));
  written.filter(({ target }) => typeof target !== 'string').forEach(({ first, last }, i) => doc.mark([...path, 'edges', i], line, first, last));
  return { ids: known, edges: targets.flatMap((target) => (typeof target === 'string' ? [] : [target])) };
}

export function readStep(doc: DocParser, line: SourceLine, steps: JsonObject[], stepPath: Path): void {
  const t = line.tokens;
  const word = t[0];
  doc.consume(line);
  if (!(word?.kind === 'word' && word.value === 'step')) {
    doc.error(line, dslTexts().animate.onlySteps(word?.value ?? ''), word, undefined, [], [nearHint(word, ['step'])]);
    return;
  }
  const actions = readActions(doc, line.children, [...stepPath, 'actions']);
  const step: JsonObject = {};
  doc.mark(stepPath, line);
  let end = t.length;
  const holdWord = t[end - 2];
  if (holdWord?.kind === 'word' && holdWord.value === 'hold' && t[end - 1]) {
    const hold = t[end - 1];
    const ms = readDuration(hold?.value ?? '');
    if (ms === undefined) doc.error(line, dslTexts().animate.badHold(hold?.value ?? ''), hold, undefined, [], [hold && fixesTime(hold)]);
    else {
      step.holdMs = ms;
      doc.mark([...stepPath, 'holdMs'], line, hold);
    }
    end -= 2;
  } else if (holdWord === undefined || !isPunct(holdWord, ':')) {
    const last = t[end - 1];
    if (last?.kind === 'word' && last.value === 'hold' && end > 2) {
      doc.error(line, dslTexts().animate.missingHold, last);
      end -= 1;
    }
  }
  let colon = -1;
  for (let k = 1; k < end; k++) {
    if (isPunct(t[k], ':')) {
      colon = k;
      break;
    }
  }
  const itemsEnd = colon >= 0 ? colon : end;
  const hasItems = itemsEnd > 1;
  if (!hasItems && colon < 0 && line.children.length === 0) {
    doc.error(line, dslTexts().animate.missingStepId, t[0]);
    return;
  }
  const items = readItems(doc, line, itemsEnd, stepPath);
  if (colon >= 0) {
    const text = doc.text(line, colon + 1, end);
    const mark = t[colon];
    if (text === undefined) doc.error(line, dslTexts().animate.missingLabel, mark, undefined, [], [mark && (hasItems || actions.length > 0) ? removes(line, mark) : undefined]);
    else {
      step.label = text;
      doc.mark([...stepPath, 'label'], line, t[colon + 1], t[end - 1]);
    }
  }
  if (!items || (!hasItems && step.label === undefined && actions.length === 0)) return;
  if (hasItems) doc.mark([...stepPath, 'ids'], line, t[1], t[itemsEnd - 1]);
  steps.push({ ...(hasItems ? { ids: items.ids } : {}), ...(items.edges.length > 0 ? { edges: items.edges } : {}), ...step, ...(actions.length > 0 ? { actions } : {}) });
}

export function readAnimate(doc: DocParser, line: SourceLine): void {
  doc.consume(line);
  const t = line.tokens;
  const block: JsonObject = {};
  doc.data.animate = block;
  doc.mark(['animate'], line);
  const seen = new Set<string>();
  for (const tok of t.slice(1)) {
    const once = (key: string): boolean => {
      if (!seen.has(key)) {
        seen.add(key);
        return true;
      }
      doc.error(line, dslTexts().animate.repeated(tok.value), tok, undefined, [], [removes(line, tok)]);
      return false;
    };
    if (tok.kind === 'word' && includes(MOTION_PRESETS, tok.value)) {
      if (once('preset')) {
        block.preset = tok.value;
        doc.mark(['animate', 'preset'], line, tok);
      }
    } else if (tok.kind === 'word' && (tok.value === 'loop' || tok.value === 'once')) {
      if (once('loop')) {
        block.loop = tok.value === 'loop';
        doc.mark(['animate', 'loop'], line, tok);
      }
    } else if (tok.kind === 'word' && DURATION.test(tok.value)) {
      const ms = readDuration(tok.value);
      if (ms === undefined) doc.error(line, dslTexts().animate.zeroDuration(tok.value), tok);
      else if (once('durationMs')) {
        block.durationMs = ms;
        doc.mark(['animate', 'durationMs'], line, tok);
      }
    } else {
      const options = [...MOTION_PRESETS, 'loop', 'once'];
      doc.error(line, dslTexts().animate.unknownWord(tok.value, options.join(', '), suggest(tok.value, options)), tok, undefined, [], [fixesTime(tok)]);
    }
  }
  const steps: JsonObject[] = [];
  for (const child of line.children) readStep(doc, child, steps, ['animate', 'steps', steps.length]);
  if (steps.length > 0) block.steps = steps;
}

/* ---------- writing ---------- */

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isMs = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
const isTok = (v: unknown): v is Token['value'] => isStr(v);
const HOLD_WORD = /(^|\s)hold(\s|$)/;
const stepWord = (id: string): string => (id === 'hold' ? quote(id) : formatWord(id));
const stepLabel = (label: string): string => (HOLD_WORD.test(label) ? quote(label) : formatText(label));

type StepItem = string | { from: string; to: string };

/** The boxes and arrows of a step in the order that reads back as the same `ids` and `edges`. */
function stepItems(step: Record<string, unknown>): StepItem[] | undefined {
  const ids = step.ids;
  if (ids === undefined && step.edges === undefined) return [];
  const rawEdges = step.edges ?? [];
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isTok) || new Set(ids).size !== ids.length || !Array.isArray(rawEdges)) return undefined;
  const edges: { from: string; to: string }[] = [];
  for (const e of rawEdges) {
    if (!isObject(e) || !isTok(e.from) || !isTok(e.to) || Object.keys(e).length !== 2) return undefined;
    if (!ids.includes(e.from) || !ids.includes(e.to)) return undefined;
    edges.push({ from: e.from, to: e.to });
  }
  const items: StepItem[] = [];
  const read: string[] = [];
  const readPlain = (end: number): void => {
    const plain = ids.slice(read.length, end);
    items.push(...plain);
    read.push(...plain);
  };
  for (const edge of edges) {
    const unread = (): string[] => [...new Set([edge.from, edge.to])].filter((id) => !read.includes(id));
    while (!unread().every((id, i) => id === ids[read.length + i])) readPlain(read.length + 1);
    const added = unread();
    items.push(edge);
    read.push(...added);
  }
  readPlain(ids.length);
  return items;
}

export function isWritableStep(raw: unknown, hasData = true): raw is Record<string, unknown> {
  if (!isObject(raw)) return false;
  if (Object.keys(raw).some((k) => !STEP_KEYS.includes(k))) return false;
  if (raw.label !== undefined && typeof raw.label !== 'string') return false;
  if (raw.holdMs !== undefined && !isMs(raw.holdMs)) return false;
  if (Array.isArray(raw.edges) && raw.edges.length === 0) return false;
  if (raw.actions !== undefined && !areWritableActions(raw.actions, hasData)) return false;
  if (raw.ids === undefined && raw.label === undefined && raw.actions === undefined) return false;
  return stepItems(raw) !== undefined;
}

/** True when `animate` can be written as an `animate` block; otherwise the caller falls back to `set animate: {...}`. */
export function animateKeys(data: Record<string, unknown>, format: number): string[] {
  const a = data.animate;
  if (!isObject(a) || Object.keys(a).some((k) => !HEADER_KEYS.has(k))) return [];
  if (a.preset !== undefined && !includes(MOTION_PRESETS, a.preset)) return [];
  if (a.durationMs !== undefined && !isMs(a.durationMs)) return [];
  if (a.loop !== undefined && typeof a.loop !== 'boolean') return [];
  if (a.steps !== undefined && !(Array.isArray(a.steps) && a.steps.length > 0 && a.steps.every((step) => isWritableStep(step, format >= FORMAT_DATA)))) return [];
  return [ANIMATE_KEYWORD];
}

export function writeAnimate(w: DocWriter): void {
  if (animateKeys(w.data, w.format).length === 0 || !isObject(w.data.animate)) return;
  const a = w.data.animate;
  const head = [ANIMATE_KEYWORD];
  if (typeof a.preset === 'string') head.push(a.preset);
  if (isMs(a.durationMs)) head.push(formatDuration(a.durationMs));
  if (typeof a.loop === 'boolean') head.push(a.loop ? 'loop' : 'once');
  w.blank();
  w.line(0, head.join(' '));
  for (const step of Array.isArray(a.steps) ? a.steps : []) writeStep(w, step);
}

/** A step that lines can hold (`isWritableStep`), under the line of its owner. */
export function writeStep(out: Out, raw: unknown): void {
  const items = isObject(raw) ? stepItems(raw) : undefined;
  if (!items || !isObject(raw)) return;
  const parts = items.map((item) => (typeof item === 'string' ? stepWord(item) : `${stepWord(item.from)} -> ${stepWord(item.to)}`));
  const label = typeof raw.label === 'string' ? `: ${stepLabel(raw.label)}` : undefined;
  const hold = isMs(raw.holdMs) ? `hold ${formatDuration(raw.holdMs)}` : undefined;
  out.line(1, 'step', parts.join(', '), label, hold);
  if (areWritableActions(raw.actions)) writeActions(out, raw.actions, 2);
}
