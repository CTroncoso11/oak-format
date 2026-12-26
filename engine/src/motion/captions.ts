import { esc, r, reframe, viewBoxOf } from '../svg.js';
import { wrap, type TextStyle } from '../text.js';
import type { Timeline, TimelineStep } from './types.js';

const CAPTION: TextStyle = { size: 14, weight: 600 };
const LINE_H = 18;
const PAD = 12;
const STAGE = 'oak-stage';

/** The steps with a text, each with its place in the timeline. */
export const captioned = (t: Timeline): { index: number; step: TimelineStep; label: string }[] =>
  t.steps.flatMap((step, index) => (step.label?.trim() ? [{ index, step, label: step.label.trim() }] : []));

export const captionSelector = (index: number): string => `g.oak-caption[data-step="${index}"]`;

/** Keeps a drawing that the camera enlarges off the band of the texts. */
function clipCamera(svg: string, frame: { x: number; y: number; width: number; height: number }): string {
  const at = svg.indexOf('<g class="oak-cam">');
  if (at < 0) return svg;
  const area = `<rect x="${r(frame.x)}" y="${r(frame.y)}" width="${r(frame.width)}" height="${r(frame.height)}"/>`;
  const close = svg.lastIndexOf('</svg>');
  return `${svg.slice(0, at)}<clipPath id="${STAGE}">${area}</clipPath><g clip-path="url(#${STAGE})">${svg.slice(at, close)}</g>${svg.slice(close)}`;
}

/** The text of every step in a band under the drawing, hidden until its rules of `timelineCss` show it. Unchanged without texts. */
export function withCaptions(svg: string, timeline: Timeline): string {
  const frame = viewBoxOf(svg);
  const texts = captioned(timeline);
  if (!frame || texts.length === 0 || svg.includes('class="oak-captions"')) return svg;
  const drawn = texts.map(({ index, label }) => ({ index, lines: wrap(label, Math.max(CAPTION.size, frame.width - PAD * 2), CAPTION) }));
  const room = PAD * 2 + LINE_H * Math.max(...drawn.map((c) => c.lines.length));
  const x = r(frame.x + frame.width / 2);
  const line = (content: string, i: number): string => `<text x="${x}" y="${r(frame.y + frame.height + PAD + LINE_H * i + CAPTION.size)}">${esc(content)}</text>`;
  const layer = drawn.map((c) => `<g class="oak-caption" data-step="${c.index}" opacity="0">${c.lines.map(line).join('')}</g>`).join('');
  const grown = reframe(clipCamera(svg, frame), { ...frame, height: frame.height + room });
  const close = grown.lastIndexOf('</svg>');
  return `${grown.slice(0, close)}<g class="oak-captions" font-size="${CAPTION.size}" font-weight="${CAPTION.weight}" text-anchor="middle">${layer}</g>${grown.slice(close)}`;
}
