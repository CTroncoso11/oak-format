/* The types of `oak-format/editor`. They repeat those of the engine, which are not public: the compiler refuses the entry when one of them changes. */

/** Letters of one line. Lines and columns start at 1, and `endCol` is the column after the last letter. */
export interface Place {
  line: number;
  col: number;
  endCol: number;
}

/** Something that cannot be read, on its word. */
export interface ReadError extends Place {
  message: string;
  /** Where it is in the data, like `nodes.0.label`; empty when it is in none. */
  path: string;
}

/** Replaces the text between two offsets. */
export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

/** What a fix creates when a name points to nothing. */
export type MadeThing = 'node' | 'zone' | 'participant' | 'entity' | 'class' | 'state' | 'color' | 'style' | 'motion' | 'packet' | 'dataset' | 'body';

/** What one tap can do about a problem. The edits go together, and never overlap. */
export type Fix = { edits: TextEdit[] } & (
  | { kind: 'use'; word: string }
  | { kind: 'create'; what: MadeThing; name: string }
  /** `text` closes what is open: quotes, a bracket, the end of a block. */
  | { kind: 'close'; text: string }
  | { kind: 'add'; text: string }
  | { kind: 'remove' }
);

export interface Problem extends ReadError {
  /** The first one is the best. Empty when only the person knows what to write. */
  fixes: Fix[];
  /** The drawing is made without this: it is told, and it stops nothing. */
  isNotice?: true;
}

export interface Analysis {
  /** All the problems of the text, in its order. */
  problems: Problem[];
  /** The diagram without its wrong parts, for `toOak`; missing when nothing of it can be drawn. */
  drawable?: unknown;
}

export type Tone = 'keyword' | 'id' | 'string' | 'key' | 'value' | 'number' | 'arrow' | 'label' | 'comment' | 'punct' | 'raw';

/** A piece of a line, by its offsets in the line. What is between two tokens is space. */
export interface ToneToken {
  from: number;
  to: number;
  tone: Tone;
  /** The `#rrggbb` that a colour names. */
  color?: string;
}

/** The picture beside a suggestion. */
export type Picture =
  | { kind: 'icon'; name: string }
  | { kind: 'color'; value: string }
  | { kind: 'ease'; name: string }
  | { kind: 'glyph'; name: 'node' | 'zone' | 'text' | 'arrow' | 'key' | 'word' | 'time' | 'motion' | 'packet' | 'step' | 'action' | 'table' | 'column' | 'body' | 'endpoint' | 'data' | 'chart' | 'style' };

export interface Suggestion {
  /** What the list shows. */
  label: string;
  insert: string;
  /** A short help, in the language of `langFrom`. */
  help: string;
  picture: Picture;
  /** How many letters before the end of `insert` the caret stays. */
  back?: number;
  /** The list opens again after this one, for what goes next. */
  more?: true;
}

export interface Suggestions {
  /** What a suggestion replaces. */
  from: number;
  to: number;
  /** What is written of it, up to the caret. */
  prefix: string;
  /** The best first. */
  items: Suggestion[];
  /** What is written after `si:`. `brandSuggestions` gives its logos. */
  brands?: string;
}

export type Json = string | number | boolean | null | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

export interface OakResult {
  /** The diagram as a plain object, the same one `toOak` takes. */
  data: unknown;
  errors: ReadError[];
  /** Where in the text a path of `data` comes from. */
  locate: (path: (string | number)[]) => Place | undefined;
}
