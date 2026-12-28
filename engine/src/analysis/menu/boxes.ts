import { formatWord, quote } from '../../dsl/lexer.js';
import { menuTexts } from '../../i18n/menu.js';
import type { Preset } from '../../i18n/es/menu.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { stripMarks } from '../../model/search.js';
import { TECH } from '../../tech.js';
import { titled, type Ctx } from '../suggest/ctx.js';
import { boxWords } from '../suggest/families.js';
import { endsIn, faceOf, fresh, linksIn, titleOf, type Facts } from '../suggest/facts.js';
import { glyph, icon } from '../suggest/option.js';
import { SQL_TYPES } from '../suggest/samples.js';
import type { MenuItem, MenuWay, Picture, Writing } from '../types.js';
import type { Entry } from './entry.js';
import { inTail, nameAt, tailOf, type Row } from './rows.js';

/** What is made the most in a drawing of systems, with the technologies that it can have. */
const PRESETS: readonly { name: Preset; icon?: string; techs: readonly string[] }[] = [
  { name: 'box', techs: [] },
  { name: 'server', icon: 'server', techs: ['nestjs', 'nodejs', 'python'] },
  { name: 'db', icon: 'db', techs: ['postgres', 'mongodb'] },
  { name: 'web', icon: 'browser', techs: ['react', 'nextjs'] },
  { name: 'queue', icon: 'queue', techs: ['kafka', 'rabbitmq'] },
  { name: 'cache', icon: 'cache', techs: ['redis'] },
  { name: 'user', icon: 'user', techs: [] },
];

/** The line of a new box. */
export interface NewBox {
  id: string;
  line: string;
  /** How many letters there are after its title, and how long it is. */
  back: number;
  select: number;
}

const names = new WeakMap<Facts, Set<string>>();
/** The names that things have already. The facts are the same while a person writes in one line. */
function takenIn(facts: Facts): Set<string> {
  const known = names.get(facts) ?? new Set([...facts.pieces.ids, ...endsIn(facts)]);
  names.set(facts, known);
  return known;
}

function countLinks(facts: Facts): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { from, to } of linksIn(facts)) for (const id of new Set([from, to])) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function boxLine(facts: Facts, name: string, title: string, rest = ''): NewBox {
  const id = fresh(name, takenIn(facts));
  const said = quote(title);
  return { id, line: `${formatWord(id)} ${said}${rest}`, back: rest.length + 1, select: said.length - 2 };
}

/** What a new box writes: its own line where the caret is, or its name there and its line in another place. */
export type Placed = (box: NewBox) => Writing;
export const here: Placed = ({ line, back, select }) => ({ insert: line, back, select });

function presetWays(facts: Facts, { name, icon: own, techs }: (typeof PRESETS)[number], place: Placed): MenuWay[] {
  const { presets, plain } = menuTexts();
  const { id, title } = presets[name];
  const { samples } = suggestTexts();
  const isBox = name === 'box';
  const simple = boxLine(facts, id, isBox ? samples.box[1] : title, own === undefined ? '' : ` [icon: ${own}]`);
  return [
    { label: plain, picture: own === undefined ? glyph('node') : icon(own), ...place(simple) },
    ...techs.map((tech) => {
      const label = TECH.get(tech)?.title ?? tech;
      return { label, picture: icon(tech), ...place(boxLine(facts, tech, name === 'server' ? `${title} ${label}` : label, ` [tech: ${tech}]`)) };
    }),
  ];
}

export function presetEntries(facts: Facts, place: Placed): Entry[] {
  const { presets } = menuTexts();
  return PRESETS.flatMap((preset) => {
    const { title, help, search } = presets[preset.name];
    const ways = presetWays(facts, preset, place);
    const [first] = ways;
    if (!first) return [];
    const { picture, insert, back, select, also } = first;
    const written = { insert, ...(back ? { back } : {}), ...(select ? { select } : {}), ...(also ? { also } : {}) };
    return [{ label: title, title, help, search, picture, ...written, ...(ways.length > 1 ? { ways, hasFoundWays: true as const } : {}) }];
  });
}

/** `Carrito de compras` is `carrito-de-compras` in the file. */
const idFrom = (said: string): string => (/^[\w-]+$/.test(said) ? said : stripMarks(said.toLowerCase()).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, ''));

/** How each type of diagram makes the thing that its arrows join. */
const MADE: Readonly<Record<string, (id: string, title: string) => string>> = {
  architecture: (id, title) => `${id} ${title}`,
  flow: (id, title) => `${id} ${title}`,
  sankey: (id, title) => `${id} ${title}`,
  state: (id, title) => `state ${id} ${title}`,
  sequence: (id, title) => `participant ${id} ${title}`,
  er: (id, title) => `entity ${id} ${title}\n  id ${SQL_TYPES[0]} [pk]`,
  class: (id) => `class ${id}`,
};

