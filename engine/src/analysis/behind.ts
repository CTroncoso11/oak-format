import type { Json } from '../model/model.js';
import { inspect } from '../read-diagram.js';
import { without, wrongPart } from './drawable.js';
import { issuesIn, ofSchema, type DataIssue, type DataIssues, type Path } from './issues.js';

/* The schema looks at the fields first, and only when all of them are right at what goes between one element and another. */

/** One wrong part can be behind another, but no more than these. */
const ROUNDS = 5;

/** The parts that were taken away, each one inside of what holds it. */
class Parts {
  private readonly inside = new Map<Path[number], Parts>();
  private isGone = false;

  add(path: Path): void {
    let at: Parts = this;
    for (const key of path) {
      const next = at.inside.get(key) ?? new Parts();
      at.inside.set(key, next);
      at = next;
    }
    at.isGone = true;
    at.inside.clear();
  }

  /** The place in the data as they are of a place in the data without the parts: what goes of a list moves the rest of it. */
  ownPath(path: Path): Path {
    const own: Path[number][] = [];
    let at: Parts | undefined = this;
    for (const key of path) {
      let place = key;
      if (at && typeof key === 'number') for (const index of at.goneIndexes()) if (typeof place === 'number' && index <= place) place++;
      own.push(place);
      at = at?.inside.get(place);
    }
    return own;
  }

  /** Whether a place holds one of the parts, or is one. */
  holds(path: Path): boolean {
    let at: Parts | undefined = this;
    for (const key of path) at = at?.inside.get(key);
    return at !== undefined;
  }

  paths(): Path[] {
    return this.isGone ? [[]] : [...this.inside].flatMap(([key, parts]) => parts.paths().map((path) => [key, ...path]));
  }

  private goneIndexes(): number[] {
    return [...this.inside].flatMap(([key, { isGone }]) => (isGone && typeof key === 'number' ? [key] : [])).sort((a, b) => a - b);
  }
}

const textOf = ({ path, message }: DataIssue): string => JSON.stringify([path, message]);

/** All that is wrong in the data, also what the schema does not get to look at. */
export function allIssuesIn(data: Json): DataIssues {
  const first = issuesIn(data);
  const said = new Map(first.issues.map((issue) => [textOf(issue), issue]));
  const parts = new Parts();
  let left = data;
  let wrong = first.issues.filter(({ isName, isNotice }) => !isName && !isNotice).map(({ path }) => path);
  for (let round = 0; wrong.length > 0 && round < ROUNDS; round++) {
    const more = wrong.map((path) => wrongPart(left, path));
    // An element that does not stand without its wrong field goes whole.
    for (const part of more.map((path) => path && parts.ownPath(path))) {
      if (!part || part.length === 0) return { ...first, issues: [...said.values()] };
      parts.add(part);
    }
    left = without(data, parts.paths());
    const issues = inspect(left, false).issues.map(ofSchema);
    for (const issue of issues) {
      const own = { ...issue, path: parts.ownPath(issue.path) };
      // What lacks one of the parts is wrong only because it is not there.
      if (!parts.holds(own.path) && !said.has(textOf(own))) said.set(textOf(own), own);
    }
    wrong = issues.map(({ path }) => path);
  }
  return { ...first, issues: [...said.values()] };
}
