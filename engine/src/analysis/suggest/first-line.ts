import { FORMAT_KEYWORD } from '../../dsl/lexer.js';
import { DIAGRAM_TYPES, DIRECTIONS, NEW_CHART_KINDS, includes } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { FORMAT_DATA, FORMAT_MAX } from '../../model/look/rules.js';
import { CHART_KINDS } from '../../model/parts/chart.js';
import { named, next, type Ctx } from './ctx.js';
import { familyOf, hasDirection } from './families.js';
import { glyph, quotes, type Option } from './option.js';
import { quote } from '../../dsl/lexer.js';

const NEWEST = `${FORMAT_KEYWORD} ${FORMAT_MAX}`;
const PAGES = 'pages';

/** The first line of each type of diagram, whole. A page has the format of its file. */
function typeOptions(isPage: boolean): Option[] {
  const { types, samples } = suggestTexts();
  const format = isPage ? '' : ` ${NEWEST}`;
  const line = (type: string): string => (hasDirection(type) ? `${type} ${type === 'class' ? 'down' : 'right'}${format}` : `${type}${format}`);
  const lines = DIAGRAM_TYPES.map((type): Option => {
    const base = { label: type, word: type, help: types[type], picture: glyph(type === 'chart' ? 'chart' : 'node') };
    if (type === 'topic') return { ...base, insert: `${type} ${named(samples.dataset, [])}${format}\n` };
    return type === 'chart' ? next(base) : { ...base, insert: `${line(type)}\n` };
  });
  return isPage ? lines : [...lines, { label: PAGES, word: PAGES, insert: `${PAGES} ${quote(samples.title)} [${FORMAT_KEYWORD}: ${FORMAT_MAX}]\n`, help: types.pages, picture: glyph('text') }];
}

/** The number written after `format`, if there is one. */
function writtenFormat({ spot: { tokens } }: Ctx): string | undefined {
  const at = tokens.findIndex(({ value }) => value === FORMAT_KEYWORD);
  return at < 0 ? undefined : (tokens[at + 1]?.value ?? '');
}

function chartKinds(ctx: Ctx): Option[] {
  const { words } = suggestTexts();
  const { env } = ctx.spot;
  const written = writtenFormat(ctx);
  const isPage = env?.page !== undefined;
  const isOld = isPage ? env.format < FORMAT_DATA : written !== undefined && Number(written) < FORMAT_DATA;
  return CHART_KINDS.flatMap((label): Option[] => {
    const isNew = includes(NEW_CHART_KINDS, label);
    if (isNew && isOld) return [];
    const isAlone = isNew && !isPage && written === undefined;
    return [{ label, help: words.chart[label], picture: glyph('chart'), ...(isAlone ? { insert: `${label} ${NEWEST}` } : {}) }];
  });
}

/** The places of the first line of a diagram. */
export function headPlaces(ctx: Ctx): Option[] {
  const { done, spot } = ctx;
  const { words, lines, samples, nameAndText } = suggestTexts();
  const [type] = done;
  const isPage = spot.env?.page !== undefined;
  if (!type) return typeOptions(isPage);
  if (done.at(-1)?.value === FORMAT_KEYWORD) return [{ label: String(FORMAT_MAX), help: lines.format, picture: glyph('word') }];
  if (type.value === 'topic' && done.length === 1) return [{ label: named(samples.dataset, []), help: nameAndText, picture: glyph('text'), more: true }];
  const has = (values: readonly string[]): boolean => spot.tokens.some(({ value, end }) => values.includes(value) && !(end === spot.col));
  const family = familyOf(type.value);
  return [
    ...(type.value === 'chart' && !has(CHART_KINDS) ? chartKinds(ctx) : []),
    ...(hasDirection(type.value) && !has(DIRECTIONS) ? DIRECTIONS.map((label) => ({ label, help: words.direction[label], picture: glyph('arrow') })) : []),
    ...(family && !isPage && !has([FORMAT_KEYWORD]) ? [{ label: NEWEST, help: lines.format, picture: glyph('word') }] : []),
  ];
}

/** `pages "Tienda" [format: 3]` */
export function pagesPlaces({ done, spot }: Ctx): Option[] {
  if (done.length === 0) return typeOptions(false);
  if (spot.raw.slice(spot.col).trim() !== '') return [];
  if (done.length === 1) return [quotes(suggestTexts().lines.title)];
  return done.length === 2 ? [{ label: `[${FORMAT_KEYWORD}: ${FORMAT_MAX}]`, help: suggestTexts().lines.format, picture: glyph('key') }] : [];
}
