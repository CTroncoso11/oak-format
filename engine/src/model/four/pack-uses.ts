import { NO_DEFINITIONS, definitionsIn, joinDefinitions } from '../look/definitions.js';
import { inlinePages, lookElements } from '../look/elements.js';
import { BASE_STYLE } from '../look/resolve.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { needsOf, type Need } from './needs.js';
import { diagramRefs, refsIn, type Ref } from './refs.js';
import { shelvesOf, type OpenPackage, type Shelves } from './shelves.js';
import type { FourPath } from './types.js';

interface Found {
  value: Json;
  pack?: OpenPackage;
}

function foundIn(shelves: Shelves, { list, name }: Need): Found | undefined {
  if (list !== 'styles') return shelves[list].find(name);
  const style = shelves.styles.find(name);
  return style && { value: style.rule, ...(style.pack ? { pack: style.pack } : {}) };
}

/** Whether a name comes to something of the package, by itself or by what its definition says. */
function usesOf(shelves: Shelves, name: string): (ref: Ref) => boolean {
  const known = new Map<Json, boolean>();
  const isOf = ({ value, pack }: Found): boolean => {
    if (pack?.key === name) return true;
    if (!isObject(value)) return false;
    const answer = known.get(value);
    if (answer !== undefined) return answer;
    // Two that ask for each other end here.
    known.set(value, false);
    const isUsed = refsIn(value).some(isRefOf);
    known.set(value, isUsed);
    return isUsed;
  };
  const isRefOf = (ref: Ref): boolean =>
    needsOf(ref, shelves).some((need) => {
      const found = foundIn(shelves, need);
      return found !== undefined && isOf(found);
    });
  return isRefOf;
}

const idOf = (path: FourPath): string => JSON.stringify(path);

/** The piece, the action or the object with the text that says a name. */
function ownerOf(path: FourPath, pieces: ReadonlySet<string>): string {
  for (let end = path.length - 1; end > 0; end -= 1) {
    const id = idOf(path.slice(0, end));
    if (pieces.has(id)) return id;
  }
  const owner = path.slice(0, typeof path.at(-1) === 'number' ? -2 : -1);
  return idOf(owner.at(-1) === 'look' ? owner.slice(0, -1) : owner);
}

function usesIn(diagram: JsonObject, shelves: Shelves, name: string): number {
  const elements = lookElements(diagram);
  const pieces = new Set(elements.map(({ path }) => idOf(path)));
  const isOf = usesOf(shelves, name);
  const named = diagramRefs(diagram).filter(isOf).map(({ path }) => ownerOf(path, pieces));
  // A style of `node` dresses all the boxes, and nobody says its name.
  const dressed = new Set(shelves.styles.all.filter(({ pack }) => pack?.key === name).map(({ selector }) => selector));
  const byRole = elements.filter(({ role }) => dressed.has(BASE_STYLE[role])).map(({ path }) => idOf(path));
  return new Set([...named, ...byRole]).size;
}

/** The pieces, the actions and the texts of a file that would look different without the package. */
export function packageUses(file: JsonObject, name: string): number {
  const shared = definitionsIn(file);
  if (shared.packages === undefined || !Object.hasOwn(shared.packages, name)) return 0;
  const ofPages = inlinePages(file).map(({ diagram }) => usesIn(diagram, shelvesOf(joinDefinitions(shared, definitionsIn(diagram))), name));
  return ofPages.reduce((sum, uses) => sum + uses, usesIn(file, shelvesOf(joinDefinitions(NO_DEFINITIONS, shared)), name));
}
