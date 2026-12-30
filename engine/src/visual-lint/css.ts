import { argumentsOf } from './color.js';

/*
 * The part of CSS that the drawings use, so that the linter knows the colour and the size of a text without a browser. A selector with
 * something that is not here never matches, and `unread` counts it: the answer is then not a sure one.
 */

export interface Host {
  name: string;
  attrs: ReadonlyMap<string, string>;
  classes: ReadonlySet<string>;
  parent?: Host;
  before?: Host;
}

type Test = (host: Host) => boolean;
interface Step {
  /** How it joins the one on its left. */
  joint: ' ' | '>' | '+';
  test: Test;
}
interface Selector {
  /** From the right to the left. */
  steps: Step[];
  weight: number;
  /** A class or a name that the element must have: only its rules are looked at. */
  key: string;
}

export interface Declaration {
  name: string;
  value: string;
  important: boolean;
}
interface Rule {
  selector: Selector;
  declarations: Declaration[];
  order: number;
}

export interface Sheet {
  byKey: Map<string, Rule[]>;
  unread: string[];
}

const splitTop = (text: string, joints: RegExp): { part: string; joint: string }[] => {
  const out: { part: string; joint: string }[] = [];
  let [depth, quote, part, joint] = [0, '', '', ' '];
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && joints.test(c)) {
      let run = c;
      while (joints.test(text[i + 1] ?? '')) run += text[++i];
      if (part) out.push({ part, joint });
      joint = run.trim() || ' ';
      part = '';
      continue;
    }
    part += c;
  }
  if (part) out.push({ part, joint });
  return out;
};

class Unread extends Error {}

const PART = /^(?:\*|([a-zA-Z][\w-]*)|\.((?:\\.|[\w-])+)|#([\w-]+)|\[([\w:-]+)(?:([~^$*|]?=)"?([^"\]]*)"?)?\]|:([\w-]+)(?:\((.*)\))?)/s;

/** The end of the first simple selector of a text, with its brackets. */
function firstPart(text: string): string {
  if (!text.startsWith(':')) return PART.exec(text)?.[0] ?? '';
  const name = /^:[\w-]+/.exec(text)?.[0] ?? '';
  if (text[name.length] !== '(') return name;
  let depth = 0;
  for (let i = name.length; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return text.slice(0, i + 1);
  }
  return '';
}

function readCompound(text: string): { test: Test; weight: number; key: string } {
  const tests: Test[] = [];
  let [weight, key, rest] = [0, '*', text];
  while (rest) {
    const part = firstPart(rest);
    const m = PART.exec(part);
    if (!part || !m) throw new Unread(text);
    rest = rest.slice(part.length);
    const [, tag, cls, id, attr, op, value = '', pseudo, inside = ''] = m;
    if (tag) {
      tests.push((h) => h.name === tag);
      weight += 1;
      if (key === '*') key = tag;
    } else if (cls) {
      const name = cls.replace(/\\(.)/g, '$1');
      tests.push((h) => h.classes.has(name));
      weight += 100;
      key = `.${name}`;
    } else if (id) {
      tests.push((h) => h.attrs.get('id') === id);
      weight += 10_000;
    } else if (attr) {
      weight += 100;
      tests.push((h) => {
        const own = h.attrs.get(attr);
        if (own === undefined) return false;
        if (op === undefined) return true;
        if (op === '=') return own === value;
        if (op === '^=') return own.startsWith(value);
        if (op === '$=') return own.endsWith(value);
        if (op === '*=') return own.includes(value);
        return op === '~=' && own.split(/\s+/).includes(value);
      });
    } else if (pseudo === 'root') {
      tests.push((h) => h.parent === undefined);
      weight += 100;
    } else if (pseudo === 'is' || pseudo === 'where' || pseudo === 'not') {
      const inner = argumentsOf(inside).map(readSelector);
      tests.push(pseudo === 'not' ? (h) => !inner.some((s) => matches(s, h)) : (h) => inner.some((s) => matches(s, h)));
      if (pseudo !== 'where') weight += Math.max(0, ...inner.map((s) => s.weight));
    } else if (part !== '*') throw new Unread(text);
  }
  return { test: (h) => tests.every((t) => t(h)), weight, key };
}

function readSelector(text: string): Selector {
  const parts = splitTop(text.trim(), /[\s>+]/).map(({ part, joint }) => ({ ...readCompound(part), joint }));
  const last = parts.at(-1);
  if (!last) throw new Unread(text);
  const steps = parts.map(({ test, joint }): Step => {
    if (joint !== ' ' && joint !== '>' && joint !== '+') throw new Unread(text);
    return { test, joint };
  });
  return { steps: steps.reverse(), weight: parts.reduce((sum, p) => sum + p.weight, 0), key: last.key };
}

function matches({ steps }: Selector, host: Host, from = 0): boolean {
  const step = steps[from];
  if (!step?.test(host)) return false;
  if (from === steps.length - 1) return true;
  const rest = (h: Host | undefined): boolean => h !== undefined && matches({ steps, weight: 0, key: '' }, h, from + 1);
  if (step.joint === '>') return rest(host.parent);
  if (step.joint === '+') return rest(host.before);
  for (let up = host.parent; up; up = up.parent) if (rest(up)) return true;
  return false;
}

export function readDeclarations(text: string): Declaration[] {
  return splitTop(text, /;/).flatMap(({ part }) => {
    const colon = part.indexOf(':');
    if (colon < 0) return [];
    const value = part.slice(colon + 1).trim();
    const important = /!important\s*$/.test(value);
    const name = part.slice(0, colon).trim();
    return [{ name: name.startsWith('--') ? name : name.toLowerCase(), value: value.replace(/\s*!important\s*$/, ''), important }];
  });
}

const cache = new Map<string, Sheet>();
const CACHE = 8;

/** The rules of a sheet. What is inside an `@media` or an `@keyframes` stays out: it is for a printer, a reader or a moment. */
export function readSheet(css: string): Sheet {
  const known = cache.get(css);
  if (known) return known;
  const sheet: Sheet = { byKey: new Map(), unread: [] };
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let [i, order] = [0, 0];
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    let [depth, end] = [1, open + 1];
    while (end < text.length && depth > 0) {
      if (text[end] === '{') depth++;
      else if (text[end] === '}') depth--;
      end++;
    }
    const head = text.slice(i, open).replace(/@(?:import|charset)[^;]*;/g, '').trim();
    i = end;
    if (head.startsWith('@')) continue;
    const declarations = readDeclarations(text.slice(open + 1, end - 1));
    for (const written of argumentsOf(head)) {
      try {
        const selector = readSelector(written);
        const list = sheet.byKey.get(selector.key);
        const rule = { selector, declarations, order: order++ };
        if (list) list.push(rule);
        else sheet.byKey.set(selector.key, [rule]);
      } catch (error) {
        if (!(error instanceof Unread)) throw error;
        // What a `::after` paints is not a part of an SVG.
        if (!written.includes('::')) sheet.unread.push(written);
      }
    }
  }
  if (cache.size >= CACHE) cache.delete(cache.keys().next().value ?? '');
  cache.set(css, sheet);
  return sheet;
}

