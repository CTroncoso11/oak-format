import { formatWord, tokenize } from '../dsl/lexer.js';
import { SHAPE_COLORS } from '../dsl/vocab.js';
import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { serverTexts } from '../i18n/server.js';
import { EFFECT_TARGET } from '../model/four/types.js';
import { ARROW_MOTIONS, SHOW_WITHS } from '../model/kinds.js';
import { PAINT_KEYS } from '../model/look/resolve.js';
import { FORMAT_FOUR, isLookName, isStyleSelector } from '../model/look/rules.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import type { Span } from '../dsl/context.js';
import { valueAt } from './drawable.js';
import { NO_FOUR, fourNamesOf, iconRefs, namesOf, packageColors, refsOf, type FourNames } from './four.js';
import { diagramsIn, issuesIn, type DataIssue, type DiagramAt, type Path } from './issues.js';
import { addsFormat, addsTitle, edgesOf, formatNeeded, isMissingPiece, makesDefinition, makesEdge, makesPiece, missingDefinition, type Maker, type Pair } from './made.js';
import { knownNames } from './names.js';
import { isAlike, nearest, suggestedIn } from '../near.js';
import { opaqueHex } from '../specs/color.js';
import { quotedIn, readText, type ReadText } from './reading.js';
import { outlineOf, type Visit } from './suggest/outline.js';
import type { Fix } from './types.js';

/* What one tap can do about a problem of the data, of which only its field and its message are known. */

/** A place of the text and what it says there. */
interface Written {
  span: Span;
  raw: string;
  /** Without its quotes. */
  word: string;
}

function writtenAt({ lines }: ReadText, span: Span): Written {
  const raw = (lines[span.line - 1] ?? '').slice(span.col - 1, span.endCol - 1);
  return { span, raw, word: raw.replace(/^"(.*)"$/, '$1') };
}

function useFix({ index, format }: ReadText, { span, raw }: Written, word: string): Fix {
  const from = index.offsetOf(span.line - 1, span.col - 1);
  const to = index.offsetOf(span.line - 1, span.endCol - 1);
  const insert = format === 'json' || raw.startsWith('"') ? JSON.stringify(word) : formatWord(word);
  return { kind: 'use', word, edits: [{ from, to, insert }] };
}

/** `[tech: react fill: blue]` is one value until a comma cuts it. */
function addsComma({ index }: ReadText, { span, raw }: Written): Fix[] {
  const at = raw.startsWith('"') ? -1 : raw.search(/(?<!\s)\s+[\w-]+:(?:\s|$)/);
  const from = index.offsetOf(span.line - 1, span.col - 1) + at;
  return at < 0 ? [] : [{ kind: 'add', text: ',', edits: [{ from, to: from, insert: ',' }] }];
}

/** `api > db` is read as the box `api` again, and `api->db` as one id, when they were going to be connections. */
function fixesArrow(read: ReadText, { span, word }: Written, message: string): Fix[] {
  const [, from, joint, end] = /^([\w.-]*\w)(<?-+>+)(\w[\w.-]*)$/.exec(word) ?? [];
  if (message === dslTexts().spec.badId && from !== undefined && joint !== undefined && end !== undefined) {
    const apart = `${from} ${joint} ${end}`;
    return [{ kind: 'use', word: apart, edits: [{ from: read.index.offsetOf(span.line - 1, span.col - 1), to: read.index.offsetOf(span.line - 1, span.endCol - 1), insert: apart }] }];
  }
  const [, arrow, to] = tokenize(read.lines[span.line - 1] ?? '').tokens;
  if (message !== serverTexts().render.duplicateId(word) || !arrow || !to || !/^[-=>–—→]+$/.test(arrow.value)) return [];
  return [{ kind: 'use', word: '->', edits: [{ from: read.index.offsetOf(span.line - 1, arrow.start), to: read.index.offsetOf(span.line - 1, arrow.end), insert: '->' }] }];
}

/** The words of a message that says all that a field takes: `weight: thin, normal, thick or …`. */
const listedIn = (message: string): string[] => {
  const list = message.slice(message.indexOf(': ') + 1);
  return list.includes(',') ? list.split(/,|\s(?:o|u|or)\s/).flatMap((word) => (/^[a-z][\w-]*$/i.test(word.trim()) ? [word.trim()] : [])) : [];
};

