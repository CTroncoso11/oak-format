import { ownIconTexts } from '../../i18n/own-icon.js';
import { Refusal, readSvg, type SvgElement } from './svg-reader.js';
import { hasColors, hasFigures, withFewDashes, writePart, type Part } from './svg-part.js';
import { ROOT, isGradient, kindOf, numbersOf, type Kind } from './svg-values.js';
import type { IconBody } from './types.js';

/* Makes an icon from zero with what the closed lists know of an .svg. */

/** It goes before the number of a gradient until the icon has its mark; no value of an icon can hold it. */
export const PENDING = '~';

const childrenOf = (element: SvgElement, kind: Kind): { child: SvgElement; childKind: Kind }[] =>
  element.children.flatMap((child) => {
    const childKind = kind.children.includes(child.name) ? kindOf(child.name) : undefined;
    return childKind ? [{ child, childKind }] : [];
  });

/** The gradients that have colours, by their names in the file. Of two with the same name the first one counts, as in a browser. */
function gradientsIn(element: SvgElement, kind: Kind, found = new Map<string, SvgElement>()): Map<string, SvgElement> {
  for (const { child, childKind } of childrenOf(element, kind)) {
    const name = child.attrs.get('id');
    if (!isGradient(child.name)) gradientsIn(child, childKind, found);
    else if (name !== undefined && !found.has(name) && childrenOf(child, childKind).length > 0) found.set(name, child);
  }
  return found;
}

/** What a `style` says, as if each thing was an attribute. */
const declarationsOf = (style = ''): [string, string][] =>
  style.split(';').flatMap((part): [string, string][] => {
    const colon = part.indexOf(':');
    return colon < 0 ? [] : [[part.slice(0, colon).trim(), part.slice(colon + 1)]];
  });

function partOf(root: SvgElement): Part {
  const gradients = [...gradientsIn(root, ROOT)].map(([name, element], i) => ({ name, element, id: `${PENDING}${i}` }));
  const byName = new Map(gradients.map(({ name, id }) => [name, id]));
  const byElement = new Map(gradients.map(({ element, id }) => [element, id]));

  const attrsOf = (element: SvgElement, { attrs, styled }: Kind): Map<string, string> => {
    const out = new Map<string, string>();
    const put = (allowed: Kind['attrs'], name: string, value: string): void => {
      const clean = Object.hasOwn(allowed, name) ? allowed[name]?.(value, byName) : undefined;
      if (clean !== undefined) out.set(name, clean);
    };
    for (const [name, value] of element.attrs) put(attrs, name, value);
    for (const [name, value] of declarationsOf(element.attrs.get('style'))) put(styled, name, value);
    return out;
  };

  const partsIn = (element: SvgElement, kind: Kind): Part[] =>
    childrenOf(element, kind).flatMap(({ child, childKind }): Part[] => {
      const { name } = child;
      const attrs = attrsOf(child, childKind);
      const children = partsIn(child, childKind);
      if (isGradient(name)) {
        const id = byElement.get(child);
        return id === undefined ? [] : [{ name, attrs: new Map([['id', id], ...attrs]), children }];
      }
      const drawsNothing = childKind.children.length > 0 ? children.length === 0 : childKind.needs?.some((key) => !attrs.has(key));
      return drawsNothing ? [] : [{ name, attrs, children }];
    });

  return { name: 'g', attrs: attrsOf(root, ROOT), children: partsIn(root, ROOT) };
}

/** The smallest side of an icon: with less, the numbers of the drawing have no end. */
const SIDE_MIN = 0.01;

const isBox = (box: readonly number[] | undefined): box is readonly number[] => box?.length === 4 && box.slice(2).every((side) => side >= SIDE_MIN);

function boxOf({ attrs }: SvgElement): readonly number[] {
  const pixels = (key: string): string => (attrs.get(key) ?? '').trim().replace(/px$/, '');
  const box = [attrs.get('viewBox') ?? '', `0 0 ${pixels('width')} ${pixels('height')}`].map(numbersOf).find(isBox);
  if (!box) throw new Refusal(() => ownIconTexts().noSize);
  return box;
}

/** The icon of an .svg, or a thrown `Refusal`. */
export function buildIcon(svg: string): IconBody {
  const root = readSvg(svg);
  const box = boxOf(root);
  const vb = box.join(' ');
  if (root.children.length === 0) return { vb, body: '' };
  const part = withFewDashes(partOf(root), Math.max(...box.slice(2)));
  if (!hasFigures(part)) throw new Refusal(() => ownIconTexts().nothingLeft);
  /** Without a colour of its own it takes the colour of the icons of its box. */
  const usual: [string, string][] = [['fill', hasColors(part) ? '#000' : 'currentColor'], ['stroke', 'none']];
  return { vb, body: writePart({ ...part, attrs: new Map([...usual, ...part.attrs]) }) };
}