/** What goes down from an element to the ones inside it. */
const INHERITED = new Set(['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'color', 'font-size', 'font-weight', 'font-family', 'font-style', 'letter-spacing', 'text-transform', 'text-anchor', 'dominant-baseline', 'paint-order', 'visibility', 'marker-start', 'marker-end', 'marker-mid', 'marker']);
const OWN = new Set(['opacity', 'display', 'filter', 'clip-path', 'mask', 'mix-blend-mode', 'vector-effect', 'transform', 'stop-color', 'stop-opacity']);
const isWritten = (name: string): boolean => INHERITED.has(name) || OWN.has(name);

export type Style = ReadonlyMap<string, string>;

function substitute(value: string, style: ReadonlyMap<string, string>, depth = 0): string | undefined {
  const at = value.indexOf('var(');
  if (at < 0) return value;
  if (depth > 16) return undefined;
  let [level, end] = [0, at + 3];
  for (; end < value.length; end++) {
    if (value[end] === '(') level++;
    else if (value[end] === ')' && --level === 0) break;
  }
  const [name = '', ...fallback] = argumentsOf(value.slice(at + 4, end));
  const own = style.get(name) ?? (fallback.length > 0 ? fallback.join(', ') : undefined);
  const found = own === undefined ? undefined : substitute(own, style, depth + 1);
  return found === undefined ? undefined : substitute(value.slice(0, at) + found + value.slice(end + 1), style, depth + 1);
}

/** The style of an element, from the sheet, its attributes and the style of the one around it. A `var()` with no value leaves the property as if it was not written. */
export function styleOf(host: Host, sheet: Sheet, above?: Style): Style {
  const found: { d: Declaration; weight: number; order: number }[] = [];
  for (const [name, value] of host.attrs) if (isWritten(name)) found.push({ d: { name, value, important: false }, weight: -1, order: 0 });
  const keys = ['*', host.name, ...[...host.classes].map((c) => `.${c}`)];
  for (const key of keys) {
    for (const rule of sheet.byKey.get(key) ?? []) if (matches(rule.selector, host)) for (const d of rule.declarations) found.push({ d, weight: rule.selector.weight, order: rule.order });
  }
  const own = host.attrs.get('style');
  if (own) for (const d of readDeclarations(own)) found.push({ d, weight: 1e9, order: 0 });
  found.sort((a, b) => Number(a.d.important) - Number(b.d.important) || a.weight - b.weight || a.order - b.order);
  const out = new Map<string, string>();
  for (const [name, value] of above ?? []) if (name.startsWith('--') || INHERITED.has(name)) out.set(name, value);
  const last = new Map<string, string>();
  for (const { d } of found) last.set(d.name, d.value);
  for (const [name, value] of last) if (name.startsWith('--')) out.set(name, value);
  for (const [name, value] of out) {
    if (!name.startsWith('--') || !last.has(name)) continue;
    const whole = substitute(value, new Map([...out].filter(([other]) => other !== name)));
    if (whole === undefined) out.delete(name);
    else out.set(name, whole);
  }
  const marker = last.get('marker');
  if (marker !== undefined) for (const side of ['marker-start', 'marker-mid', 'marker-end']) if (!last.has(side)) last.set(side, marker);
  for (const [name, value] of last) {
    if (name.startsWith('--') || !isWritten(name)) continue;
    const whole = substitute(value, out);
    if (whole === undefined || whole === 'inherit') continue;
    out.set(name, name === 'font-size' ? sizeOf(whole, above?.get('font-size')) : whole);
  }
  return out;
}

const PER_UNIT: Record<string, number> = { px: 1, pt: 96 / 72, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, '': 1 };

/** A font size in pixels, as text. */
function sizeOf(written: string, above = '16'): string {
  const [, value = '', unit = ''] = /^([\d.]+)(\w*|%)$/.exec(written.trim()) ?? [];
  if (value === '') return above;
  if (unit === 'em') return String(Number(value) * parseFloat(above));
  if (unit === '%') return String((Number(value) * parseFloat(above)) / 100);
  if (unit === 'rem') return String(Number(value) * 16);
  return String(Number(value) * (PER_UNIT[unit] ?? 1));
}
