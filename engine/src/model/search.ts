export const stripMarks = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

const tokensOf = (query: string): string[] => stripMarks(query.trim().toLowerCase()).split(/\s+/).filter(Boolean);

export function matchesSearch(text: string, query: string): boolean {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return true;
  const haystack = stripMarks(text.toLowerCase());
  return tokens.every((token) => haystack.includes(token));
}
