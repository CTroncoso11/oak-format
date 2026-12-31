import { partsTexts } from '../i18n/parts.js';
import { lookTexts } from '../i18n/look.js';
import { PART_FIGURES, PART_KINDS, PART_PLACES, PART_STATES, PORT_SIDES, partsProblems, type Part, type TemplatePartKind, type Parts } from '../model/four/parts.js';
import { FORMAT_SIX, isLookName } from '../model/look/rules.js';
import { suggest, writeAttrs, type Out, type Path } from './context.js';
import { applyKnown } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import type { SourceLine } from './lexer.js';
import { put, record, type FieldTable, type JsonObject } from './values.js';

/** The lines under a template: `part version [kind: text, at: top-right]` and `port sql [side: right]`. */
export const PART_WORD = 'part';
export const PORT_WORD = 'port';

const PLACE: FieldTable = { group: 'str', at: { enum: PART_PLACES }, x: 'num', y: 'num' };
const BOX: FieldTable = { w: 'num', h: 'num' };
const PORT: FieldTable = { side: { enum: PORT_SIDES }, along: 'num', color: 'str', label: 'str' };
const PART: Readonly<Record<Exclude<TemplatePartKind, 'port'>, FieldTable>> = {
  text: { ...PLACE, w: 'num', size: 'num', bold: 'bool', maxLines: 'num', color: 'str', fill: 'str', radius: 'num', label: 'str', sample: 'str' },
  icon: { ...PLACE, size: 'num', icon: 'str', color: 'str', fill: 'str', radius: 'num' },
  figure: { ...PLACE, ...BOX, figure: { enum: PART_FIGURES }, fill: 'str', stroke: 'str', radius: 'num' },
  line: { ...PLACE, ...BOX, vertical: 'bool', color: 'str', size: 'num' },
  status: { ...PLACE, size: 'num', state: { enum: PART_STATES } },
};
const KINDS = PART_KINDS.filter((kind) => kind !== 'port');
const isPartKind = (v: unknown): v is Exclude<TemplatePartKind, 'port'> => KINDS.some((kind) => kind === v);

/** The fields of a line, with its kind first. */
const tableOf = (kind: TemplatePartKind): FieldTable => (kind === 'port' ? PORT : { kind: { enum: KINDS }, ...PART[kind] });

/** The fields that a line can have, by what it says until now. */
export const partTable = (word: 'part' | 'port', raw: string): FieldTable => tableOf(word === 'port' ? 'port' : (KINDS.find((kind) => new RegExp(`\\bkind: *${kind}\\b`).test(raw)) ?? 'text'));

/** Reads the lines under a template into `template.parts`. */
export function readParts(doc: DocParser, line: SourceLine, template: JsonObject, path: Path): void {
  for (const child of line.children) {
    doc.consume(child);
    if (!doc.hasSix) {
      doc.error(child, lookTexts().needsFormat(FORMAT_SIX), child.tokens[0]);
      continue;
    }
    const [word, nameTok] = child.tokens;
    if (word?.kind !== 'word' || (word.value !== PART_WORD && word.value !== PORT_WORD)) {
      doc.error(child, partsTexts().onlyParts, word);
      continue;
    }
    const name = idOf(nameTok);
    const tail = doc.tail(child, 2, false);
    if (name === undefined || tail.end !== 2) {
      doc.error(child, partsTexts().badLine, tail.end > 2 ? child.tokens[2] : (nameTok ?? word));
      continue;
    }
    const parts = record(template, 'parts');
    if (Object.hasOwn(parts, name)) {
      doc.error(child, partsTexts().repeated(name), nameTok);
      continue;
    }
    const at: Path = [...path, 'parts', name];
    if (Object.keys(parts).length === 0) doc.mark(at.slice(0, -1), line);
    doc.mark(at, child, nameTok);
    const isPort = word.value === PORT_WORD;
    const written = tail.attrs.find(({ key }) => key === 'kind')?.value;
    const flag = tail.attrs.find(({ flag: found }) => isPartKind(found))?.flag;
    const said = written?.t === 'scalar' ? written.value : flag;
    // Without a kind it is a text, the one that most parts are.
    const kind: TemplatePartKind = isPort ? 'port' : isPartKind(said) ? said : 'text';
    const table = tableOf(kind);
    const what = isPort ? partsTexts().port : partsTexts().part;
    const part: JsonObject = { kind };
    applyKnown(doc, child, tail.attrs, table, part, at, what, (key) => partsTexts().unknownField(key, kind, suggest(key, Object.keys(table))));
    if (child.children[0]) doc.error(child.children[0], partsTexts().onlyParts);
    for (const under of child.children) doc.consume(under, true);
    if (isLookName(name)) put(parts, name, part);
    // The template says the rest of what is wrong; a name that is not kept has nobody else to say it.
    else for (const { message } of partsProblems({ [name]: part })) doc.error(child, message, nameTok, undefined, at);
  }
}

export function writeParts(out: Out, parts: Parts, depth: number): void {
  for (const [name, part] of Object.entries(parts)) {
    const { kind, ...fields }: Part = part;
    if (kind === 'port') out.line(depth, PORT_WORD, name, writeAttrs(fields, PORT));
    else out.line(depth, PART_WORD, name, writeAttrs({ kind, ...fields }, tableOf(kind)));
  }
}
