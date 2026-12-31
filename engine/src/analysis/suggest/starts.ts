import { DATA_WORD } from '../../dsl/query.js';
import { PACKAGE_WORDS } from '../../dsl/four.js';
import { formatWord, quote } from '../../dsl/lexer.js';
import { definitionWords, sharedWords } from '../../dsl/look.js';
import { BLOCK_KINDS, PARTICIPANT_KINDS, WIRE_CONTROLS } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { EFFECT_TARGET } from '../../model/four/types.js';
import { isObject } from '../../model/model.js';
import { objects, str } from '../../model/parts/common.js';
import { PALETTE } from '../../specs/color.js';
import { actionOptions, sampleRow } from './acts.js';
import { named, type Ctx } from './ctx.js';
import { untapped } from './definition-places.js';
import { datasetOf, datasetsIn, endsIn, faceOf, fresh, hasData, linksIn, packetOf, taskIds, titleOf, type Facts } from './facts.js';
import { boxWords, directivesOf, hasArrows } from './families.js';
import { headPlaces, pagesPlaces } from './first-line.js';
import { gitWords, newBranch } from './git.js';
import { kindHelp, lineHelp, wordHelp } from './help.js';
import { arrowOptions, connectionText } from './links.js';
import { freePalette, newFour, newPackage } from './four-options.js';
import { around, glyph, type Option } from './option.js';
import { PART_WORD, PORT_WORD } from '../../dsl/parts.js';
import { OWN_PARTS } from '../../model/four/parts.js';
import { FORMAT_SIX } from '../../model/look/rules.js';
import { isTop, type LineKind, type Visit } from './outline.js';
import { SQL_TYPES, newColor, newDataset, newIcon, newMotion, newBody, newName, newPacket, newScenario, newStyle, newTask } from './samples.js';
import { dayText } from './values.js';

/* What a line can start with, by the line that holds it. */

type GlyphName = Parameters<typeof glyph>[0];

/** A whole new line that starts with a word of the language. */
const line = (word: string, rest: string, name: GlyphName, more: Partial<Option> = {}): Option => ({ label: word, insert: rest === '' ? word : `${word} ${rest}`, word, help: lineHelp(word), picture: glyph(name), ...more });
/** The caret goes before what closes the line. */
const filled = (word: string, start: string, end: string, name: GlyphName, more: Partial<Option> = {}): Option => line(word, start + end, name, { back: end.length, ...more });

const newBox = ({ facts }: Ctx): Option => {
  const { newBox: text, samples } = suggestTexts();
  return { label: text.label, insert: `${newName(facts, samples.box, endsIn(facts))} `, help: text.help, picture: glyph('node'), more: true };
};

/** The words of a box that is not a simple one: `decision`, `start`. */
export function kindLines({ facts }: Ctx): Option[] {
  const { type } = facts;
  const { samples } = suggestTexts();
  const sample = type === 'state' ? samples.state : samples.box;
  return boxWords(type)
    .filter((word) => word !== 'node')
    .map((word) => line(word, `${newName(facts, sample, endsIn(facts))} `, 'node', { help: kindHelp(type, word) ?? lineHelp(word), more: true }));
}

/** What each type of diagram is made of. */
export function thingLines(ctx: Ctx): Option[] {
  const { facts } = ctx;
  const { samples, words } = suggestTexts();
  const ends = endsIn(facts);
  switch (facts.type) {
    case 'architecture':
      return [newBox(ctx), line('zone', `${newName(facts, samples.zone)}\n  `, 'zone', { more: true })];
    case 'flow':
      return [newBox(ctx), line('lane', `${newName(facts, samples.lane)}\n  `, 'zone', { more: true }), ...kindLines(ctx)];
    case 'state':
      return kindLines(ctx);
    case 'sankey':
      return [newBox(ctx), ...(hasData(facts) ? dataLine(facts) : [])];
    case 'er':
      return [line('entity', `${newName(facts, samples.entity)}\n  id int [pk]\n  `, 'table', { more: true })];
    case 'class':
      return [line('class', `${newName(facts, samples.class)}\n  ${samples.attribute}`, 'node'), line('namespace', `${newName(facts, samples.group)}\n  `, 'zone', { more: true })];
    case 'sequence':
      return [
        ...PARTICIPANT_KINDS.map((word) => line(word, named(samples.participant, ends), 'node', { help: words.participant[word] })),
        ...BLOCK_KINDS.map((word) => line(word, `""\nend`, 'step', { back: 5, help: words.block[word] })),
        ...(ends.length > 0 ? [line('note', '', 'text', { insert: 'note ', more: true })] : []),
        filled('divider', '"', '"', 'text'),
      ];
    case 'gantt':
      return [filled('section', '"', '"', 'zone'), line('marker', '', 'time', { insert: 'marker ', more: true }), ...(taskIds(facts).length > 0 ? [line('baseline', '', 'time', { insert: 'baseline ', more: true })] : [])];
    case 'chart':
      return [line('series', '', 'chart', { insert: 'series ', more: true }), ...(hasData(facts) ? [line('points', '10, 20', 'chart'), ...dataLine(facts)] : [])];
    case 'gitgraph':
      return gitLines(ctx);
    case 'mindmap':
      return isObject(facts.diagram.root) ? [] : [filled('root', '"', '"', 'node')];
    case 'wireframe':
      return [filled('screen', '"', '"', 'node')];
    case 'topic':
      return [
        ...(facts.diagram.partitions === undefined ? [line('partitions', '3', 'table')] : []),
        line('event', '', 'data', { insert: 'event ', more: true }),
        line('group', newName(facts, samples.group, objects(facts.diagram.groups).map(({ id }) => str(id))), 'node'),
      ];
    default:
      return [];
  }
}

