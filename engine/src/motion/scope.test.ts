import { describe, expect, it } from 'vitest';
import { scopedCss } from './scope.js';

describe('the rules of one page among others', () => {
  it('puts the class of the page before each selector', () => {
    expect(scopedCss('a,b>c{x:1}d{y:2}', 'p1')).toBe('.p1 a,.p1 b>c{x:1}.p1 d{y:2}');
  });

  it('does not cut a selector at a comma of a list or of a text', () => {
    expect(scopedCss('g:is(.a,.b),g[data-id="x,{y}"]{z:1}', 'p1')).toBe('.p1 g:is(.a,.b),.p1 g[data-id="x,{y}"]{z:1}');
  });

  it('goes into a media query and leaves the frames alone', () => {
    expect(scopedCss('@media print{a{x:1}b{y:2}}@keyframes k{0%{x:1}100%{x:2}}', 'p1')).toBe('@media print{.p1 a{x:1}.p1 b{y:2}}@keyframes k{0%{x:1}100%{x:2}}');
  });

  it('gives each page its own names of animations', () => {
    expect(scopedCss('@keyframes oakm-n0{0%{x:1}}a{animation:oakm-n0 1s}', 'p1')).toBe('@keyframes oakm-p1-n0{0%{x:1}}.p1 a{animation:oakm-p1-n0 1s}');
  });

  it('keeps on the root what is of the root', () => {
    expect(scopedCss('.oak-pulse g{x:1}:root{y:2}', 'p1')).toBe('.p1.oak-pulse g{x:1}:root{y:2}');
  });
});
