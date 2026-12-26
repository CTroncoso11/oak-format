import { isElement, readMarkup } from '../../motion/markup.js';
import { Parts } from '../parts.js';
import type { ScenePiece } from '../types.js';
import { textSlot, writtenIn } from './slots.js';

/** The pieces with the texts that their drawing has. */
export function withTexts(svg: string, pieces: readonly ScenePiece[]): ScenePiece[] {
  const drawing = readMarkup(svg).children.filter(isElement).find(({ name }) => name === 'svg');
  if (!drawing) return [...pieces];
  const parts = new Parts(drawing);
  return pieces.map((piece) => {
    const { ref, role } = piece;
    const group = ref.in === 'edge' || role === 'arrow' || role === 'zone' ? undefined : parts.box(ref.in, ref.id);
    if (!group) return piece;
    const texts = ['title', 'subtitle'].flatMap((name) => {
      const slot = textSlot(group, name, piece);
      return slot ? [[name, writtenIn(slot)] as const] : [];
    });
    return texts.length > 0 ? { ...piece, texts: Object.fromEntries(texts) } : piece;
  });
}
