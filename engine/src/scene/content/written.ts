import { easeAt } from '../easing.js';
import type { PieceFinder } from '../find.js';
import type { Notes } from '../notes.js';
import type { TimedAction } from '../schedule.js';
import { HOP_AT } from '../timing.js';
import type { CountAction, WriteAction } from '../../model/scene/data.js';
import type { DrawLang } from '../../model/kinds.js';
import type { ScenePiece } from '../types.js';
import { inTime } from './data.js';
import { countTitle } from './number.js';
import type { ContentFrame, SceneContent, SceneStart } from './types.js';

/* What `count` and `write` put in the texts of a piece. */

/** From one number or letter to the next one, and the most of one action. */
const TEXT_EVERY_MS = 33;
const TEXTS_MAX = 90;
/** All those of a round: after them an action goes at once to its last text. */
const ROUND_TEXTS_MAX = 1500;
/** The part of `type` in which the old text goes away. */
const ERASE_SHARE = 0.3;

type Place = Pick<TimedAction, 'beginMs' | 'overMs'>;

/** Texts on their way to the last one, without those that repeat the one before. */
function passing(frames: readonly ContentFrame[], calmAtMs: number): ContentFrame[] {
  const different = frames.filter(({ content }, i) => i === 0 || JSON.stringify(content) !== JSON.stringify(frames[i - 1]?.content));
  return different.map((frame, i) => ({ ...frame, ...(i < different.length - 1 ? { isPassing: true } : { calmAtMs }) }));
}

const manyIn = (ms: number, most: number): number => Math.max(1, Math.min(TEXTS_MAX, most, Math.ceil(ms / TEXT_EVERY_MS)));

function countFrames(action: CountAction, title: string, { beginMs, overMs }: Place, lang: DrawLang | undefined, most: number): ContentFrame[] {
  const { from, to, with: how = 'up', ease = 'out' } = action;
  const textAt = countTitle(action, title, lang);
  const last = textAt(to);
  if (how === 'wheel') return [{ atMs: beginMs, content: { text: last, rollFrom: textAt(from) }, overMs }];
  const lengthMs = how === 'jump' ? overMs * HOP_AT : overMs;
  if (lengthMs <= 0) return [{ atMs: beginMs, content: { text: last } }];
  const many = manyIn(lengthMs, most);
  return passing(
    Array.from({ length: many + 1 }, (_, i) => ({
      atMs: beginMs + (lengthMs * i) / many,
      content: { text: i === many ? last : textAt(from + (to - from) * easeAt(ease, i / many)) },
    })),
    beginMs,
  );
}

/** The old text goes away letter by letter, and the new one comes in the same way. */
function typeFrames(before: string, text: string, { beginMs, overMs }: Place, most: number): ContentFrame[] {
  const letters = { old: [...before], fresh: [...text] };
  const eraseMs = letters.old.length === 0 ? 0 : overMs * ERASE_SHARE;
  const [gone, come] = [manyIn(eraseMs, most), manyIn(overMs - eraseMs, most)];
  const part = (list: readonly string[], share: number): ContentFrame['content'] => ({ text: list.slice(0, Math.round(list.length * share)).join('') });
  return passing([
    ...(eraseMs > 0 ? Array.from({ length: gone }, (_, i) => ({ atMs: beginMs + (eraseMs * (i + 1)) / gone, content: part(letters.old, 1 - (i + 1) / gone)})) : []),
    ...Array.from({ length: come }, (_, i) => ({ atMs: beginMs + eraseMs + ((overMs - eraseMs) * (i + 1)) / come, content: part(letters.fresh, (i + 1) / come) })),
  ], beginMs);
}

function writeFrames({ text, with: how = 'fade' }: WriteAction, before: string, place: Place, most: number): ContentFrame[] {
  const { beginMs: atMs, overMs } = place;
  if (overMs <= 0) return [{ atMs, content: { text } }];
  return how === 'type' ? typeFrames(before, text, place, most) : [{ atMs, content: { text }, enter: how, overMs }];
}

/** A shape has only one text. */
export const slotOf = (action: CountAction | WriteAction, { role }: ScenePiece): 'title' | 'subtitle' => (action.do === 'count' || role === 'shape' || action.part === 'title' ? 'title' : 'subtitle');

const textIn = (frame: ContentFrame | undefined): string | undefined => (frame && 'text' in frame.content ? frame.content.text : undefined);

export function writtenContents(actions: readonly TimedAction[], finder: PieceFinder, lang: DrawLang | undefined, notes: Notes, start: SceneStart | undefined): SceneContent[] {
  const slots = new Map<string, { piece: number; slot: string; frames: ContentFrame[] }>();
  const slot = (piece: number, name: string): { piece: number; slot: string; frames: ContentFrame[] } => {
    const key = `${piece} ${name}`;
    const known = slots.get(key) ?? { piece, slot: name, frames: [] };
    slots.set(key, known);
    return known;
  };
  for (const { piece, slot: name, content } of start?.contents ?? []) if ('text' in content) slot(piece, name).frames.push({ atMs: 0, content });
  let left = ROUND_TEXTS_MAX;
  for (const timed of inTime(actions)) {
    const { action, beginMs } = timed;
    if (action.do !== 'count' && action.do !== 'write') continue;
    const piece = finder.of(action.on);
    if (!piece) {
      notes.lost(timed, ['on'], action.on);
      continue;
    }
    if (piece.role !== 'node' && piece.role !== 'shape') {
      notes.noText(timed, action.on);
      continue;
    }
    const own = slot(piece.index, slotOf(action, piece));
    // What another one was still writing stops here.
    own.frames = own.frames.filter(({ atMs }) => atMs < beginMs || atMs === 0);
    const before = textIn(own.frames.at(-1)) ?? piece.texts?.[own.slot] ?? '';
    const frames = action.do === 'count' ? countFrames(action, before, timed, lang, left) : writeFrames(action, before, timed, left);
    left = Math.max(1, left - frames.length);
    own.frames.push(...frames);
  }
  return [...slots.values()];
}