/** A box with the name that a person wrote. Undefined where there are no boxes, or when it says nothing. */
export function namedBox(facts: Facts, said: string): (NewBox & { title: string }) | undefined {
  const name = idFrom(said);
  const make = MADE[facts.type];
  if (!make || !/\p{L}/u.test(name)) return undefined;
  const id = fresh(name, takenIn(facts));
  const title = titled(said.trim());
  return { id, title, line: make(formatWord(id), quote(title)), back: 0, select: 0 };
}

export function namedEntry(facts: Facts, said: string, place: Placed): Entry | undefined {
  const box = namedBox(facts, said);
  if (!box) return undefined;
  const title = menuTexts().named(box.title);
  const { insert, also } = place(box);
  return { label: title, title, help: '', picture: glyph('node'), insert, ...(also ? { also } : {}) };
}

export interface OwnBox {
  id: string;
  title: string;
  face: Picture;
  links: number;
  /** An arrow can join it; a zone is only there. */
  isEnd: boolean;
  /** Its line, unless it is only named by an arrow. */
  row?: Row;
  at: number;
}

/** What the diagram has already. */
export function ownBoxes({ facts }: Ctx, rows: readonly Row[]): OwnBox[] {
  const ends = new Set(endsIn(facts));
  const links = countLinks(facts);
  const lines = new Map(
    rows.flatMap((row): [string, { row: Row; at: number }][] => {
      const at = nameAt(row, facts, takenIn(facts));
      const name = row.visit.line.tokens[at]?.value.replace(/\?$/, '');
      return name === undefined ? [] : [[name, { row, at }]];
    }),
  );
  return [...new Set([...ends, ...lines.keys()])].map((id) => {
    const own = lines.get(id);
    return { id, isEnd: ends.has(id), title: titleOf(facts, id), face: faceOf(facts, id), links: links.get(id) ?? 0, at: own?.at ?? 0, ...(own ? { row: own.row } : {}) };
  });
}

export const boxEntry = ({ id, title, face, links, isEnd }: OwnBox, writing: Writing, help = isEnd ? menuTexts().links(links) : ''): Entry => ({ label: id, title, help, picture: face, ...writing });

/** The caret goes to the brackets of a line, which gets some when it has none. */
export function changeOf(row: Row): Writing | undefined {
  const edit = inTail(row, '');
  return edit && { insert: '', also: [edit], isAway: true, more: true, ...(edit.insert.endsWith(']') ? { back: 1 } : {}) };
}

/** The same line with another name, and without its place. */
export function copyOf(facts: Facts, { id, title, row, at }: OwnBox): Writing | undefined {
  const tail = row && tailOf(row);
  const name = row?.visit.line.tokens[at];
  if (!row || !tail || !name) return undefined;
  const { raw } = row.visit.line;
  // A `fork` alone is a box with the name of its kind.
  const kind = at === 0 && boxWords(facts.type).includes(id) ? `${id} ` : raw.slice(0, name.start).trimStart();
  const rest = raw.slice(name.end, tail.close?.end ?? tail.end);
  const insert = `${kind}${formatWord(fresh(id, takenIn(facts)))}${rest}`;
  const said = quote(title);
  const place = insert.indexOf(said);
  return place < 0 ? { insert } : { insert, back: insert.length - place - said.length + 1, select: said.length - 2 };
}

/** What can be done with a box, the first one being what the item does. */
export function boxWays(facts: Facts, box: OwnBox, connect: Writing | undefined): MenuWay[] {
  const { actions, copy } = menuTexts();
  const change = box.row && changeOf(box.row);
  const twin = isCopied(box) ? copyOf(facts, box) : undefined;
  return [
    ...(connect ? [{ label: actions.connect.title, picture: glyph('arrow'), ...connect }] : []),
    ...(change ? [{ label: actions.change.title, picture: glyph('style'), ...change }] : []),
    ...(twin ? [{ label: copy, picture: glyph('node'), ...twin }] : []),
  ];
}

export const isCopied = ({ row }: OwnBox): boolean => row?.visit.kind === 'box' || row?.visit.kind === 'participant';

/** An item that has only one way is that way. */
export function withWays(item: Omit<MenuItem, 'insert'>, ways: MenuWay[]): Entry[] {
  const [first] = ways;
  if (!first) return [];
  const { label: _label, picture: _picture, ...writing } = first;
  return [{ ...item, ...writing, ...(ways.length > 1 ? { ways } : {}) }];
}
