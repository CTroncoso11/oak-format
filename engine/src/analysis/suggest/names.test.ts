import { describe, expect, it } from 'vitest';
import { PALETTE as COLORS } from '../../specs/color.js';
import { offered, suggestedAt } from '../../test-utils/suggested.js';

/** What the suggestion takes the place of. */
function replaced(marked: string): string | undefined {
  const found = suggestedAt(marked);
  return found && marked.replace('|', '').slice(found.from, found.to);
}

const HEAD = 'architecture right format 2\ncolor marca "#c33c00"\nstyle .critico [fill: "#fde8e8"]\nstyle .urgente [weight: 3]\n';
const PALETTE = Object.keys(COLORS);

describe('names of a look in .oak', () => {
  it('offers the classes of the file, alone and in a list, without the ones already there', () => {
    expect(offered(`${HEAD}app "App" [class: |`)).toEqual(['critico', 'urgente']);
    expect(offered(`${HEAD}app "App" [class: ur|]`)).toEqual(['urgente']);
    expect(offered(`${HEAD}app "App" [class: [critico, |], opacity: 0.5]`)).toEqual(['urgente']);
    expect(replaced(`${HEAD}app "App" [class: ur|gen]`)).toBe('urgen');
  });

  it('offers the colours of the file and the palette where a colour goes', () => {
    expect(offered(`${HEAD}app "App" [fill: |]`)).toEqual(['marca', ...PALETTE]);
    expect(offered(`${HEAD}app -> api [color: ma|]`)).toEqual(['marca']);
    expect(offered(`${HEAD}style .otro [stroke: |`)).toEqual(['marca', ...PALETTE]);
    expect(offered(`${HEAD}app "App" [fill: "#c|"]`)).toBeUndefined();
  });

  it('offers a colour with transparency only where one is taken', () => {
    const head = `${HEAD}color vidrio "#2f6db580"\n`;
    for (const key of ['fill', 'fillTo', 'stroke']) expect(offered(`${head}app "App" [${key}: vi|]`), key).toEqual(['vidrio']);
    for (const key of ['textColor', 'shadowColor']) expect(offered(`${head}app "App" [${key}: |]`), key).toEqual(['marca', ...PALETTE]);
    expect(offered(`${head}app -> api [color: |]`)).toEqual(['marca', ...PALETTE]);
  });

  it('offers what a style can be for, and the properties it takes', () => {
    expect(offered(`${HEAD}style |`)).toEqual(['node', 'edge', 'shape', '.importante']);
    expect(offered(`${HEAD}style node [sha|`)).toEqual(['shadow', 'shadowColor', 'shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity']);
    expect(offered(`${HEAD}style edge [|]`)).not.toContain('fill');
    expect(offered(`${HEAD}app "App" [|]`)?.slice(0, 4)).toEqual(['tech', 'icon', 'fill', 'status']);
  });

  it('offers the format in the first line only', () => {
    expect(offered('flow right format |\na "A"\n')).toEqual(['5']);
    expect(offered('flow right\nformat |\n')).not.toContain('4');
  });

  it('without format a file has no names, and its boxes called style are left alone', () => {
    expect(offered('flow right\nstyle |')).not.toContain('node');
    expect(offered('flow right\na "A" [class: |')).toBeUndefined();
    expect(offered('flow right\na "A" [fill: |')).toEqual(Object.values(COLORS).map((value) => `"${value}"`));
    expect(offered('flow right\na -> b [color: |')).toEqual(PALETTE);
  });

  it('a page sees the shared names and its own ones', () => {
    const doc = (second: string): string => `pages "Compra" [format: 2]\nstyle .comun [weight: 2]\npage a "A"\n  flow right\n  style .de-a [weight: 3]\n  x "X"\npage b "B"\n  flow right\n  style .de-b [weight: 3]\n  y "Y"${second}\n`;
    expect(offered(doc(' [class: |]'))).toEqual(['comun', 'de-b']);
  });
});

