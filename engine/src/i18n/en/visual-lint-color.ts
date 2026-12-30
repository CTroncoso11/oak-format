import type { visualLintColorEs } from '../es/visual-lint-color.js';

/** A short number, as a person reads it. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
/** A contrast is never rounded up: 4.499 does not reach 4.5. */
const ratio = (v: number): string => String(Math.floor(v * 100 + 1e-6) / 100);
const more = (others: number): string => (others === 0 ? '' : ` (and ${others} more)`);

export const visualLintColorEn: typeof visualLintColorEs = {
  smallText: (text, others, size, least) => `The text “${text}”${more(others)} shows at ${n(size)} px and needs ${n(least)}.`,
  drawingSmall: (count, size, least, zoom) => `The drawing shows so small that ${count === 1 ? 'one text does' : `${count} texts do`} not read well: the smallest is ${n(size)} px and needs ${n(least)}. It would have to show ${n(zoom)} times bigger.`,
  textOut: (text, node, by, area) => `The text “${text}” goes ${n(by)} px out of ${node === '' ? 'its place' : `“${node}”`}: ${n(area)} px².`,
  textCut: (text, by, area) => `The text “${text}” is cut: ${n(by)} px of one side are not seen, ${n(area)} px².`,
  textLost: (whole, lost, kept) => `The text “${whole}” does not show “${lost}”: ${n(kept * 100)} % is left.`,
  oddSize: (text, size, usual) => `The text “${text}” is ${n(size)} px and the ones like it are ${n(usual)}.`,
  lowContrast: (text, others, value, least, color, ground) => `The text “${text}”${more(others)} has a contrast of ${ratio(value)} and needs ${n(least)}: ${color} on ${ground}.`,
  fadedText: (text, others, value, least, color, ground) => `The text “${text}”${more(others)} is faded and hard to read: its contrast is ${ratio(value)} and the usual is ${n(least)} (${color} on ${ground}).`,
  lowGraphic: (name, others, value, least, color, ground) => `“${name}”${more(others)} hardly stands out from what is behind: its contrast is ${ratio(value)} and it needs ${n(least)} (${color} on ${ground}).`,
  thinLine: (route, others, width, least) => `The arrow “${route}”${more(others)} is very thin: ${n(width)} px, and the least is ${n(least)}.`,
  onlyColor: (a, colorA, b, colorB) => `The arrows like “${a}” (${colorA}) and like “${b}” (${colorB}) are only told apart by their colour: they need a text or another kind of line.`,
  oneTheme: (name, others, bad, value, good, other, least) => `“${name}”${more(others)} reads in the ${good} theme (${ratio(other)}) and not in the ${bad} one (${ratio(value)}): it needs ${n(least)}.`,
  themeGone: (name, gone) => `“${name}” is not there in the ${gone} theme.`,
  nearColor: (name, color, usual, uses) => `“${name}” uses ${color}, almost the same as ${usual}, which is used ${uses} times: it could be the same colour.`,
  unreadGround: 'There is something under the text or the line whose colour could not be read.',
  gradientGround: 'There is a gradient under the text, and it reads on some of its colours and not on others.',
  themeUnread: 'It could not be measured in all the themes.',
  missingFont: 'The font that the drawing asks for is not in the page, and its measures are the ones of another font.',
};