const dataLine = (facts: Facts): Option[] => (datasetsIn(facts).length > 0 && facts.diagram.data === undefined ? [line(DATA_WORD, '', 'table', { insert: `${DATA_WORD} `, more: true })] : []);

const gitLines = (ctx: Ctx): Option[] => [filled('commit', '"', '"', 'step'), line('branch', newBranch(ctx.facts), 'step'), ...gitWords(ctx).map((word) => line(word, '', 'step', { insert: `${word} `, more: true }))];

/** The lines about the whole diagram that are not there yet. */
export function directiveLines({ diagram, type }: Facts): Option[] {
  return Object.entries(directivesOf(type)).flatMap(([word, kind]): Option[] => {
    if (word === 'title' || Object.hasOwn(diagram, word)) return [];
    if (word === 'today') return [line(word, quote(dayText()), 'time')];
    if (kind === 'bool') return [line(word, '', 'word')];
    return kind === 'str' ? [filled(word, '"', '"', 'text')] : [line(word, '', 'word', { insert: `${word} `, more: true })];
  });
}

/** The definitions of a file, each one whole. */
export function definitionLines(ctx: Ctx, words: readonly string[]): Option[] {
  const { facts } = ctx;
  const LINES: Readonly<Record<string, () => Option[]>> = {
    color: () => [line('color', newColor(facts), 'word')],
    style: () => [line('style', `${newStyle(facts)} [fill: ]`, 'style', { back: 1, more: true })],
    motion: () => [line('motion', newMotion(facts), 'motion')],
    packet: () => [line('packet', `${newPacket(facts)} [icon: ]`, 'packet', { back: 1, more: true })],
    icon: () => [line('icon', newIcon(facts), 'node')],
    dataset: () => [line('dataset', newDataset(facts), 'table')],
    body: () => [line('body', `${newBody(facts)} json "{}"`, 'body')],
    scenario: () => [line('scenario', newScenario(facts), 'step')],
    on: () => (untapped(facts).length > 0 ? [line('on', 'tap ', 'action', { more: true })] : []),
    trace: () => (linksIn(facts).length > 0 ? [line('trace', `"GET /"\n  `, 'arrow', { more: true })] : []),
    heat: () => (datasetsIn(facts).length > 0 && facts.diagram.heat === undefined ? [line('heat', '', 'data', { insert: 'heat ', more: true })] : []),
    package: () => [line('package', `${newPackage(facts)} 1\n  color brand "#c33c00"`, 'packet')],
    palette: () => freePalette(ctx).slice(0, 1).map((name) => line('palette', `${name} ${quote(PALETTE[name])} ${quote(PALETTE[name])}`, 'style')),
    value: () => [line('value', `${newFour(facts, 'values')} ${quote(suggestTexts().samples.value[1])}`, 'key')],
    template: () => [line('template', `${newFour(facts, 'templates')} [tech: nestjs]`, 'key')],
    // The `transitions` of a state diagram are its connections.
    transition: () => (facts.type === 'state' && ctx.spot.holder?.kind !== 'package' ? [] : [line('transition', `${newFour(facts, 'transitions')} 500ms\n  at 0% [y: -60, opacity: 0]`, 'motion')]),
    effect: () => [line('effect', `${newFour(facts, 'effects')} ${EFFECT_TARGET}\n  set ${EFFECT_TARGET} [stroke: red]`, 'action')],
  };
  return words.flatMap((word) => LINES[word]?.() ?? []);
}

