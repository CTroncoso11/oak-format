import { ACTION_FIELDS, readTargets } from '../../dsl/actions.js';
import type { AttrItem, Path } from '../../dsl/context.js';
import { DocParser } from '../../dsl/document.js';
import { buildTree, type SourceLine, type Token } from '../../dsl/lexer.js';
import { isDefinitionLine, readDefinition } from '../../dsl/look.js';
import { POINT_FIELDS, withoutSides } from '../../dsl/moves.js';
import { OVERLAY_KEYWORDS, readOverlay } from '../../dsl/overlay.js';
import { DATA_WORD, QUERY_FIELDS } from '../../dsl/query.js';
import type { FieldTable, JsonObject } from '../../dsl/values.js';
import { includes } from '../../dsl/vocab.js';
import { ACTION_KINDS } from '../../model/kinds.js';
import { isSetKey, setKeys } from '../../model/look/animated.js';
import { isLookKey, lookKeys, selectorKeys } from '../../model/look/table.js';
import { hasData, type Facts } from './facts.js';
import { familyOf } from './families.js';
import type { Visit } from './outline.js';
import type { Spot } from './spot.js';

/* The attributes that a line takes. The reader keeps the table of each kind of line for itself, so it is given the line with an attribute and it is seen what it reads it with. */

/** The attributes of a line, and those that its own words say already. */
export interface Attributes {
  table: FieldTable;
  written: readonly string[];
}

const PROBE = '[x: 1]';

class TableReader extends DocParser {
  readonly found: Attributes[] = [];

  constructor(
    format: number,
    private readonly target: number,
  ) {
    super({}, format);
  }

  override applyAttrs(line: SourceLine, _items: AttrItem[], table: FieldTable, target: JsonObject, _path: Path, _what: string): void {
    if (line.no === this.target) this.found.push({ table, written: Object.keys(target).filter((key) => target[key] !== '') });
  }
}

/** The lines that hold this one, from the outer one, each under the one before. */
function holders(holder: Visit | undefined): string[] {
  const found: string[] = [];
  for (let at = holder; at && at.kind !== 'page'; at = at.holder) found.unshift(at.line.raw.trim());
  return found;
}

function probe({ type, format }: Facts, { holder }: Spot, head: string): Attributes {
  const above = holders(holder);
  const [root] = buildTree([...above, `${head} ${PROBE}`].map((raw, i) => ' '.repeat(i) + raw).join('\n'));
  const reader = new TableReader(format, above.length + 1);
  if (root) {
    if (isDefinitionLine(root, format, type)) readDefinition(reader, root);
    else if (includes(OVERLAY_KEYWORDS, root.tokens[0]?.value)) readOverlay(reader, root);
    else familyOf(type)?.parse(type === 'gantt' && root.tokens[0]?.value !== 'section' ? [...buildTree('section s'), root] : [root], reader);
  }
  return { table: Object.assign({}, ...reader.found.map(({ table }) => table)), written: reader.found.flatMap(({ written }) => written) };
}

const picked = (table: FieldTable, isIn: (key: string) => boolean): FieldTable => Object.fromEntries(Object.entries(table).filter(([key]) => isIn(key)));

/** What `set` changes in the piece that the line names; everything while it names none. */
function setFields({ pieces }: Facts, line: SourceLine, end: number): FieldTable {
  const [target] = readTargets(new DocParser({}), line, 1, end) ?? [];
  const role = target && pieces.of(target.target)?.role;
  return role === undefined ? ACTION_FIELDS.set : picked(ACTION_FIELDS.set, (key) => !isSetKey(key) || setKeys(role).includes(key));
}

function actionFields(facts: Facts, head: string, tokens: readonly Token[]): FieldTable {
  const kind = tokens[0]?.value;
  if (!includes(ACTION_KINDS, kind)) return {};
  if (kind !== 'set') return ACTION_FIELDS[kind];
  const [line] = buildTree(head);
  const fields = line ? setFields(facts, line, line.tokens.length) : ACTION_FIELDS.set;
  return hasData(facts) ? fields : withoutSides(fields);
}

/** The free arrows take what the lines do, and the other shapes what the boxes do. */
const ARROW_KEYS = ['from', 'to', 'exit', 'enter'];
const PLACE_KEYS = ['x', 'y', 'x2', 'y2'];

function shapeFields({ table, written }: Attributes, kind: string | undefined): Attributes {
  const looks = lookKeys(kind === 'arrow' ? 'arrow' : 'shape');
  const { from, ...fields } = table;
  const isChart = kind === 'chart';
  const own = picked(fields, (key) => (isChart && Object.hasOwn(QUERY_FIELDS, key)) || (!PLACE_KEYS.includes(key) && (isLookKey(key) ? looks.includes(key) && !(isChart && key === 'color') : kind === 'arrow' || !ARROW_KEYS.includes(key))));
  return { table: { ...(isChart ? { chart: fields.chart ?? 'str', [DATA_WORD]: 'str' } : {}), ...own, ...(kind === 'arrow' && from ? { from } : {}) }, written };
}

/** The attributes of the line of the caret, whose brackets start at the word `open`. */
export function attributesAt(facts: Facts, spot: Spot, open: number): Attributes {
  const { kind, raw, tokens } = spot;
  const words = tokens.slice(0, open);
  const head = raw.slice(words[0]?.start ?? 0, words.at(-1)?.end ?? 0);
  switch (kind) {
    case 'pages':
      return { table: { format: 'num' }, written: [] };
    case 'page':
      return { table: spot.below > 0 ? {} : { file: 'str' }, written: [] };
    case 'action':
      return { table: actionFields(facts, head, words), written: [] };
    case 'point':
      return { table: hasData(facts) ? POINT_FIELDS : withoutSides(POINT_FIELDS), written: [] };
    case 'shape':
      return shapeFields(probe(facts, spot, head), words[2]?.value);
    case 'style': {
      const keys = selectorKeys(words[1]?.value ?? '', facts.type);
      return { table: picked(probe(facts, spot, head).table, (key) => keys.includes(key)), written: [] };
    }
    case 'body':
      // Its attributes are read only when its text is there too.
      return probe(facts, spot, words.some((tok) => tok.kind === 'str') ? head : `${head} ""`);
    default:
      return probe(facts, spot, head);
  }
}
