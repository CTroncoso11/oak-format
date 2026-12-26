/** A box of the diagram in diagram units, as the renderer writes it in `data-x/y/w/h`. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SvgBoxes {
  nodes: Record<string, Box>;
  groups: Record<string, Box>;
}

export type BoxGroupClass = 'oak-node' | 'oak-zone' | 'oak-lane';

/** Of the rows of a box: they are drawn as boxes, and nobody moves or picks them alone. */
export const ROW_CLASS = 'oak-row';

/** CSS selector of the groups of a class that carry a key (the web editor and the DOM parity test read them with it). */
export const groupSelector = (cls: BoxGroupClass): string => `g.${cls}[data-path], g.${cls}[data-id]:not(.${ROW_CLASS})`;

const GROUP_TAG = /<g\s[^>]*>/g;
const ATTRIBUTE = /([\w:-]+)\s*=\s*"([^"]*)"/g;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export const unescapeXml = (value: string): string =>
  value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, name: string) => {
    if (name.startsWith('#')) {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });

const attributesOf = (tag: string): Map<string, string> => {
  const attrs = new Map<string, string>();
  for (const [, name, value] of tag.matchAll(ATTRIBUTE)) if (name !== undefined && value !== undefined && !attrs.has(name)) attrs.set(name, unescapeXml(value));
  return attrs;
};

const num = (attrs: Map<string, string>, key: string): number => Number(attrs.get(`data-${key}`) ?? 0);

/**
 * The boxes a rendered diagram exposes: `g.oak-node` into `nodes`, `g.oak-zone` and `g.oak-lane` into `groups`, keyed by
 * `data-path` (part drawings) or `data-id`, with the `data-x/y/w/h` geometry. Same reading as the web editor's DOM one.
 */
export function boxesFromSvg(svg: string): SvgBoxes {
  const nodes: Record<string, Box> = {};
  const zones: Record<string, Box> = {};
  const lanes: Record<string, Box> = {};
  for (const [tag] of svg.matchAll(GROUP_TAG)) {
    const attrs = attributesOf(tag);
    const key = attrs.get('data-path') ?? attrs.get('data-id');
    if (key === undefined) continue;
    const classes = (attrs.get('class') ?? '').split(/\s+/);
    const box: Box = { x: num(attrs, 'x'), y: num(attrs, 'y'), w: num(attrs, 'w'), h: num(attrs, 'h') };
    if (classes.includes('oak-node') && !classes.includes(ROW_CLASS)) nodes[key] = box;
    if (classes.includes('oak-zone')) zones[key] = box;
    if (classes.includes('oak-lane')) lanes[key] = box;
  }
  return { nodes, groups: { ...zones, ...lanes } };
}
