import type { SceneDefinitions } from '../../specs/look.js';
import type { DiagramSpec } from '../../types.js';
import { ICONS_MAX } from '../limits.js';
import { fnv1a } from './hash.js';
import { NOT_PIECES } from './holders.js';
import { OWN_PREFIX, iconTextProblem, ownIconKey, ownSymbolsIn } from './own.js';
import { PENDING, buildIcon } from './svg-build.js';
import { Refusal } from './svg-reader.js';
import { symbolMarkup, withSymbols } from './symbols.js';
import type { IconBody } from './types.js';

/** An own icon made again from zero with only what is allowed. `id` is a mark of its content: it is the name of its symbol, never the one of the file. */
export type OwnIcon = IconBody & { id: string };
export type OwnIconReading = { ok: true; icon: OwnIcon } | { ok: false; reason: string };

type Icons = SceneDefinitions['icons'];

/** Two numbers of 32 bits: with one, two icons of a big file could have the same mark. */
const markOf = (text: string): string => `oi-${[fnv1a(text), fnv1a(text, 0x9e3779b9)].map((n) => n.toString(16).padStart(8, '0')).join('')}`;

function made(svg: string): OwnIcon | Refusal {
  try {
    const { vb, body } = buildIcon(svg);
    const id = markOf(`${vb} ${body}`);
    return { id, vb, body: body.replaceAll(PENDING, `${id}-`) };
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}

/** An editor draws the same few icons with each key that is pressed. */
const KNOWN_MAX = 4 * ICONS_MAX;
const known = new Map<string, OwnIcon | Refusal>();

function cleaned(svg: string): OwnIcon | Refusal {
  const found = known.get(svg) ?? made(svg);
  known.delete(svg);
  known.set(svg, found);
  const [oldest] = known.keys();
  if (known.size > KNOWN_MAX && oldest !== undefined) known.delete(oldest);
  return found;
}

/** Reads the text of an .svg, without a DOM and without packages: the same in Node, in a worker and in a page. `reason` is for people. */
export function readOwnIcon(svg: string): OwnIconReading {
  const reason = iconTextProblem(svg);
  if (reason !== undefined) return { ok: false, reason };
  const icon = cleaned(svg);
  return icon instanceof Refusal ? { ok: false, reason: icon.reason() } : { ok: true, icon };
}

/** Its `<symbol>`, the only place that writes an own icon in a drawing. */
export const ownIconSymbol = (icon: OwnIcon): string => symbolMarkup(icon.id, icon);

const iconOf = (key: string, icons: Icons): OwnIcon | undefined => {
  const svg = icons && Object.hasOwn(icons, key) ? icons[key] : undefined;
  const reading = svg === undefined ? undefined : readOwnIcon(svg);
  return reading?.ok ? reading.icon : undefined;
};

/**
 * The name to draw an icon with (`icon` of svg.ts): the same one, or `own:` and the mark of its content for one of the
 * file, which `resolveIcon` turns into the id of its symbol; undefined for one that the file does not have or that is refused.
 */
export function drawnIconName(name: string, icons: Icons): string | undefined {
  const key = ownIconKey(name);
  if (key === undefined) return name;
  const id = iconOf(key, icons)?.id;
  return id === undefined ? undefined : `${OWN_PREFIX}${id}`;
}

/** The value with the drawn name of each icon in it; the same one when none changes. */
function withDrawnNames(value: unknown, icons: Icons, skip?: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    const items = value.map((item) => withDrawnNames(item, icons));
    return items.some((item, i) => item !== value[i]) ? items : value;
  }
  if (typeof value !== 'object' || value === null) return value;
  let changed = false;
  const entries = Object.entries(value).flatMap(([key, child]): [string, unknown][] => {
    if (skip?.has(key)) return [[key, child]];
    const next = key === 'icon' && typeof child === 'string' ? drawnIconName(child, icons) : withDrawnNames(child, icons);
    changed ||= next !== child;
    return next === undefined && child !== undefined ? [] : [[key, next]];
  });
  return changed ? Object.fromEntries(entries) : value;
}

/**
 * The diagram with each `own:name` changed for `own:` and the mark of its icon, which `resolveIcon` turns into the id of its
 * symbol without the file; a piece whose icon is missing or refused is left without one. The packets stay: they are drawn
 * apart, with `drawnIconName`. The same object when it uses none.
 */
export const withOwnIcons = (spec: DiagramSpec): DiagramSpec => withDrawnNames(spec, spec.icons, NOT_PIECES) as DiagramSpec;

/** The drawing with the symbols of the own icons it refers to; the same text when it has none. It can be called again after something is added. */
export function withOwnSymbols(svg: string, icons: Icons): string {
  if (!icons) return svg;
  const used = ownSymbolsIn(svg);
  if (used.size === 0) return svg;
  const symbols = Object.keys(icons).flatMap((key) => {
    const icon = iconOf(key, icons);
    return icon && used.delete(icon.id) ? [ownIconSymbol(icon)] : [];
  });
  return withSymbols(svg, symbols.join(''));
}