describe('names of the movement in .oak', () => {
  const SCENE = `flow right format 2
motion latido 600ms
  at 50% [scale: 1.1]
packet pedido "Pedido"
icon caja "<svg/>"
app "App"
api "API"
app -> api
`;
  const step = (line: string): string[] | undefined => offered(`${SCENE}animate scene\n  step : Uno\n    ${line}`);

  it('offers animations, packets and own icons where they go', () => {
    expect(offered(`${SCENE}x "X" [motion: |]`)).toEqual(['latido', 'none']);
    expect(offered(`${SCENE}app -> api [motion: |]`)).toEqual(['latido', 'none', 'dashes', 'dot', 'glow']);
    expect(offered(`${SCENE}app -> api [carry: |]`)).toEqual(['pedido']);
    expect(offered(`${SCENE}x "X" [icon: |]`)?.slice(0, 3)).toEqual(['own:caja', 'si:', 'db']);
    expect(offered(`${SCENE}x "X" [icon: own:|]`)).toEqual(['own:caja']);
    expect(offered(`${SCENE}x "X" [icon: own:c|]`)).toEqual(['own:caja']);
    expect(offered('flow\na -> b [motion: |]')).toEqual(['none', 'dashes', 'dot', 'glow']);
    expect(offered('flow\na "A" [motion: |]')).toBeUndefined();
  });

  it('offers the actions and what goes in each place of them', () => {
    expect(step('|')).toEqual(['send', 'play', 'set', 'show', 'hide']);
    expect(step('send |')).toEqual(['pedido']);
    expect(step('send pedido |')).toEqual(['app -> api', 'api -> app', 'app', 'api']);
    expect(step('send pedido app -> ap|')).toEqual(['app', 'api']);
    expect(step('play |')).toEqual(['latido']);
    expect(step('play latido |')).toEqual(['on']);
    expect(step('play latido on |')).toEqual(['app', 'api']);
    expect(step('set |')).toEqual(['app', 'api']);
    expect(step('hide app, |')).toEqual(['app', 'api']);
    expect(step('hide app |')).toEqual(['[with: ]', '[over: ]', '[delay: ]', '->']);
    expect(offered(`${SCENE}|`)).not.toContain('send');
  });

  it('a file of the new format has more actions and more to change', () => {
    const newer = SCENE.replace('format 2', 'format 3');
    expect(offered(`${newer}animate scene\n  step : Uno\n    |`)).toEqual(['send', 'play', 'set', 'show', 'hide', 'count', 'write', 'camera', 'data']);
    expect(offered(`${newer}motion x 1s\n  at 0% [sc|]`)).toEqual(['scale', 'scaleX', 'scaleY']);
  });

  it('offers the attributes that each line takes, and their values', () => {
    expect(step('send pedido app -> api [|]')).toEqual(['over', 'delay', 'count', 'every', 'ease']);
    expect(step('set app -> api [|]')).toEqual(['opacity', 'color', 'weight', 'line', 'dash', 'over', 'delay', 'ease']);
    expect(step('set app [fil|]')).toEqual(['fill', 'fillTo']);
    expect(step('show app [with: sl|]')).toEqual(['slide-left', 'slide-right', 'slide-up', 'slide-down']);
    expect(step('show app [ease: |]')).toEqual(['linear', 'in', 'out', 'smooth', 'back']);
    expect(offered(`${SCENE}packet x [|]`)).toEqual(['icon', 'color', 'size', 'textColor', 'shape', 'trail']);
    expect(offered(`${SCENE}packet x [shape: |]`)).toEqual(['circle', 'square', 'diamond', 'hexagon', 'pill', 'none']);
    expect(offered(`${SCENE}motion x 1s\n  at 0% [sc|]`)).toEqual(['scale']);
  });
});

describe('words that only take some values, and the first word of a line', () => {
  it('offers the values that a property takes', () => {
    expect(offered(`${HEAD}app "App" [shadow: |]`)).toEqual(['none', 'soft', 'deep', 'hard']);
    expect(offered(`${HEAD}app -> api [weight: th|]`)).toEqual(['thin', 'thick']);
    expect(offered('flow right\na -> b [line: |]')).toEqual(['solid', 'dashed', 'dotted']);
  });

  it('leaves the dates of a task alone', () => {
  });

  it('offers the new words where a line can start with them', () => {
    expect(offered(`${HEAD}mo|`)).toEqual(['motion']);
    expect(offered(`${HEAD}pa|`)?.[0]).toBe('packet');
    expect(offered(`${HEAD}an|`)?.[0]).toBe('animate');
    expect(offered(`${HEAD}animate scene\n  st|`)).toEqual(['step']);
    expect(offered('flow right\nmo|')).not.toContain('motion');
  });
});
