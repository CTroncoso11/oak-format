import type { visualLintEs } from '../es/visual-lint.js';
import { visualLintColorEn } from './visual-lint-color.js';
import { visualLintLayoutEn } from './visual-lint-layout.js';
import { visualLintMotionEn } from './visual-lint-motion.js';

/** A short number, as a person reads it. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const quoted = (names: readonly string[]): string => names.map((name) => `“${name}”`).join(' and ');

export const visualLintEn: typeof visualLintEs = {
  legend: 'the legend',
  brokenNumber: (name, attribute, value) => `“${name}” has a value that is not a number in ${attribute}: ${value}.`,
  brokenNegative: (name, attribute, value) => `“${name}” has a negative size in ${attribute}: ${value}.`,
  brokenRoot: (count) => `The drawing has ${count} SVG roots and must have one.`,
  brokenView: (value) => `The viewBox of the drawing is not valid: “${value}”.`,
  brokenTangent: (name) => `The arrow “${name}” has no length, so its head does not know where to point.`,
  nodeOverlap: (a, b, area, share) => `${quoted([a, b])} overlap: ${n(area)} px², ${n(share * 100)} % of the smaller one.`,
  throughNode: (route, node, length) => `The arrow “${route}” goes through “${node}” for ${n(length)} px.`,
  nearNode: (route, node, gap, least) => `The arrow “${route}” passes ${n(gap)} px from “${node}” and needs ${n(least)}.`,
  textOverlap: (a, b, area) => `The texts ${quoted([a, b])} overlap: ${n(area)} px².`,
  textOnNode: (text, node, area) => `The text “${text}” falls on “${node}”: ${n(area)} px².`,
  textOnIcon: (text, area) => `The text “${text}” falls on an icon: ${n(area)} px².`,
  overflow: (child, frame, by) => `“${child}” goes ${n(by)} px out of “${frame}”.`,
  onHeader: (child, frame, area) => `“${child}” covers the title of “${frame}”: ${n(area)} px².`,
  canvasCut: (side, by) => `The drawing is cut by ${n(by)} px ${side}.`,
  canvasTight: (side, gap, least) => `There are ${n(gap)} px free ${side} and it needs ${n(least)}.`,
  sides: { left: 'on the left', top: 'at the top', right: 'on the right', bottom: 'at the bottom' },
  slanted: (route, off, angle) => `The arrow “${route}” has a slanted run: it is off by ${n(off)} (${n(angle)}°).`,
  crossing: (a, b, angle) => `The arrows ${quoted([a, b])} cross at an angle of ${n(angle)}°.`,
  corridor: (a, b, length, isAgainst) => `The arrows ${quoted([a, b])} share the same line for ${n(length)}${isAgainst ? ', in opposite ways' : ''}: nobody can tell them apart.`,
  tooClose: (a, b, gap, length) => `The arrows ${quoted([a, b])} run almost together, ${n(gap)} px apart, for ${n(length)} px.`,
  headsMeet: (a, b, area) => `The heads of ${quoted([a, b])} overlap: ${n(area)} px².`,
  headsNear: (a, b, gap) => `The heads of ${quoted([a, b])} are ${n(gap)} px apart.`,
  headOnText: (route, text, area) => `The head of “${route}” and the text “${text}” overlap: ${n(area)} px².`,
  headOnNode: (route, node, area) => `The head of “${route}” falls on “${node}”: ${n(area)} px².`,
  micro: (route, length, least) => `The arrow “${route}” has a very short run: ${n(length)}, and the least is ${n(least)}.`,
  bends: (route, bends, better, length, shorter) => `The arrow “${route}” turns ${bends} times and is ${n(length)} long. There is a way with ${better} and ${n(shorter)}.`,
  borderRun: (route, frame, length) => `The arrow “${route}” runs on the border of “${frame}” for ${n(length)}.`,
  borderNear: (route, frame, gap, length) => `The arrow “${route}” runs ${n(gap)} px from the border of “${frame}” for ${n(length)} px.`,
  labelOnRoute: (text, route, free, least) => `The text “${text}” is ${n(free)} px from the arrow “${route}”, which is not its own, and needs ${n(least)}.`,
  labelOwner: (text, own, other) => `The text “${text}” belongs to “${own}”, but it seems to be of “${other}”, which is nearer.`,
  labelUnclear: (text, own, other) => `The text “${text}” is as near to “${own}” as to “${other}”: nobody can tell whose it is.`,
  labelFar: (text, route, gap, most) => `The text “${text}” is ${n(gap)} from its arrow “${route}” and the most is ${n(most)}.`,
  crowded: (node, count, missing) => `One side of “${node}” takes ${count} arrows and they do not fit apart: ${n(missing)} px are missing.`,
  samePort: (node, a, b) => `The arrows ${quoted([a, b])} touch “${node}” at the same point.`,
  legendMissing: 'The file asks for a legend and the drawing does not have it.',
  legendNear: (name, gap, least) => `“${name}” is ${n(gap)} px from the legend and needs ${n(least)}.`,
  legendCovered: (name, area) => `“${name}” covers the legend: ${n(area)} px².`,
  pending: {
    glyphs: 'The letters must be measured in a browser to be sure.',
    owner: 'Nobody can tell which arrow the text belongs to.',
    budget: 'The search for another way got to its limit.',
    geometry: 'There are pieces with broken measures that cannot be compared.',
    drawable: (line: number | undefined, message: string) => `The file has mistakes and not all of it can be drawn. The first one${line === undefined ? '' : `, on line ${line}`}: ${message}`,
  },
  ...visualLintColorEn,
  ...visualLintLayoutEn,
  ...visualLintMotionEn,
};
