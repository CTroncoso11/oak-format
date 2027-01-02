import { describe, expect, it } from 'vitest';
import type { MotionBox } from '../motion/types.js';
import { cardOf } from './cards.js';
import { packetStates } from './packet-states.js';

const FRAME: MotionBox = { x: -500, y: -500, width: 1000, height: 1000 };
const fields = ['id', 'product', 'total'].map((name) => ({ name, value: 'some words' }));

/** The card of a packet that ends its trip in 0,0, as it is in the drawing. */
function cardBeside(boxes: readonly MotionBox[], frame = FRAME): MotionBox {
  const states = packetStates([], { order: { label: 'Order', open: 'arrive', fields } }, undefined, () => undefined);
  const card = cardOf({ name: 'order', startMs: 0, arriveMs: 1000, nextMs: undefined, way: [{ x: -100, y: 0 }, { x: 0, y: 0 }] }, states, { seenAt: () => frame, boxes, totalMs: 5000 });
  if (!card) throw new Error('no card');
  const { x, y, width, height } = card;
  return { x, y, width, height };
}
const touches = (a: MotionBox, b: MotionBox): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Two boxes with less room between them than the card needs, each one over and under the line. */
const near = (reach: number): MotionBox[] => [{ x: -220, y: -reach, width: 120, height: reach * 2 }, { x: 8, y: -reach, width: 150, height: reach * 2 }];

describe('the side of a card', () => {
  it('is the one beside its packet when nothing is there', () => {
    expect(cardBeside([]).x).toBeGreaterThan(0);
  });

  it('goes a little farther when every side near the packet covers a box', () => {
    const boxes = near(50);
    const card = cardBeside(boxes);
    expect(boxes.filter((box) => touches(card, box))).toEqual([]);
    expect(Math.min(Math.abs(card.y + card.height), Math.abs(card.y))).toBeLessThanOrEqual(58);
  });

  it('stays near when the free place is too far or out of what is seen', () => {
    const beside = (card: MotionBox): number => Math.max(0, card.y, -(card.y + card.height));
    expect(beside(cardBeside(near(300)))).toBeLessThan(40);
    expect(beside(cardBeside(near(50), { x: -500, y: -50, width: 1000, height: 100 }))).toBeLessThan(40);
  });
});