/** The word to write instead of the wrong one. */
function meantFor(written: Written, { message, values }: Pick<DataIssue, 'message' | 'values'>, known: () => readonly string[] | undefined): string | undefined {
  const { word, raw } = written;
  if (word === '' || (/[\s[\]{}]/.test(word) && !raw.startsWith('"'))) return undefined;
  const isNamed = quotedIn(message).some((name) => name === word || name === `.${word}`);
  const suggested = isNamed ? suggestedIn(message) : undefined;
  if (suggested !== undefined) return isAlike(word, suggested) ? suggested : undefined;
  if (message === lookTexts().solidPaint) return opaqueHex(word);
  const pixels = /^(\d+(?:\.\d+)?)px$/.exec(word)?.[1];
  if (pixels !== undefined) return pixels;
  const names = known();
  // A name that is in the list is there twice, and another one would not be better.
  if (names) return names.includes(word) ? undefined : nearest(word, names);
  return isNamed && !values ? undefined : nearest(word, values ?? listedIn(message));
}

/** The name in a field: what it says, or the end of a connection that the message tells. */
function nameAt(data: Json, path: Path, { word }: Written, message: string): string | undefined {
  const value = valueAt(data, path);
  if (typeof value === 'string') return value;
  return isObject(value) ? quotedIn(message).find((name) => name === word || value.from === name || value.to === name) : undefined;
}

/** The connections of a new piece: with those before and after it in a trip, or with the other end. */
function pairsOf(data: Json, path: Path, name: string): Pair[] {
  const value = valueAt(data, path);
  if (isObject(value)) return typeof value.from === 'string' && typeof value.to === 'string' ? [[value.from, value.to]] : [];
  const [at, key] = [...path].reverse();
  const trip = valueAt(data, path.slice(0, -1));
  if (key !== 'path' || typeof at !== 'number' || !Array.isArray(trip)) return [];
  const [before, after] = [trip[at - 1], trip[at + 1]];
  return [...(typeof before === 'string' ? [[before, name] as const] : []), ...(typeof after === 'string' ? [[name, after] as const] : [])];
}

/** Whether what is lacking is a piece of the diagram: a box, a participant, a table. */
const isPieceName = (path: Path, known: readonly string[] | undefined, name: string): boolean => path[0] !== 'actions' && known !== undefined && !known.includes(name);

export type Fixer = (issue: DataIssue, span: Span) => Fix[];

/** The names of the file and of its packages that a field takes; undefined for a field that takes something else. */
function namesFor(four: FourNames, { colors }: JsonObject, field: string, action: Json | undefined): readonly string[] | undefined {
  switch (field) {
    case 'as':
      return refsOf(four, 'templates');
    case 'class':
      return refsOf(four, 'styles');
    case 'effect':
      return refsOf(four, 'effects');
    case 'icon':
      return iconRefs(four);
    case 'motion':
      return [...(action === 'play' ? [] : ['none', ...ARROW_MOTIONS]), ...refsOf(four, 'motions')];
    case 'packet':
    case 'follow':
    case 'carry':
      return refsOf(four, 'packets');
    case 'with':
      return action === 'show' || action === 'hide' ? [...SHOW_WITHS, ...refsOf(four, 'transitions')] : undefined;
    default:
      return field === 'burstColor' || PAINT_KEYS.some((key) => key === field) ? [...(isObject(colors) ? Object.keys(colors) : []), ...SHAPE_COLORS, ...packageColors(four).map(({ name }) => name)] : undefined;
  }
}

/** The name of a field, also for one of a list, as `class` can be. */
const fieldOf = (path: Path): string => String(typeof path.at(-1) === 'number' ? path.at(-2) : path.at(-1));

/** `{{versio}}` in a text, when only one of the values is like it. */
function fixesValue({ index }: ReadText, { span, raw }: Written, message: string, four: FourNames): Fix[] {
  const name = quotedIn(message).find((word) => message === lookTexts().unknownValue(word));
  const meant = name === undefined ? undefined : nearest(name, namesOf(four, 'values'));
  const at = raw.indexOf(`{{${name}}}`);
  if (name === undefined || meant === undefined || at < 0) return [];
  const from = index.offsetOf(span.line - 1, span.col - 1) + at + 2;
  return [{ kind: 'use', word: meant, edits: [{ from, to: from + name.length, insert: meant }] }];
}

