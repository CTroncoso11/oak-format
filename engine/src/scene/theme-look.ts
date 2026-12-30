import { theme } from '../theme.js';

/* What `theme.css` gives by its class to a piece of a type without boxes. Its types have too many classes for a table like the one of `usual-look.ts`, and their rules are all of one shape. */

export interface ThemeLook {
  fill?: string;
  stroke?: string;
  weight?: number;
  color?: string;
}

interface Rule {
  /** A class that something around it has to have. */
  within?: string;
  name: string;
  look: ThemeLook;
}

const RULE = /^svg (?:\.([\w-]+) )?\.([\w-]+) \{([^}]*)\}/gm;
const known: { css?: string; rules: Rule[] } = { rules: [] };

function rulesNow(): readonly Rule[] {
  const { css } = theme();
  if (known.css === css) return known.rules;
  known.css = css;
  known.rules = [...css.matchAll(RULE)].flatMap(([, within, name = '', body = '']): Rule[] => {
    const value = (key: string): string | undefined => new RegExp(`(?:^|[;\\s])${key}:\\s*([^;]+)`).exec(body)?.[1]?.trim();
    const [fill, stroke, weight, color] = ['fill', 'stroke', 'stroke-width', 'color'].map(value);
    if ([fill, stroke, weight, color].every((found) => found === undefined)) return [];
    return [{ name, ...(within === undefined ? {} : { within }), look: { ...(fill && { fill }), ...(stroke && { stroke }), ...(weight && { weight: Number.parseFloat(weight) }), ...(color && { color }) } }];
  });
  return known.rules;
}

/** `around`: the classes of the group that it is in. A later rule wins, as in the CSS, and one that says where it is wins over one that does not. */
export function themeLook(classes: readonly string[], around: readonly string[] = []): ThemeLook {
  const found = rulesNow().filter(({ name, within }) => classes.includes(name) && (within === undefined || around.includes(within)));
  return Object.assign({}, ...[...found.filter(({ within }) => within === undefined), ...found.filter(({ within }) => within !== undefined)].map(({ look }) => look));
}
