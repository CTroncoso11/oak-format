import type { IconBody } from './types.js';

export const symbolMarkup = (id: string, { vb, body }: IconBody): string => `<symbol id="${id}" viewBox="${vb}">${body}</symbol>`;

const SYMBOL = /<symbol\s+id="([^"]+)"[\s\S]*?<\/symbol>/g;

/** The drawing with the symbols it does not have yet; the same text when there is none. */
export function withSymbols(svg: string, symbols: string): string {
  if (!symbols) return svg;
  const existing = new Set([...svg.matchAll(/<symbol\s+id="([^"]+)"/g)].map((m) => m[1] ?? ''));
  const fresh = [...symbols.matchAll(SYMBOL)].flatMap(([symbol, id = '']) => (existing.has(id) ? [] : [symbol])).join('');
  const end = svg.lastIndexOf('</svg>');
  return !fresh || end < 0 ? svg : `${svg.slice(0, end)}<defs>${fresh}</defs>${svg.slice(end)}`;
}