/** Puts right the problems of a file of data; `file` is what the text says. */
export function fixerOf(read: ReadText, file: JsonObject, issues: readonly DataIssue[]): Fixer {
  const diagrams = diagramsIn(file);
  const whole: DiagramAt = { diagram: file, path: [], format: file.format };
  const hasFour = typeof file.format === 'number' && file.format >= FORMAT_FOUR;
  const seen = new Map<DiagramAt, FourNames>();
  let lines: Visit[] | undefined;
  /** What a diagram sees of the file, also while the reader cannot take it. */
  const fourOf = (at: DiagramAt): FourNames => {
    lines ??= read.format === 'oak' ? outlineOf(read.text) : [];
    const four = seen.get(at) ?? fourNamesOf([file, at.diagram], lines.filter(({ env: { page } }) => page === undefined || page === at.path[1]));
    seen.set(at, four);
    return four;
  };
  const ownerOf = (path: Path): DiagramAt | undefined => diagrams.find(({ path: at }) => at.every((key, i) => key === path[i]));

  /** Who asks for a dataset also asks for its columns and its rows, which only the person knows: one that brings new problems puts nothing right. */
  const isEnough = ({ edits: [edit] }: Fix): boolean => {
    if (!edit) return false;
    const said = new Set(issues.map(({ message }) => message));
    const { data } = readText(read.text.slice(0, edit.from) + edit.insert + read.text.slice(edit.to), read.format);
    return issuesIn(data).issues.every(({ message }) => said.has(message));
  };

  const createFixes = (issue: DataIssue, written: Written, known: readonly string[] | undefined, inside: Path, maker: Maker): (Fix | undefined)[] => {
    const { path, message } = issue;
    const name = nameAt(file, path, written, message);
    if (name === undefined) return [];
    const what = missingDefinition(message, name);
    if (what !== undefined) {
      const made = makesDefinition(maker, what, name, valueAt(file, path.slice(0, -1)));
      return [what !== 'dataset' || (made && isEnough(made)) ? made : undefined];
    }
    if (isMissingPiece(message, name)) {
      // `steps.7` is a place, and `api.list` is a row of another box: no box has that name.
      if (name.includes('.')) return [];
      const { diagram, format } = maker.used;
      const pieces = new Set(knownNames(diagram, [edgesOf(String(diagram.type)), 0, 'from'], format)).add(name);
      return [makesPiece(maker, name, pairsOf(file, path, name).filter((pair) => pair.every((end) => pieces.has(end))))];
    }
    return isPieceName(inside, known, name) ? [makesPiece(maker, name)] : [];
  };

  return (issue, span) => {
    const { path, message } = issue;
    const written = writtenAt(read, span);
    const owner = ownerOf(path);
    const inside = owner ? path.slice(owner.path.length) : path;
    const known = owner && issue.isName ? knownNames(owner.diagram, inside, owner.format) : undefined;
    const four = hasFour ? fourOf(owner ?? whole) : NO_FOUR;
    const meant = meantFor(written, issue, () => known ?? (hasFour ? namesFor(four, { ...file, ...owner?.diagram }, fieldOf(path), valueAt(file, [...path.slice(0, -1), 'do'])) : undefined));
    const use = meant === undefined || meant === written.word ? [] : [useFix(read, written, meant)];
    const own = [...use, ...fixesValue(read, written, message, four)];
    if (read.format === 'json') return own;
    const format = formatNeeded(message);
    // When it stops the drawing, the one who read the text already knows if the number puts it right.
    if (format !== undefined) return [issue.isNotice ? addsFormat(read, format) : undefined].filter((fix) => fix !== undefined);
    if (message === lookTexts().effectTarget && formatWord(written.word) === written.raw) return [useFix(read, written, EFFECT_TARGET)];
    if (message === dslTexts().spec.archNodeName) return [addsTitle(read, written.word, span.line, span.endCol)];
    if (message === lookTexts().badSelector(written.word) && isLookName(written.word)) return isStyleSelector(written.word) ? [] : [useFix(read, written, `.${written.word}`)];
    const byText = [...own, ...(path.length > 0 ? addsComma(read, written) : []), ...fixesArrow(read, written, message)];
    if (!owner) return byText;
    const maker: Maker = { read, used: owner, file };
    return [...byText, ...createFixes(issue, written, known, inside, maker), makesEdge(maker, message)].filter((fix) => fix !== undefined);
  };
}
