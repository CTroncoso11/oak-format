import { definitionWords } from '../../dsl/look.js';
import { formatWord, quote } from '../../dsl/lexer.js';
import { menuTexts } from '../../i18n/menu.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { named, titled, type Ctx } from '../suggest/ctx.js';
import { fresh, linksIn, titleOf, type Facts } from '../suggest/facts.js';
import { glyph } from '../suggest/option.js';
import type { Writing } from '../types.js';
import { boxEntry, type OwnBox } from './boxes.js';
import { group, type Entry, type Group } from './entry.js';
import { arrowRows, endWithin, hasKey, inTail, type ArrowRow, type Row } from './rows.js';

/* What moves in a drawing, made with the boxes and the arrows that it has already. */

/** The types whose lines read a movement and whose scenes send packets. */
const MOVING = ['architecture', 'flow', 'state'];
const STEPS_MAX = 40;

const way = (facts: Facts, { from, to }: ArrowRow): string => `${titleOf(facts, from)} → ${titleOf(facts, to)}`;

const labels = new WeakMap<Facts, Map<string, string>>();
const linkKey = ({ from, to }: { from: string; to: string }): string => `${from}\n${to}`;
/** The text of an arrow, to be that of its step. */
function saidOf(facts: Facts, arrow: ArrowRow): string {
  const known = labels.get(facts) ?? new Map(linksIn(facts).map((link) => [linkKey(link), titled(link.label)]));
  labels.set(facts, known);
  return known.get(linkKey(arrow)) ?? '';
}

/** First what no arrow comes to, and then each arrow in its order. */
function stepsText(facts: Facts, arrows: readonly ArrowRow[]): string {
  const ends = new Set(arrows.map(({ to }) => to));
  const roots = [...new Set(arrows.map(({ from }) => from))].filter((id) => !ends.has(id));
  const lines = arrows.map((arrow) => {
    const said = saidOf(facts, arrow);
    return `${formatWord(arrow.from)} -> ${formatWord(arrow.to)}${said === '' ? '' : ` : ${quote(said)}`}`;
  });
  return ['animate build', ...[...roots.map(formatWord), ...lines].slice(0, STEPS_MAX).map((line) => `  step ${line}`)].join('\n');
}

export function stepsEntry({ facts }: Ctx, rows: readonly Row[]): Entry[] {
  const arrows = arrowRows(rows);
  if (arrows.length === 0 || !MOVING.includes(facts.type) || Object.hasOwn(facts.diagram, 'animate')) return [];
  const { title, help, search } = menuTexts().steps;
  return [{ label: title, title, help, search, picture: glyph('step'), insert: stepsText(facts, arrows) }];
}

const lineOf = ({ visit }: Row): string => visit.line.raw;
const indentOf = (row: Row): string => /^\s*/.exec(lineOf(row))?.[0] ?? '';

/** A packet goes along an arrow: in a scene of its own, in a new step of the one that there is, or always when the drawing moves in another way. */
function travelOf(facts: Facts, rows: readonly Row[], arrow: ArrowRow): Writing | undefined {
  const [known] = Object.keys(facts.defs.packets ?? {});
  const [id, title] = menuTexts().message;
  const packet = known ?? id;
  const made = known === undefined ? `packet ${named([id, title], [])}` : '';
  const said = quote(saidOf(facts, arrow) || way(facts, arrow));
  const send = `send ${formatWord(packet)} ${formatWord(arrow.from)} -> ${formatWord(arrow.to)} [over: 2s]`;
  if (!Object.hasOwn(facts.diagram, 'animate')) return { insert: `${made === '' ? '' : `${made}\n`}animate scene\n  step : ${said}\n    ${send}` };
  const scene = rows.find(({ visit }) => visit.kind === 'animate');
  if (scene?.visit.line.tokens[1]?.value === 'scene') {
    const step = rows.find(({ visit }) => visit.kind === 'step' && visit.holder === scene.visit);
    const indent = step ? indentOf(step) : '  ';
    const at = endWithin(rows, scene);
    return { insert: made, also: [{ from: at, to: at, insert: `\n${indent}step : ${said}\n${indent}  ${send}` }] };
  }
  const edit = hasKey(arrow.row, 'carry') ? undefined : inTail(arrow.row, `carry: ${packet}`);
  return edit && { insert: made, also: [edit] };
}

/** The movement of a box: the first one of the file, or a new one. */
function beatOf(facts: Facts, box: OwnBox): Writing | undefined {
  if (!box.row || box.row.visit.kind !== 'box' || hasKey(box.row, 'motion')) return undefined;
  const [known] = Object.keys(facts.defs.motions ?? {});
  const motion = known ?? fresh(suggestTexts().samples.motion, []);
  const edit = inTail(box.row, `motion: ${motion}`);
  return edit && { insert: known === undefined ? `motion ${motion} 900ms\n  at 50% [scale: 1.06]` : '', also: [edit] };
}

const written = (entry: Omit<Entry, 'insert'>, writing: Writing | undefined): Entry[] => (writing ? [{ ...entry, ...writing }] : []);

/** `own`: the words of the language that make something move. */
export function moveGroups(ctx: Ctx, rows: readonly Row[], boxes: readonly OwnBox[], own: Entry[]): Group[] {
  const { facts } = ctx;
  const texts = menuTexts();
  const { groups, travels, moves, beats } = texts;
  const isMoving = MOVING.includes(facts.type);
  const defines = (word: string): boolean => definitionWords(facts.format).some((known) => known === word);
  const arrows = isMoving ? arrowRows(rows) : [];
  const along = (arrow: ArrowRow, kind: { help: string; search: string }): Omit<Entry, 'insert'> => ({ label: way(facts, arrow), title: way(facts, arrow), help: saidOf(facts, arrow) || kind.help, search: kind.search, picture: glyph('arrow') });
  return [
    group(groups.diagram, [...stepsEntry(ctx, rows), ...own.filter(({ label }) => label === 'animate')]),
    group(groups.travels, defines('packet') ? arrows.flatMap((arrow) => written({ ...along(arrow, travels), picture: glyph('packet') }, travelOf(facts, rows, arrow))) : [], true),
    group(groups.moves, arrows.flatMap((arrow) => {
      const edit = hasKey(arrow.row, 'motion') ? undefined : inTail(arrow.row, 'motion: dot');
      return written(along(arrow, moves), edit && { insert: '', also: [edit] });
    }), true),
    group(groups.beats, isMoving && defines('motion') ? boxes.flatMap((box) => {
      const writing = beatOf(facts, box);
      return writing ? [{ ...boxEntry(box, writing, ''), search: beats.search }] : [];
    }) : [], true),
    group(groups.own, own.filter(({ label }) => label !== 'animate')),
  ];
}
