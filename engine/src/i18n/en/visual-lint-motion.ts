import type { visualLintMotionEs } from '../es/visual-lint-motion.js';

/** A short number, as a person reads it. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const seconds = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${Math.round(ms / 100) / 10} s`);
const percent = (v: number): string => `${Math.round(v * 100)} %`;

export const visualLintMotionEn: typeof visualLintMotionEs = {
  packetOnNode: (packet, node, lasts, share) => `The packet “${packet}” passes behind “${node}”, which is not on its way, for ${seconds(lasts)}: up to ${percent(share)} of it is covered.`,
  packetsMeet: (top, under, lasts, share) => `The packet “${top}” covers “${under}” for ${seconds(lasts)}: up to ${percent(share)}.`,
  tooBrief: (text, shown, needed) => `The text “${text}” is seen for ${seconds(shown)}, and reading it takes about ${seconds(needed)}.`,
  tooFast: (packet, lasts, least) => `The packet “${packet}” makes its way in ${seconds(lasts)}: to follow it, an eye needs at least ${seconds(least)}.`,
  packetHidden: (packet, by, lasts) => `The packet “${packet}” is not seen well for ${seconds(lasts)}: it is covered by ${by.join(', ')}.`,
  boxOf: (name) => `the box “${name}”`,
  labelOf: (name) => `the text “${name}”`,
  cardOf: (name) => `the card “${name}”`,
  packetSmall: (packet, shown, least) => `The packet “${packet}” is ${n(shown)} px and needs ${n(least)}.`,
  packetPale: (packet, ratio, least) => `The packet “${packet}” is almost the colour of what is behind: its contrast is ${n(ratio)} and it needs ${n(least)}.`,
  noAnswer: (expected) => `The case expects the answer “${expected}” and no packet comes back to who asked.`,
  tooEarly: (then, first, by, kind) =>
    kind === 'answer' ? `The answer “${then}” leaves ${seconds(by)} before the request “${first}” arrives.` : kind === 'message' ? `“${then}” leaves ${seconds(by)} before “${first}” arrives, and in the file it comes after.` : `“${then}” starts ${seconds(by)} before “${first}” ends.`,
  noPause: (lasts) => `${lasts === undefined ? 'The movement never ends' : `The movement lasts ${seconds(lasts)}`} and there is no way to stop it.`,
  flashes: (name, count, isRed) => `“${name}” gives ${count} ${isRed ? 'red ' : ''}flashes in one second. Over 3, somebody must check that it is not a risk for people with epilepsy.`,
  motionBudget: 'There are too many packets at the same time to check where all of them cross.',
  motionColour: 'There is a colour that changes very fast and could not be read.',
};