/** A new connection from each thing that arrows join. */
function joinLines(facts: Facts, ends: readonly string[]): Option[] {
  const { arrowFrom } = suggestTexts();
  const [arrow] = arrowOptions(facts.type);
  return ends.map((id) => ({ label: id, insert: `${formatWord(id)} ${arrow?.label ?? '->'} `, word: formatWord(id), help: arrowFrom(titleOf(facts, id)), picture: faceOf(facts, id), more: true }));
}

/** The other kinds of box of a flow, which are dozens, go last. */
const FIRST_THINGS = 10;

/** The lines that can be anywhere in a diagram, and its own ones. */
function topLines(ctx: Ctx): Option[] {
  const { facts } = ctx;
  const { samples } = suggestTexts();
  const { diagram, type } = facts;
  const ends = hasArrows(type) ? endsIn(facts) : [];
  const title: Option[] = Object.hasOwn(diagram, 'title') ? [] : [line('title', quote(samples.title), 'text')];
  const scene: Option[] = Object.hasOwn(diagram, 'animate') ? [] : [line('animate', `scene\n  step : ${quote(samples.step)}`, 'step')];
  const things = thingLines(ctx);
  return [
    ...title,
    ...things.slice(0, 1),
    ...(ends.length > 1 ? scene : []),
    ...joinLines(facts, ends),
    ...definitionLines(ctx, definitionWords(facts.format)),
    ...things.slice(1, FIRST_THINGS),
    ...(ends.length > 1 ? [] : scene),
    ...directiveLines(facts),
    line('shape', '', 'node', { insert: 'shape ', more: true }),
    line('comment', '', 'text', { insert: 'comment ', more: true }),
    ...things.slice(FIRST_THINGS),
  ];
}

const plain = (label: string, insert: string, name: GlyphName, help: string, more: Partial<Option> = {}): Option => ({ label, insert, help, picture: glyph(name), ...more });

/** A row of a class, a table, a plan or a packet, which has no word of its own. */
function rowLines({ facts, spot }: Ctx, kind: 'column' | 'task' | 'field' | 'member'): Option[] {
  const { newLine, samples, nameAndText } = suggestTexts();
  switch (kind) {
    case 'column':
      return [plain(newLine.column, `${samples.column} ${SQL_TYPES[1]}`, 'column', nameAndText)];
    case 'task':
      return [plain(newLine.task, newTask(facts), 'time', nameAndText)];
    case 'field': {
      const fields = packetOf(facts, spot.holder?.line.tokens[1]?.value)?.fields ?? [];
      return [plain(newLine.field, `${fresh(samples.field, fields.map(({ name }) => name))}: 100`, 'data', suggestTexts().lines.data)];
    }
    case 'member':
      return [plain(newLine.attribute, samples.attribute, 'column', nameAndText), plain(newLine.method, samples.method, 'action', nameAndText)];
  }
}

function datasetLines({ facts, spot }: Ctx): Option[] {
  const { samples } = suggestTexts();
  const own = datasetOf(facts, spot.holder?.line.tokens[1]?.value);
  const hasColumns = (own?.columns.length ?? 0) > 0;
  const isAbove = (word: string): boolean => spot.above.some(({ holder, line: { tokens } }) => holder === spot.holder && tokens[0]?.value === word);
  return [...(hasColumns || isAbove('columns') ? [] : [line('columns', `id number, ${samples.column} text`, 'column')]), line('row', own ? sampleRow(own) : `1, ${samples.cell}`, 'table')];
}

/** The calls that go on from the box that was called; at the top, from any. */
function callLines({ facts, spot: { holder } }: Ctx): Option[] {
  const [, , to] = holder?.kind === 'call' ? holder.line.tokens : [];
  const links = linksIn(facts).filter(({ from }) => to === undefined || from === to.value);
  const { way } = suggestTexts();
  return links.map((link) => ({ label: connectionText(link), help: link.label || way.go, word: link.from, picture: glyph('arrow') }));
}

function pointLines({ spot }: Ctx): Option[] {
  const { at } = suggestTexts().words;
  const used = spot.above.filter(({ holder }) => holder === spot.holder).map(({ line: { tokens } }) => tokens[1]?.value);
  return Object.entries(at).filter(([moment]) => !used.includes(moment)).map(([moment, help]) => ({ label: `at ${moment}`, insert: `at ${moment} [scale: 1.1]`, word: 'at', help, picture: glyph('motion') }));
}

