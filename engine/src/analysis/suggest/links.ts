import { formatWord } from '../../dsl/lexer.js';
import { isArrowTok, isPunct } from '../../dsl/context.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { isGraphKind } from '../../model/graph-keys.js';
import { FORMAT_FOUR } from '../../model/look/rules.js';
import { isText, next, tail, type Ctx } from './ctx.js';
import { joinedTo, linksIn, titleOf, type Facts, type Link } from './facts.js';
import { glyph, around, type Option } from './option.js';
import { ownOf } from './own.js';
import { endOptions, pieceOptions } from './values.js';

type Help = Readonly<Record<string, string>>;

/** The arrows of each type of diagram, with what they mean. */
function arrowsOf(type: string): Help {
  const { arrow, message_arrow: messages, crow, relation_arrow: relations } = suggestTexts().words;
  if (type === 'sankey') return { '->': arrow['->'] };
  if (type === 'sequence') return messages;
  if (type === 'er') return crow;
  return type === 'class' ? relations : { '->': arrow['->'], '<->': arrow['<->'] };
}

export const arrowOptions = (type: string): Option[] => Object.entries(arrowsOf(type)).map(([label, help]) => next({ label, help, picture: glyph('arrow') }));

export const connectionText = ({ from, to }: Pick<Link, 'from' | 'to'>): string => `${formatWord(from)} -> ${formatWord(to)}`;
const connection = (facts: Facts, link: Link, help: string): Option => next({ label: connectionText(link), help: link.label || help, search: `${titleOf(facts, link.from)} ${titleOf(facts, link.to)}`, picture: glyph('arrow') });

/** The connections of the diagram as they are, and then each one the other way. */
export function connectionOptions(facts: Facts): Option[] {
  const { go, back } = suggestTexts().way;
  const links = linksIn(facts);
  return [...links.map((link) => connection(facts, link, go)), ...links.map(({ from, to }) => connection(facts, { from: to, to: from, label: '' }, back))];
}

/** Where a new connection can go: first the boxes that this one is not joined to yet. */
export function targetOptions(facts: Facts, from: string): Option[] {
  const known = joinedTo(facts, from);
  const ends = endOptions(facts).filter(({ label }) => label !== from);
  return [...ends.filter(({ label }) => !known.has(label)), ...ends.filter(({ label }) => known.has(label))];
}

/** The other end of a connection that is there; any piece when this one has none. */
export function joinedOptions(facts: Facts, from: string): Option[] {
  const known = joinedTo(facts, from);
  const pieces = pieceOptions(facts);
  const own = pieces.filter(({ label }) => known.has(label));
  return own.length > 0 ? own : pieces;
}

/** After `a -> b`: from format 4 on, the connections go on in the same line. */
function afterEnds(ctx: Ctx, arrow: string): Option[] {
  const { amount, lineText, brackets } = suggestTexts();
  if (ctx.spot.raw.slice(ctx.spot.col).trim() !== '') return [];
  if (ctx.facts.type === 'sankey') return [{ label: ': 10', help: amount, picture: glyph('data') }];
  return [
    { label: ':', insert: ': ', help: lineText, picture: glyph('text') },
    { ...around('[ ]', '[', ']', brackets, glyph('key')), more: true },
    ...(hasChains(ctx.facts) ? [next({ label: arrow, help: ownOf(arrowsOf(ctx.facts.type), arrow) ?? '', picture: glyph('arrow') })] : []),
  ];
}

/** A link of a sankey says nothing without how much goes through it, and what goes on never comes back. */
function flowOptions(facts: Facts, from: string): Option[] {
  const before = new Set([from]);
  const links = linksIn(facts);
  for (const id of before) for (const link of links) if (link.to === id) before.add(link.from);
  return targetOptions(facts, from).filter(({ label }) => !before.has(label)).map(({ label, insert = label, ...option }) => ({ ...option, label, insert: `${insert} : 10`, word: insert }));
}

const hasChains = ({ type, format }: Facts): boolean => format >= FORMAT_FOUR && isGraphKind(type);

/** The arrow that the caret goes on from: the last one before the text of the line. */
function arrowAt({ done, facts }: Ctx): number {
  if (!hasChains(facts)) return done.findIndex((tok) => isArrowTok(tok));
  const text = done.findIndex((tok) => isPunct(tok, ':') || isPunct(tok, '['));
  return (text < 0 ? done : done.slice(0, text)).reduce((last, tok, i) => (isArrowTok(tok) ? i : last), -1);
}

/** The places of a connection: `a -> b : text`. */
export function edgePlaces(ctx: Ctx): Option[] {
  const { done, facts } = ctx;
  const arrow = arrowAt(ctx);
  const from = done.slice(0, Math.max(arrow, 0)).filter((tok) => !isText(tok)).at(-1);
  if (!from) return [];
  const isCard = facts.type === 'class' && isText(done[arrow + 1]);
  const end = arrow + (isCard ? 2 : 1);
  if (done.length === end) return facts.type === 'sankey' ? flowOptions(facts, from.value) : targetOptions(facts, from.value);
  if (done.length === end + 1) return afterEnds(ctx, done[arrow]?.value ?? '');
  return done.length === end + 3 && isText(done[end + 2]) ? tail(ctx) : [];
}
