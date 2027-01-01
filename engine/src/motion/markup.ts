export interface Tag {
  name: string;
  /** The raw open tag, `<g class="…">`, or `</g>` for a close tag. */
  raw: string;
  attrs: Map<string, string>;
  close: boolean;
  selfClose: boolean;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function unescapeXml(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? whole;
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const ATTRIBUTE = /\s([\w:.-]+)="([^"]*)"/g;

export function attrsOf(open: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of open.matchAll(ATTRIBUTE)) {
    if (m[1] !== undefined && m[2] !== undefined) out.set(m[1], unescapeXml(m[2]));
  }
  return out;
}

export const classList = (attrs: ReadonlyMap<string, string>): string[] => (attrs.get('class') ?? '').split(/\s+/).filter(Boolean);

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)([a-zA-Z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;

/** An open tag with other values in its attributes, as they are written; `undefined` takes one away. A value that looks like an attribute (`"g id="`) is not one. */
export const mapAttributes = (open: string, write: (name: string, value: string) => string | undefined): string =>
  open.replace(ATTRIBUTE, (whole: string, name: string, value: string) => {
    const now = write(name, value);
    return now === undefined ? '' : now === value ? whole : ` ${name}="${now}"`;
  });

/** The markup with other open tags and other `<style>` blocks; the texts, the comments and the scripts stay. */
export const mapTags = (markup: string, write: { tag: (open: string) => string; style: (block: string) => string }): string =>
  markup.replace(TOKEN, (raw: string, block: string | undefined, slash: string | undefined, name: string | undefined) =>
    block === 'style' ? write.style(raw) : name !== undefined && slash !== '/' ? write.tag(raw) : raw,
  );

/** Every element tag in document order; comments, declarations and the bodies of style/script are skipped. */
export function* tags(markup: string): Generator<Tag> {
  for (const m of markup.matchAll(TOKEN)) {
    const name = m[3];
    if (name === undefined) continue;
    yield { name, raw: m[0], attrs: attrsOf(m[4] ?? ''), close: m[2] === '/', selfClose: m[5] === '/' };
  }
}

/** Where the element `name` that opens at or after `from` ends: at its own close tag, not at the one of another with the same name inside it. */
export function elementEnd(markup: string, name: string, from = 0): number | undefined {
  const tag = new RegExp(`<(/?)${name}\\b[^>]*?(/?)>`, 'g');
  tag.lastIndex = from;
  let depth = 0;
  for (let found = tag.exec(markup); found; found = tag.exec(markup)) {
    if (found[1]) depth--;
    else if (!found[2]) depth++;
    if (depth <= 0) return tag.lastIndex;
  }
  return undefined;
}

/** A CSS string body that is also safe inside an XML `<style>`. */
export function cssString(s: string): string {
  return s.replace(/["\\<>&\n\r\f]/g, (c) => (c === '"' || c === '\\' ? `\\${c}` : `\\${c.charCodeAt(0).toString(16)} `));
}

/** An element of a drawing that can be changed and written again. `open` and `close` are its raw tags; `close` is '' for `<rect …/>`. */
export interface MarkupElement {
  name: string;
  open: string;
  close: string;
  children: MarkupNode[];
}
/** An element, or the text between two of them as it is written. */
export type MarkupNode = MarkupElement | string;

export const isElement = (node: MarkupNode): node is MarkupElement => typeof node !== 'string';

/** The markup as a tree. `writeMarkup` gives back the same text, byte for byte, when nothing changes. */
export function readMarkup(markup: string): MarkupElement {
  const root: MarkupElement = { name: '', open: '', close: '', children: [] };
  const stack = [root];
  let at = 0;
  for (const m of markup.matchAll(TOKEN)) {
    const top = stack.at(-1) ?? root;
    const [raw, , slash, name, , selfClose] = m;
    if (name === undefined) continue;
    if (m.index > at) top.children.push(markup.slice(at, m.index));
    at = m.index + raw.length;
    if (slash === '/') {
      const from = stack.map((el) => el.name).lastIndexOf(name);
      const closed = from > 0 ? stack[from] : undefined;
      if (!closed) {
        top.children.push(raw);
        continue;
      }
      closed.close = raw;
      stack.length = from;
      continue;
    }
    const el: MarkupElement = { name, open: raw, close: '', children: [] };
    top.children.push(el);
    if (selfClose !== '/') stack.push(el);
  }
  if (at < markup.length) (stack.at(-1) ?? root).children.push(markup.slice(at));
  return root;
}

/** The elements that a text of markup writes. */
export const elementsOf = (markup: string): MarkupElement[] => readMarkup(markup).children.filter(isElement);

export const writeMarkup = (node: MarkupNode): string => (isElement(node) ? node.open + node.children.map(writeMarkup).join('') + node.close : node);

/** Every element under this one, in document order. */
export function* elementsIn(el: MarkupElement): Generator<MarkupElement> {
  for (const child of el.children) {
    if (!isElement(child)) continue;
    yield child;
    yield* elementsIn(child);
  }
}

interface ReadTag {
  open: string;
  attrs: ReadonlyMap<string, string>;
  classes: readonly string[];
}
const readTags = new WeakMap<MarkupElement, ReadTag>();

/** The attributes of an element, read once for each open tag that it has: `open` can be written from anywhere, so what was read counts only while it is the same text. */
function tagOf(el: MarkupElement): ReadTag {
  const known = readTags.get(el);
  if (known?.open === el.open) return known;
  const attrs = attrsOf(el.open);
  const tag = { open: el.open, attrs, classes: classList(attrs) };
  readTags.set(el, tag);
  return tag;
}

export const attributeOf = (el: MarkupElement, name: string): string | undefined => tagOf(el).attrs.get(name);
export const numberOf = (el: MarkupElement, name: string): number => Number(attributeOf(el, name) ?? 0);
export const classesOf = (el: MarkupElement): string[] => [...tagOf(el).classes];
export const hasClass = (el: MarkupElement, name: string): boolean => tagOf(el).classes.includes(name);

const escapeAttribute = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Writes an attribute of an element, or takes it away with `undefined`. */
export function setAttribute(el: MarkupElement, name: string, value: string | undefined): void {
  const written = value === undefined ? undefined : escapeAttribute(value);
  if (attributeOf(el, name) !== undefined) el.open = mapAttributes(el.open, (key, old) => (key === name ? written : old));
  else if (written !== undefined) el.open = el.open.replace(/\s*(\/?)>$/, (_end, slash: string) => ` ${name}="${written}"${slash}>`);
}

export const setClasses = (el: MarkupElement, classes: readonly string[]): void => setAttribute(el, 'class', classes.length > 0 ? [...new Set(classes)].join(' ') : undefined);

export const addClass = (el: MarkupElement, name: string): void => setClasses(el, [...classesOf(el), name]);

/** Adds declarations after those of its `style`, so they win over them. */
export function addStyle(el: MarkupElement, declarations: string): void {
  const own = attributeOf(el, 'style');
  setAttribute(el, 'style', own ? `${own.replace(/;\s*$/, '')};${declarations}` : declarations);
}

/** A new element without attributes. */
export const plainElement = (name: string, children: MarkupNode[]): MarkupElement => ({ name, open: `<${name}>`, close: `</${name}>`, children });
export const defsOf = (children: MarkupNode[]): MarkupElement => plainElement('defs', children);

/** A new group around what is given. */
export const groupOf = (className: string, children: MarkupNode[]): MarkupElement => ({ name: 'g', open: `<g class="${className}">`, close: '</g>', children });

/** Puts all that is in an element inside a new group, but what `isOutside`; a `<title>` always stays out, because it names the whole element. */
export function wrapChildren(el: MarkupElement, className: string, isOutside: (child: MarkupElement) => boolean = () => false): MarkupElement {
  const outside = el.children.filter((child) => isElement(child) && (child.name === 'title' || isOutside(child)));
  const group = groupOf(className, el.children.filter((child) => !outside.includes(child)));
  el.children = [...outside, group];
  return group;
}
