import { ownIconTexts } from '../../i18n/own-icon.js';
import { sceneTexts } from '../../i18n/scene.js';
import { ICON_ELEMENTS_MAX, ICON_LEVELS_MAX } from '../limits.js';

/*
 * Reads the text of an .svg that nobody checked. It takes less than an XML reader does: what it does not know how to read
 * it refuses, so there are no two ways to read the same icon. Its time grows with the length of the text and no more.
 */

/** Why an icon is not taken; the text is made when somebody reads it, in the language of that moment. */
export class Refusal {
  constructor(readonly reason: () => string) {}
}

const refuse = (reason: () => string): never => {
  throw new Refusal(reason);
};
const broken = (): never => refuse(() => ownIconTexts().broken);

export interface SvgElement {
  name: string;
  attrs: ReadonlyMap<string, string>;
  children: SvgElement[];
}

const HALF_LETTER = /[\ud800-\udfff]/u;
const NOT_TEXT = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/;
const OTHER_ENTITY = /&(?!(?:amp|lt|gt|quot|apos);)/;
const ENTITIES: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };

const NAME = String.raw`[\p{L}_][\p{L}\p{N}_:.\-]*`;
const TEXT = /[^<]*/y;
const COMMENT = '<!--';
const OPEN = new RegExp(`<(${NAME})`, 'uy');
const ATTRIBUTE = new RegExp(String.raw`\s+(${NAME})\s*=\s*(?:"([^"<]*)"|'([^'<]*)')`, 'uy');
const OPEN_END = /\s*(\/?)>/y;
const CLOSE = new RegExp(String.raw`</(${NAME})\s*>`, 'uy');

function checkText(text: string): void {
  if (OTHER_ENTITY.test(text)) refuse(() => ownIconTexts().entity);
}

function valueOf(written: string): string {
  if (written.includes('\\')) refuse(() => ownIconTexts().backslash);
  checkText(written);
  return written.replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? '');
}

/** The root of the file with all that is in it, or a thrown `Refusal`. */
export function readSvg(svg: string): SvgElement {
  if (HALF_LETTER.test(svg) || NOT_TEXT.test(svg)) refuse(() => ownIconTexts().characters);
  let at = 0;
  const take = (pattern: RegExp): RegExpExecArray | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(svg) ?? undefined;
    if (found) at = pattern.lastIndex;
    return found;
  };
  const skipTo = (end: string): void => {
    const found = svg.indexOf(end, at);
    if (found < 0) broken();
    at = found + end.length;
  };

  const attributes = (): Map<string, string> => {
    const attrs = new Map<string, string>();
    for (let found = take(ATTRIBUTE); found; found = take(ATTRIBUTE)) {
      const name = found[1] ?? '';
      if (attrs.has(name)) broken();
      attrs.set(name, valueOf(found[2] ?? found[3] ?? ''));
    }
    return attrs;
  };

  const open: SvgElement[] = [];
  let root: SvgElement | undefined;
  let count = 0;
  while (at < svg.length) {
    const text = take(TEXT)?.[0] ?? '';
    if (open.length === 0 && text.trim() !== '') broken();
    checkText(text);
    if (at >= svg.length) break;
    if (svg.startsWith(COMMENT, at)) {
      at += COMMENT.length;
      skipTo('-->');
    } else if (svg.startsWith('<!', at)) {
      const cdata = svg.startsWith('<![', at);
      refuse(() => (cdata ? ownIconTexts().cdata : ownIconTexts().doctype));
    } else if (svg.startsWith('<?', at)) {
      skipTo('?>');
    } else if (svg.startsWith('</', at)) {
      const name = take(CLOSE)?.[1] ?? broken();
      if (open.pop()?.name !== name) broken();
    } else {
      const name = take(OPEN)?.[1] ?? broken();
      const element: SvgElement = { name, attrs: attributes(), children: [] };
      const end = take(OPEN_END) ?? broken();
      const parent = open.at(-1);
      if (parent) {
        parent.children.push(element);
        if (++count > ICON_ELEMENTS_MAX) refuse(() => ownIconTexts().tooMany(ICON_ELEMENTS_MAX));
        if (open.length > ICON_LEVELS_MAX) refuse(() => ownIconTexts().tooDeep(ICON_LEVELS_MAX));
      } else {
        if (root) broken();
        if (name !== 'svg') refuse(() => sceneTexts().iconText);
        root = element;
      }
      if (end[1] === '') open.push(element);
    }
  }
  if (!root || open.length > 0) return broken();
  return root;
}
