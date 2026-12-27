import { suggestTexts } from '../../i18n/suggest.js';
import { MODEL_LANGS, modelTexts } from '../../i18n/model.js';
import { ARCH_KIND_LABEL, CLASS_KIND_LABEL, ER_KIND_LABEL, FLOW_KIND_LABEL, STATE_KIND_LABEL, ZONE_KIND_LABEL } from '../../model/catalog.js';
import type { FreeShapeKind } from '../../model/kinds.js';
import { shapeLabel } from '../../model/shapes.js';
import { ownOf } from './own.js';

type Help = Readonly<Record<string, string>>;

const KIND_LABELS: Readonly<Record<string, Help>> = { flow: FLOW_KIND_LABEL, architecture: ARCH_KIND_LABEL, class: CLASS_KIND_LABEL, er: ER_KIND_LABEL, state: STATE_KIND_LABEL };

/** The labels of the catalogue keep the language of when it was loaded: the key of each one gives it in the language of now. */
const NAME_KEYS: ReadonlyMap<string, string> = new Map(MODEL_LANGS.flatMap(({ names }) => Object.entries(names).map(([key, text]): [string, string] => [text, key])));
const nowOf = (label: string | undefined): string | undefined => label && (ownOf(modelTexts().names, NAME_KEYS.get(label) ?? '') ?? label);

/** What a free shape is. */
export const shapeHelp = (kind: FreeShapeKind): string => ownOf(suggestTexts().things, kind) ?? nowOf(shapeLabel({ kind })) ?? kind;

/** What a kind of box or of zone is. A kind that the catalogue does not have is called by its own word there. */
export function kindHelp(type: string, kind: string, area = 'box'): string | undefined {
  const own = ownOf(suggestTexts().things, kind);
  if (own !== undefined && type === 'flow') return own;
  const label = ownOf(area === 'zone' ? ZONE_KIND_LABEL : ownOf(KIND_LABELS, type), kind);
  return label === kind ? undefined : nowOf(label);
}

/** What an attribute is. `area` is the kind of line, or the action, that has it. */
export function keyHelp(key: string, area: string): string {
  const { keys, keysOf } = suggestTexts();
  const own: Readonly<Record<string, Help>> = keysOf;
  return ownOf(ownOf(own, area), key) ?? ownOf(keys, key) ?? key;
}

/** The lists of words of some attributes, when they are not called like them. */
const TABLES: Readonly<Record<string, string>> = { exit: 'sides', enter: 'sides', fromCard: 'card', toCard: 'card' };
const KIND_TABLES: Readonly<Record<string, string>> = { message: 'message', git: 'commit', participant: 'participant', directive: 'chart' };

function kindTable(area: string, type: string): string | undefined {
  if (area === 'edge') return type === 'class' ? 'relation' : type === 'sequence' ? 'message' : 'edge';
  return ownOf(KIND_TABLES, area);
}

/** What a word of a list means as the value of an attribute. */
export function wordHelp(key: string, word: string, area: string, type: string): string {
  const { words, markers } = suggestTexts();
  const tables: Readonly<Record<string, Help>> = words;
  const isTip = key === 'start' || key === 'end';
  const table = isTip ? markers : ownOf(tables, (key === 'kind' ? kindTable(area, type) : ownOf(TABLES, key)) ?? key);
  return ownOf(table, word) ?? (key === 'kind' || key === 'marker' ? kindHelp(type, word, area) : undefined) ?? keyHelp(key, area);
}

/** What the first word of a line says. */
export const lineHelp = (word: string): string => ownOf(suggestTexts().lines, word) ?? word;
