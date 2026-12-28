import { optimize } from 'svgo';

/** Makes the inside of a `<symbol>` from an official .svg: same drawing, with ids that do not meet those of other icons. */

const FORBIDDEN = /<(?:script|foreignObject|image|text|iframe|a)\b|\son\w+=|(?:href|src)="(?!#)/i;
const RULE = /([^{}]+)\{([^{}]*)\}/g;

function classRules(svg: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  for (const [, css = ''] of svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    for (const [, selectors = '', block = ''] of css.replace(/<!\[CDATA\[|\]\]>/g, '').matchAll(RULE)) {
      for (const selector of selectors.split(',').map((text) => text.trim())) {
        const name = /^\.([\w-]+)$/.exec(selector)?.[1];
        if (name === undefined) throw new Error(`A selector that is not a class: ${selector}`);
        const found = rules.get(name) ?? new Map<string, string>();
        for (const part of block.split(';').filter((text) => text.trim() !== '')) {
          const [key = '', value = ''] = part.split(/:(.*)/s);
          found.set(key.trim(), value.trim());
        }
        rules.set(name, found);
      }
    }
  }
  return rules;
}

/** The colours of the classes go in each element: a drawing has many icons, and their classes would mix. */
function withoutClasses(svg: string): string {
  const rules = classRules(svg);
  return svg.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/<([\w:]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g, (tag, name: string, attrs: string, end: string) => {
    const classes = /\sclass="([^"]*)"/.exec(attrs)?.[1];
    if (classes === undefined) return tag;
    const wanted = new Set(classes.split(/\s+/));
    const merged = new Map([...rules].filter(([key]) => wanted.has(key)).flatMap(([, block]) => [...block]));
    const kept = attrs.replace(/\s([\w:-]+)="[^"]*"/g, (attr, key: string) => (key === 'class' || merged.has(key) ? '' : attr));
    return `<${name}${kept}${[...merged].map(([key, value]) => ` ${key}="${value.replaceAll('"', "'")}"`).join('')}${end}>`;
  });
}

/** An icon of the owner can name a clip that its file does not have: some programs then draw nothing. */
function withoutLostRefs(svg: string): string {
  const ids = new Set([...svg.matchAll(/\sid="([^"]*)"/g)].map(([, id]) => id));
  return svg.replace(/\s(?:clip-path|mask|filter)="url\(\s*['"]?#([^)'"]+)['"]?\s*\)"/g, (attr, id: string) => (ids.has(id) ? attr : ''));
}

function withOwnIds(svg: string, prefix: string): string {
  const used = new Set([...svg.matchAll(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)|href="#([^"]+)"/g)].map(([, url, href]) => url ?? href ?? ''));
  const names = new Map([...used].map((id, i) => [id, `${prefix}-${i}`]));
  return svg
    .replace(/\sid="([^"]*)"/g, (_, id: string) => (names.has(id) ? ` id="${names.get(id)}"` : ''))
    .replace(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)/g, (_, id: string) => `url(#${names.get(id)})`)
    .replace(/(?:xlink:)?href="#([^"]+)"/g, (_, id: string) => `href="#${names.get(id)}"`);
}

/** Three decimals always, also zeros: in a path the next number can begin with the point. */
const shorter = (svg: string): string =>
  svg.replace(/\s(d|points)="([^"]*)"/g, (_, key: string, value: string) => ` ${key}="${value.replace(/\s+/g, ' ').replace(/\d*\.\d{4,}(?![\de])/g, (n) => Number(n).toFixed(3))}"`);

/** Same drawing with less text. `keep` has the steps of SVGO that must not run. */
export const lighterSvg = (svg: string, decimals: number, keep: { cleanupIds?: false; convertTransform?: false } = {}): string =>
  optimize(svg, { multipass: true, floatPrecision: decimals, plugins: [{ name: 'preset-default', params: { overrides: keep } }] }).data;

const PASSED_DOWN = /^(?:fill|stroke|stroke-.+|fill-rule|clip-rule|opacity)$/;

/** What the frame says for all the drawing goes in a group: a `<symbol>` has its own frame. */
function insideOf(frame: string, drawing: string): string {
  const all = [...frame.matchAll(/\s([\w-]+)="([^"]*)"/g)].filter(([, key = '']) => PASSED_DOWN.test(key)).map(([pair]) => pair).join('');
  return all === '' ? drawing : `<g${all}>${drawing}</g>`;
}

/** The ids are already those of the icon, and with other transforms the gradients of Azure change. */
export function lighterBody({ vb, body }: { vb: string; body: string }): { vb: string; body: string } {
  const [, frame = '', inside = ''] = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(lighterSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`, 4, { cleanupIds: false, convertTransform: false })) ?? [];
  const strange = [...frame.matchAll(/\s([\w-]+)="/g)].map(([, key = '']) => key).filter((key) => !['xmlns', 'viewBox'].includes(key) && !PASSED_DOWN.test(key));
  const box = (/ viewBox="([^"]*)"/.exec(frame)?.[1] ?? '').split(' ').map(Number);
  const sameBox = vb.split(' ').every((n, i) => Math.abs(Number(n) - (box[i] ?? NaN)) < 0.001);
  if (inside === '' || !sameBox || strange.length > 0) throw new Error(`SVGO changed the frame (${frame}) of ${body.slice(0, 200)}`);
  return { vb, body: insideOf(frame, inside) };
}

export function symbolOf(file: string, prefix: string): { vb: string; body: string } {
  const text = file.replace(/^\uFEFF|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '');
  const [, attrs = '', inside = ''] = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(text) ?? [];
  const at = (key: string): string | undefined => new RegExp(`\\s${key}="([^"]*)"`).exec(attrs)?.[1];
  const vb = at('viewBox') ?? `0 0 ${parseFloat(at('width') ?? '')} ${parseFloat(at('height') ?? '')}`;
  if (inside.trim() === '' || !/^[-\d.]+(?:[ ,]+[-\d.]+){3}$/.test(vb.trim())) throw new Error('No drawing or no size');
  /** What Illustrator keeps for itself is not part of the drawing. */
  const drawing = inside.replace(/<foreignObject\b[^>]*requiredExtensions="&ns_ai;"[\s\S]*?<\/foreignObject>|<i:[\s\S]*?<\/i:\w+>|<\/?switch\b[^>]*>|\si:\w+="[^"]*"/g, '');
  const clean = shorter(withOwnIds(withoutLostRefs(withoutClasses(drawing.replace(/<(title|desc|metadata)\b[^>]*>[\s\S]*?<\/\1>|<(?:title|desc)\s*\/>/g, ''))), prefix))
    .replace(/\s(?:data-[\w-]+|xmlns(?::\w+)?|xml:space|version|jetway\w+)="[^"]*"/g, '')
    .replace(/<([\w]+)([^<>]*[^/<>])?><\/\1>/g, '<$1$2/>')
    .replace(/>\s+</g, '><')
    .trim();
  if (FORBIDDEN.test(clean)) throw new Error(`${prefix} has something that an icon may not have: ${FORBIDDEN.exec(clean)?.[0]} in ${clean.slice(0, 300)}`);
  return { vb: vb.trim().split(/[ ,]+/).join(' '), body: insideOf(attrs, clean) };
}
