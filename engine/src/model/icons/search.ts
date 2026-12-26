import { stripMarks } from '../search.js';
import { prepareIconLookup } from './lookup.js';
import { iconName, parseIconName } from './names.js';
import { ICON_SYNONYMS, LIB_ALIASES } from './synonyms.js';
import { ICON_LIB_IDS, type IconCatalog, type IconHit, type IconIndexFile, type IconLibId, type IconLibMeta, type PreparedIndex } from './types.js';

const norm = (text: string): string => stripMarks(text.toLowerCase());
const words = (text: string): string[] => norm(text).split(/[^a-z0-9]+/).filter(Boolean);

export function prepareIndex(meta: IconLibMeta, file: IconIndexFile): PreparedIndex {
  const haystack = file.rows.map((row) => {
    const category = meta.categories[row[2]] ?? '';
    return norm(`${row[0]} ${row[1]} ${category} ${row[4]}`);
  });
  const prepared: PreparedIndex = { meta, rows: file.rows, haystack };
  prepareIconLookup(prepared);
  return prepared;
}

const SYNONYM_PHRASES = Object.entries(ICON_SYNONYMS)
  .map(([key, values]) => ({ key: words(key), values: values.flatMap(words) }))
  .sort((a, b) => b.key.length - a.key.length || b.key.join(' ').length - a.key.join(' ').length);

interface ExpandedQuery {
  tokens: string[];
  lib?: IconLibId;
}

function expandQuery(query: string): ExpandedQuery {
  const raw = words(query);
  const tokens: string[] = [];
  let lib: IconLibId | undefined;
  let i = 0;
  while (i < raw.length) {
    const token = raw[i] ?? '';
    if (LIB_ALIASES[token] !== undefined) {
      lib = LIB_ALIASES[token];
      i += 1;
      continue;
    }
    const phrase = SYNONYM_PHRASES.find((entry) => entry.key.every((word, k) => raw[i + k] === word));
    if (phrase) {
      tokens.push(...phrase.values);
      i += phrase.key.length;
      continue;
    }
    tokens.push(token);
    i += 1;
  }
  return { tokens, ...(lib !== undefined ? { lib } : {}) };
}

const LIB_ORDER: ReadonlyMap<string, number> = new Map(ICON_LIB_IDS.map((id, i) => [id, i]));

export function searchIcons(indexes: readonly PreparedIndex[], query: string, limit: number, lib?: IconLibId): IconHit[] {
  if (limit <= 0) return [];
  const expanded = expandQuery(query);
  if (expanded.lib !== undefined && lib !== undefined && expanded.lib !== lib) return [];
  const effectiveLib = lib ?? expanded.lib;
  const tokens = expanded.tokens;
  if (tokens.length === 0 && effectiveLib === undefined) return [];
  const full = tokens.join(' ');
  const hits: IconHit[] = [];
  for (const index of indexes) {
    if (index.meta.status !== 'ready') continue;
    if (effectiveLib !== undefined && index.meta.id !== effectiveLib) continue;
    for (let i = 0; i < index.rows.length; i++) {
      const row = index.rows[i];
      if (!row) continue;
      const [key, title, categoryIndex, , tagText] = row;
      const titleNorm = norm(title);
      const keyWords = key.split('-').filter(Boolean);
      const titleWords = words(title);
      const tagSet = new Set(norm(tagText).split(/\s+/).filter(Boolean));
      const haystack = index.haystack[i] ?? '';
      let score = 0;
      if (full.length > 0) {
        if (titleNorm === full) score += 100;
        else if (titleNorm.startsWith(full)) score += 60;
      }
      let matchedAll = true;
      for (const token of tokens) {
        if (!haystack.includes(token)) {
          matchedAll = false;
          break;
        }
        score += 10;
        if (titleWords.some((word) => word.startsWith(token)) || keyWords.some((word) => word.startsWith(token))) score += 40;
        if (tagSet.has(token)) score += 25;
      }
      if (!matchedAll) continue;
      hits.push({
        lib: index.meta.id,
        key,
        name: iconName({ lib: index.meta.id, key }),
        title,
        category: index.meta.categories[categoryIndex] ?? '',
        score,
      });
    }
  }
  const order = (id: IconLibId): number => LIB_ORDER.get(id) ?? ICON_LIB_IDS.length;
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      a.title.length - b.title.length ||
      order(a.lib) - order(b.lib) ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  return hits.slice(0, limit);
}

export function memoryIconCatalog(
  libs: () => readonly IconLibMeta[],
  indexes: () => readonly PreparedIndex[],
): IconCatalog {
  return {
    libs,
    has(name) {
      const ref = parseIconName(name);
      if (!ref) return false;
      const index = indexes().find((entry) => entry.meta.id === ref.lib);
      if (index) return index.rows.some((row) => row[0] === ref.key);
      const meta = libs().find((entry) => entry.id === ref.lib);
      return meta?.status === 'ready';
    },
    search(query, limit, lib) {
      return searchIcons(indexes(), query, limit, lib);
    },
  };
}
