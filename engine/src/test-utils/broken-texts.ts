import { randomFrom } from './hostile.js';

/* Texts as a person leaves them in the middle of writing: a good file with one or a few slips, always the same ones for a seed. */

export type Random = ReturnType<typeof randomFrom>;

export interface BrokenText {
  /** The slips, to know what a failure comes from. */
  how: string;
  text: string;
}

interface Tools {
  random: Random;
  /** The other files, to join them or to take a line from them. */
  others: readonly string[];
}

const pick = <T>(list: readonly T[], random: Random): T | undefined => list[random(list.length)];
const splice = (text: string, from: number, to: number, insert = ''): string => text.slice(0, from) + insert + text.slice(to);

interface Piece {
  from: number;
  to: number;
  text: string;
}

const piecesOf = (text: string, what: RegExp): Piece[] => [...text.matchAll(what)].map(({ 0: found, index }) => ({ from: index, to: index + found.length, text: found }));

const TOKEN = /"(?:\\.|[^"\\\n])*"|[^\s"[\]{},:]+|[[\]{},:]/g;
const NUMBER = /(?<![\w.#-])-?\d+(?:\.\d+)?(?:ms|s|w|d|h|%)?(?![\w.])/g;
const NAME = /(?<![\w.#-])[a-z][\w-]*(?![\w.-])/g;

const ODD_LETTERS = ['"', '[', ']', '{', '}', ',', ':', '#', '@', '\\', '.', '-', '>', '<', ' ', '\t', '\n', 'ñ', '0', 'x', '%', '_', '|', '\u00a0', '😀'];
const ODD_NUMBERS = ['0', '-1', '1.5', '99999999', '1e999', '007', '3', '2026-02-30', '100%', 'NaN'];
const UNITS = ['', 'ms', 's', 'w', 'd', 'px', '%', ' s', 'min'];
const ODD_VALUES = ['""', 'red', 'true', 'off', '[]', '[a, b]', '{}', '"a b"', 'none', '-1', '0', '#fff', '"#c33c00"', '__proto__', 'constructor', 'null', 'format', 'title', '->', '-->', '--', '<-', '=>', 'end', 'step', 'on', 'data'];

/** Changes one of the pieces that a pattern finds. */
const onPiece =
  (what: RegExp, change: (piece: Piece, all: readonly Piece[], random: Random) => string) =>
  (text: string, { random }: Tools): string => {
    const all = piecesOf(text, what);
    const piece = pick(all, random);
    return piece ? splice(text, piece.from, piece.to, change(piece, all, random)) : text;
  };

const onLines =
  (change: (lines: string[], at: number, tools: Tools) => string[]) =>
  (text: string, tools: Tools): string => {
    const lines = text.split('\n');
    return change(lines, tools.random(lines.length), tools).join('\n');
  };

const swapAfter = (text: string, what: RegExp, random: Random): string => {
  const all = piecesOf(text, what);
  const at = random(Math.max(all.length - 1, 1));
  const [a, b] = [all[at], all[at + 1]];
  return a && b ? text.slice(0, a.from) + b.text + text.slice(a.to, b.from) + a.text + text.slice(b.to) : text;
};

const indented = (line: string, by: number): string => (by < 0 ? line.replace(/^ {1,2}/, '') : ' '.repeat(by) + line);

const SLIPS: Readonly<Record<string, (text: string, tools: Tools) => string>> = {
  'letter gone': (text, { random }) => splice(text, ...((at) => [at, at + 1] as const)(random(text.length))),
  'letter twice': (text, { random }) => ((at) => splice(text, at, at, text[at]))(random(text.length)),
  'letters swapped': (text, { random }) => swapAfter(text, /\S/g, random),
  'letter added': (text, { random }) => ((at) => splice(text, at, at, pick(ODD_LETTERS, random)))(random(text.length + 1)),
  'token gone': onPiece(TOKEN, () => ''),
  'token twice': onPiece(TOKEN, ({ text }) => `${text} ${text}`),
  'tokens swapped': (text, { random }) => swapAfter(text, TOKEN, random),
  'token from another place': onPiece(TOKEN, (_piece, all, random) => pick(all, random)?.text ?? ''),
  'value changed': onPiece(TOKEN, (_piece, _all, random) => pick(ODD_VALUES, random) ?? ''),
  'line gone': onLines((lines, at) => lines.filter((_, i) => i !== at)),
  'line twice': onLines((lines, at) => [...lines.slice(0, at + 1), ...lines.slice(at)]),
  'line moved': onLines((lines, at, { random }) => {
    const rest = lines.filter((_, i) => i !== at);
    const to = random(rest.length + 1);
    return [...rest.slice(0, to), lines[at] ?? '', ...rest.slice(to)];
  }),
  'line of another file': onLines((lines, at, { random, others }) => [...lines.slice(0, at), pick((pick(others, random) ?? '').split('\n'), random) ?? '', ...lines.slice(at)]),
  'indent changed': onLines((lines, at, { random }) => lines.map((line, i) => (i === at ? indented(line, pick([-1, 1, 2, 4], random) ?? 0) : line))),
  'name changed': onPiece(NAME, ({ text }, _all, random) => (random(2) === 0 ? `${text}x` : splice(text, random(text.length), text.length) || 'zz')),
  'number changed': onPiece(NUMBER, (_piece, _all, random) => pick(ODD_NUMBERS, random) ?? ''),
  'unit changed': onPiece(NUMBER, ({ text }, _all, random) => `${/^-?[\d.]+/.exec(text)?.[0] ?? ''}${pick(UNITS, random) ?? ''}`),
  'cut anywhere': (text, { random }) => text.slice(0, random(text.length)),
  'files joined': (text, { random, others }) => ((at) => `${text.slice(0, at)}\n${pick(others, random) ?? ''}`)(random(text.length + 1)),
};

const NAMES = Object.keys(SLIPS);
const SLIPS_MAX = 3;

export function breakText(text: string, tools: Tools): BrokenText {
  const { random } = tools;
  // Most of the times one slip: what it does is seen better alone.
  const count = random(3) === 0 ? 1 + random(SLIPS_MAX) : 1;
  const names = Array.from({ length: count }, () => pick(NAMES, random) ?? '');
  return { how: names.join(', '), text: names.reduce((now, name) => SLIPS[name]?.(now, tools) ?? now, text) };
}
