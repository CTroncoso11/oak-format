import type { Effects } from '../specs/style.js';
import { shadowPaint } from '../render/shadow.js';
import type { SceneValues } from './types.js';

/* A shadow as the five numbers that move. */

export type ShadowValues = Required<Pick<SceneValues, 'shadowColor' | 'shadowX' | 'shadowY' | 'shadowBlur' | 'shadowOpacity'>>;

/** The values of a shadow; the one of a box without any is the soft one that nobody sees, which is where a detail of a shadow starts from. */
export function shadowValues(effects: Effects): ShadowValues {
  const seen = shadowPaint(effects);
  const { color, x, y, blur, opacity } = seen ?? softShadow();
  return { shadowColor: color, shadowX: x, shadowY: y, shadowBlur: blur, shadowOpacity: seen ? opacity : 0 };
}

function softShadow(): NonNullable<ReturnType<typeof shadowPaint>> {
  const soft = shadowPaint({ shadow: 'soft' });
  if (!soft) throw new Error('the soft shadow has no paint');
  return soft;
}

/** How dark the shadow is when a detail of it is what brings it. */
export const softOpacity = (): number => softShadow().opacity;