/** What an element has inside, from format 6 on. */
function partLines({ facts, spot }: Ctx): Option[] {
  if (facts.format < FORMAT_SIX) return [];
  const { samples, lines } = suggestTexts();
  const names = spot.above.filter(({ holder }) => holder === spot.holder).map(({ line: { tokens } }) => tokens[1]?.value ?? '');
  const own = OWN_PARTS.filter((name) => !names.includes(name)).map((name) => line(PART_WORD, name === 'icon' ? 'icon [kind: icon]' : name, 'text', { label: `${PART_WORD} ${name}`, help: lines.part }));
  return [...own, line(PART_WORD, `${fresh(samples.part, names)} [at: top-right]`, 'text', { help: lines.part }), line(PORT_WORD, `${fresh(samples.port, names)} [side: right]`, 'endpoint', { help: lines.port })];
}

const stepLine = (): Option => filled('step', ': "', '"', 'step');

/** A block of messages has no lines about the whole diagram. */
const blockLines = (ctx: Ctx): Option[] => [...joinLines(ctx.facts, endsIn(ctx.facts)), ...thingLines(ctx)];

/** The lines that can go in a zone. */
export const zoneLines = (ctx: Ctx): Option[] => (ctx.facts.type === 'class' ? thingLines(ctx).slice(0, 1) : ctx.facts.type === 'flow' ? [newBox(ctx), ...kindLines(ctx)] : thingLines(ctx));

/** The lines that can go under each kind of line. */
const UNDER: Partial<Record<LineKind, (ctx: Ctx) => Option[]>> = {
  motion: pointLines,
  transition: pointLines,
  effect: actionOptions,
  template: partLines,
  package: (ctx) => definitionLines(ctx, PACKAGE_WORDS),
  packet: (ctx) => (hasData(ctx.facts) ? rowLines(ctx, 'field') : []),
  dataset: datasetLines,
  scenario: ({ facts, spot }) => [stepLine(), line(DATA_WORD, `${newValue(facts, spot.holder)}: 1`, 'data', { help: suggestTexts().lines.scenario })],
  animate: () => [stepLine()],
  step: actionOptions,
  on: actionOptions,
  action: actionOptions,
  trace: callLines,
  call: callLines,
  comment: () => [filled('reply', '"', '"', 'text')],
  zone: zoneLines,
  box: (ctx) => (ctx.facts.type === 'architecture' && hasData(ctx.facts) ? endpointLine(ctx) : ctx.facts.type === 'state' ? kindLines(ctx) : []),
  entity: (ctx) => rowLines(ctx, 'column'),
  class: (ctx) => rowLines(ctx, 'member'),
  section: (ctx) => rowLines(ctx, 'task'),
  screen: () => controlLines(),
  control: () => controlLines(),
  block: blockLines,
  else: blockLines,
  idea: () => [around(suggestTexts().newLine.idea, '"', '"', suggestTexts().text, glyph('node'))],
};

const newValue = (facts: Facts, holder: Visit | undefined): string => {
  const own = objects(facts.diagram.scenarios).find(({ id }) => id === holder?.line.tokens[1]?.value)?.data;
  return fresh(suggestTexts().samples.field, isObject(own) ? Object.keys(own) : []);
};

const controlLines = (): Option[] => WIRE_CONTROLS.map((word) => ({ label: word, insert: `${word} `, word, help: wordHelp('kind', word, 'control', 'wireframe'), picture: glyph('node'), more: true }));

function endpointLine({ facts, spot }: Ctx): Option[] {
  const { samples } = suggestTexts();
  const box = spot.holder?.line.tokens[0]?.value ?? '';
  const known = facts.pieces.ids.flatMap((id) => (id.startsWith(`${box}.`) ? [id.slice(box.length + 1)] : []));
  return [line('endpoint', `${fresh(samples.endpoint, known)} POST ${samples.path}`, 'endpoint')];
}

/** The first word of a line. What brings a whole line is only a word when the line has more after it. */
export function startOptions(ctx: Ctx): Option[] {
  const { kind, holder, env } = ctx.spot;
  if (kind === 'head') return headPlaces(ctx);
  if (kind === 'pages') return pagesPlaces(ctx);
  if (env?.type === 'pages' && isTop(holder)) return [line('page', `${newName(ctx.facts, suggestTexts().samples.page, objects(ctx.facts.diagram.pages).map(({ id }) => str(id)))}\n  `, 'node', { more: true }), ...definitionLines(ctx, sharedWords(env.format))];
  return holder && !isTop(holder) ? (UNDER[holder.kind]?.(ctx) ?? []) : topLines(ctx);
}
