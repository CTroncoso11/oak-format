import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { pageTurnOf } from './page-turn.js';

/* What the viewer plays when a person goes to another page. */

const pages = (root: JsonObject): JsonObject => ({ type: 'pages', format: 4, pages: [{ id: 'a', diagram: { type: 'flow', nodes: [{ id: 'n', label: 'N' }], edges: [] } }], ...root });
const drop: JsonObject = { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }, { at: 60, y: 10, ease: 'linear' }] };

describe('the change of page', () => {
  it.each([['fade', ['opacity']], ['slide', ['opacity', 'translate']], ['zoom', ['opacity', 'scale']]])('%s moves %j and ends in the page as it is', (name, properties) => {
    const turn = pageTurnOf(pages({ pageTransition: name }));
    expect(turn?.durationMs).toBe(400);
    expect(turn?.tracks.map(({ property }) => property)).toEqual(properties);
    const ends = turn?.tracks.map(({ property, frames }) => [property, frames.at(-1)?.offset, frames.at(-1)?.value]);
    expect(ends).toEqual(properties.map((property) => [property, 1, { opacity: '1', translate: '0px 0px', scale: '1' }[property]]));
  });

  it('takes a transition of the file with its points, its curves and its time', () => {
    const turn = pageTurnOf(pages({ pageTransition: 'drop', transitions: { drop } }));
    expect(turn?.durationMs).toBe(500);
    expect(turn?.tracks.find(({ property }) => property === 'translate')?.frames).toEqual([
      { offset: 0, value: '0px -60px', easing: 'linear' },
      { offset: 0.6, value: '0px 10px', easing: 'cubic-bezier(0.645,0.045,0.355,1)' },
      { offset: 1, value: '0px 0px', easing: 'linear' },
    ]);
  });

  it('blurs without a trace of the light that it does not have', () => {
    const valuesOf = (look: JsonObject): string[] | undefined => {
      const file = pages({ pageTransition: 'soft', transitions: { soft: { durationMs: 400, frames: [{ at: 0, ...look }] } } });
      return pageTurnOf(file)?.tracks.find(({ property }) => property === 'filter')?.frames.map(({ value }) => value);
    };
    expect(valuesOf({ blur: 8 })).toEqual(['blur(8px)', 'blur(0px)']);
    expect(valuesOf({ glow: 12 })).toEqual(['drop-shadow(0 0 12px var(--accent))', 'drop-shadow(0 0 0px transparent)']);
  });

  it('takes one of a package, by its name alone or with that of the package', () => {
    const file = (pageTransition: string): JsonObject => pages({ pageTransition, packages: { 'acme/brand': { version: 1, order: 1, transitions: { drop } } } });
    expect(pageTurnOf(file('drop'))?.durationMs).toBe(500);
    expect(pageTurnOf(file('brand.drop'))?.durationMs).toBe(500);
  });

  it('is nothing for a name that does not exist, for another format and for a name of an object', () => {
    expect(pageTurnOf(pages({ pageTransition: 'nope' }))).toBeUndefined();
    expect(pageTurnOf(pages({ pageTransition: 'toString', transitions: { drop } }))).toBeUndefined();
    expect(pageTurnOf(pages({ pageTransition: 'fade', format: 3 }))).toBeUndefined();
    expect(pageTurnOf(pages({}))).toBeUndefined();
  });
});
