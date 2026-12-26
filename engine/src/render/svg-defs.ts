const DEFINITION = /<(filter|linearGradient|marker) id="([^"]+)"(?:[^>]*[^/>])?>.*?<\/\1>/gs;

/**
 * The drawing with each definition once. Each element brings its own ones, so that it can be drawn alone; those that several have go
 * before all of them, where none takes them away when it goes, hides or moves. Two with the same id and other content stay.
 */
export function withSharedDefs(svg: string): string {
  const found = new Set<string>();
  const repeated = new Set<string>();
  for (const [def] of svg.matchAll(DEFINITION)) (found.has(def) ? repeated : found).add(def);
  if (repeated.size === 0) return svg;
  const shared = [...found].filter((def) => repeated.has(def)).join('');
  const rest = svg.replace(DEFINITION, (def: string) => (repeated.has(def) ? '' : def));
  return rest.replaceAll('<defs></defs>', '').replace(/^<svg\b[^>]*>/, (open) => `${open}<defs>${shared}</defs>`);
}
