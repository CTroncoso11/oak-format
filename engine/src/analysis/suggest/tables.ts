import { partTable } from '../../dsl/parts.js';
import { actionFields, readTargets } from '../../dsl/actions.js';
import type { AttrItem, Path } from '../../dsl/context.js';
import { DocParser } from '../../dsl/document.js';
import { buildTree, type SourceLine, type Token } from '../../dsl/lexer.js';
import { isDefinitionLine, readDefinition } from '../../dsl/look.js';
import { PACKAGE_HEAD_FIELDS } from '../../dsl/four.js';
import { pointFields } from '../../dsl/moves.js';
import { OVERLAY_KEYWORDS, readOverlay } from '../../dsl/overlay.js';
import { DATA_WORD, QUERY_FIELDS } from '../../dsl/query.js';
import type { FieldTable, JsonObject } from '../../dsl/values.js';
import { includes } from '../../dsl/vocab.js';
import { ACTION_KINDS } from '../../model/kinds.js';
import { PACKAGE_LICENSES } from '../../model/four/limits.js';
import { isSetKey, setKeys } from '../../model/look/animated.js';
import { isLookKey, lookKeys, selectorKeys } from '../../model/look/table.js';
import type { Facts } from './facts.js';
import { familyOf } from './families.js';
import type { Visit } from './outline.js';
import { ownOf } from './own.js';
import type { Spot } from './spot.js';

/* The attributes that a line takes. The reader keeps the table of each kind of line for itself, so it is given the line with an attribute and it is seen what it reads it with. */

/** The attributes of a line, and those that its own words say already. */
export interface Attributes {
  table: FieldTable;
  written: readonly string[];
}

const PROBE = '[x: 1]';

class TableReader extends DocParser {
  constructor(
    format: number,
    private readonly target: number,
    readonly found: Attributes[] = [],
  ) {
    super({}, format);
  }

  override within(): DocParser {
    return new TableReader(this.format, this.target, this.found);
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

function probe({ type, format }: Facts, holder: Visit | undefined, head: string): Attributes {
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
function setTable({ pieces, format }: Facts, line: SourceLine | undefined): FieldTable {
  const table = actionFields('set', format);
  const [target] = (line && readTargets(new DocParser({}), line, 1, line.tokens.length)) ?? [];
  const role = target && pieces.of(target.target)?.role;
  return role === undefined ? table : picked(table, (key) => !isSetKey(key) || setKeys(role).includes(key));
}

function actionTable(facts: Facts, head: string, [word]: readonly Token[]): FieldTable {
  const kind = word?.value;
  if (!includes(ACTION_KINDS, kind)) return {};
  return kind === 'set' ? setTable(facts, buildTree(head)[0]) : actionFields(kind, facts.format);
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

/** A box of a type, whose attributes are the ones that a template can give there. */
const BOX_OF: Readonly<Record<string, string>> = { architecture: 'x "X"', flow: 'x "X"', sankey: 'x "X"', state: 'state x "X"', class: 'class x', er: 'entity x "X"', sequence: 'participant x "X"' };

function templateTable(facts: Facts, holder: Visit | undefined, head: string): FieldTable {
  const box = ownOf(BOX_OF, facts.type);
  return (box === undefined ? probe(facts, holder, head) : probe(facts, undefined, box)).table;
}

/** The attributes of the line of the caret, whose brackets start at the word `open`. */
export function attributesAt(facts: Facts, spot: Spot, open: number): Attributes {
  const { kind, raw, tokens, holder } = spot;
  const words = tokens.slice(0, open);
  const head = raw.slice(words[0]?.start ?? 0, words.at(-1)?.end ?? 0);
  switch (kind) {
    case 'pages':
      return { table: { format: 'num' }, written: [] };
    case 'page':
      return { table: spot.below > 0 ? {} : { file: 'str' }, written: [] };
    case 'package':
      return { table: { ...picked(PACKAGE_HEAD_FIELDS, (key) => key !== 'order'), license: { enum: PACKAGE_LICENSES } }, written: [] };
    case 'action':
      return { table: actionTable(facts, head, words), written: [] };
    case 'point':
      return { table: pointFields(facts.format), written: [] };
    case 'template':
      return { table: templateTable(facts, holder, head), written: [] };
    case 'part':
    case 'port':
      return { table: partTable(kind, raw), written: [] };
    case 'shape':
      return shapeFields(probe(facts, holder, head), words[2]?.value);
    case 'style': {
      const keys = selectorKeys(words[1]?.value ?? '', facts.type);
      return { table: picked(probe(facts, holder, head).table, (key) => (key === 'class' ? words[1]?.value.startsWith('.') === true : keys.includes(key))), written: [] };
    }
    case 'body':
      // Its attributes are read only when its text is there too.
      return probe(facts, holder, words.some((tok) => tok.kind === 'str') ? head : `${head} ""`);
    default:
      return probe(facts, holder, head);
  }
}
