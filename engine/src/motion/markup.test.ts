import { describe, expect, it } from 'vitest';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { addClass, addStyle, attributeOf, classesOf, elementsIn, isElement, readMarkup, setAttribute, wrapChildren, writeMarkup, elementsOf, hasClass, unescapeXml } from './markup.js';

const first = (markup: string) => {
  const el = readMarkup(markup).children.find(isElement);
  if (!el) throw new Error('no element');
  return el;
};

describe('the tree of a drawing', () => {
  it('gives back the same text when nothing changes', async () => {
    const drawings = [
      { type: 'flow', nodes: [{ id: 'a', label: 'A & <b> "c"' }, { id: 'b', label: 'B', kind: 'decision' }], edges: [{ from: 'a', to: 'b', label: 'x > y' }] },
      { type: 'er', entities: [{ id: 'u', name: 'U', columns: [{ name: 'id', type: 'int', pk: true }] }] },
    ];
    for (const drawing of drawings) {
      const { svg } = await renderDiagram(parseDiagram(drawing));
      expect(writeMarkup(readMarkup(svg))).toBe(svg);
    }
  });

  it('keeps comments, styles, sections and tags that do not match', () => {
    for (const text of ['<!-- <g> --><g a="1>2"/>', '<style>a>b{c:"</g>"}</style>', '<![CDATA[<g>]]>x', '<g><rect></g></p>y', 'only text', '']) expect(writeMarkup(readMarkup(text))).toBe(text);
  });

  it('writes, changes and takes away attributes, with their text escaped', () => {
    const el = first('<rect x="1"/>');
    setAttribute(el, 'y', '"<&>');
    expect(writeMarkup(el)).toBe('<rect x="1" y="&quot;&lt;&amp;&gt;"/>');
    expect(attributeOf(el, 'y')).toBe('"<&>');
    setAttribute(el, 'x', '$&');
    setAttribute(el, 'y', undefined);
    expect(writeMarkup(el)).toBe('<rect x="$&amp;"/>');
  });

  it('does not take for an attribute what is inside the value of another', () => {
    const el = first('<g data-id="g class=" class="a"/>');
    setAttribute(el, 'class', 'b');
    expect(writeMarkup(el)).toBe('<g data-id="g class=" class="b"/>');
    setAttribute(el, 'class', undefined);
    setAttribute(el, 'id', undefined);
    expect(writeMarkup(el)).toBe('<g data-id="g class="/>');
  });

  it('adds classes once and styles after the own ones', () => {
    const el = first('<g class="a" style="fill:red;"></g>');
    addClass(el, 'b');
    addClass(el, 'b');
    addStyle(el, 'fill:blue');
    expect(classesOf(el)).toEqual(['a', 'b']);
    expect(attributeOf(el, 'style')).toBe('fill:red;fill:blue');
  });

  it('wraps what is inside and leaves the title out', () => {
    const el = first('<g><title>t</title><rect/><defs/></g>');
    wrapChildren(el, 'in', ({ name }) => name === 'defs');
    expect(writeMarkup(el)).toBe('<g><title>t</title><defs/><g class="in"><rect/></g></g>');
    expect([...elementsIn(el)].map(({ name }) => name)).toEqual(['title', 'defs', 'g', 'rect']);
  });
});

describe('the attributes of an element', () => {
  it('are those of its tag also when somebody writes the tag by hand', () => {
    const [el] = elementsOf('<rect class="a b" x="1"/>');
    if (!el) throw new Error('no element');
    expect([attributeOf(el, 'x'), hasClass(el, 'a')]).toEqual(['1', true]);
    el.open = '<path class="c" x="2"/>';
    expect([attributeOf(el, 'x'), classesOf(el)]).toEqual(['2', ['c']]);
    setAttribute(el, 'x', '3');
    addClass(el, 'd');
    expect([attributeOf(el, 'x'), classesOf(el), el.open]).toEqual(['3', ['c', 'd'], '<path class="c d" x="3"/>']);
  });

  it('do not change with the list that they give', () => {
    const [el] = elementsOf('<g class="a"></g>');
    if (!el) throw new Error('no element');
    classesOf(el).push('b');
    expect(classesOf(el)).toEqual(['a']);
  });
});

describe('unescapeXml', () => {
  it('reads the names and the numbers of the characters', () => {
    expect(unescapeXml('a &lt;b&gt; &amp;amp; &quot;c&quot; &#65;&#x1F600;')).toBe('a <b> &amp; "c" A\u{1F600}');
  });

  it('leaves as it is a number that no character has', () => {
    for (const text of ['&#x110000;', '&#9999999999;']) expect(unescapeXml(text)).toBe(text);
    expect(unescapeXml('&#x10FFFF;')).toBe('\u{10FFFF}');
  });
});
