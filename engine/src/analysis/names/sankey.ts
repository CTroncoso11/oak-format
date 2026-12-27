import { sankeyTexts } from '../../i18n/sankey.js';
import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { SANKEY_LIMITS, findLoop } from '../../model/parts/sankey.js';
import { nameIn, piecesIn } from './pieces.js';

/** Every link that closes a loop, on the link: without it the next loop is looked for. */
export function sankeyIssues(diagram: JsonObject): LookIssue[] {
  let links = piecesIn(diagram, 'links').flatMap(({ element, path }) => {
    const [from, to] = [nameIn(element.from), nameIn(element.to)];
    return from === undefined || to === undefined ? [] : [{ from, to, path }];
  });
  if (links.length > SANKEY_LIMITS.links) return [];
  const issues: LookIssue[] = [];
  for (let found = findLoop(links); found; found = findLoop(links)) {
    const closing = links[found.link];
    if (!closing) break;
    issues.push({ path: closing.path, message: sankeyTexts().loop(found.loop.join(' -> ')) });
    links = links.filter((link) => link !== closing);
  }
  return issues;
}
