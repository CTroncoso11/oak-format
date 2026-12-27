import { serverTexts } from '../../i18n/server.js';
import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { idsOf, nameIn, namesOf, piecesIn, repeatedIn, wordsIn, type Path, type Piece, type Word } from './pieces.js';

/* The diagrams of boxes and connections: which ids they declare and which ones can be the end of a connection. */

export const repeatedIssues = (ids: readonly Word[]): LookIssue[] => repeatedIn(ids).map(({ name, path }) => ({ path, message: serverTexts().render.duplicateId(name) }));

export type End = 'from' | 'to';
const ENDS: readonly End[] = ['from', 'to'];

/** Every end that names nothing. `turned` says which connections are drawn, and told, from the second end to the first one. */
export const endIssues = (edges: readonly Piece[], known: ReadonlySet<string>, turned: (edge: JsonObject) => boolean = () => false): LookIssue[] =>
  edges.flatMap(({ element, path }) => {
    const [from, to] = [nameIn(element.from), nameIn(element.to)];
    if (from === undefined || to === undefined || (known.has(from) && known.has(to))) return [];
    const isTurned = turned(element);
    const names = { from, to };
    return (isTurned ? [...ENDS].reverse() : ENDS).flatMap((end) =>
      known.has(names[end]) ? [] : [{ path: [...path, end], message: isTurned ? serverTexts().render.edgeWithoutNode(to, from, names[end]) : serverTexts().render.edgeWithoutNode(from, to, names[end]) }],
    );
  });

/* ---------- architecture ---------- */

interface ArchPieces {
  boxes: Piece[];
  /** The boxes and the zones, in the order in which they are drawn. */
  all: Piece[];
}

function archPieces(owner: JsonObject, path: Path = []): ArchPieces {
  const boxes = piecesIn(owner, 'nodes', path);
  const zones = piecesIn(owner, 'zones', path).map((zone) => ({ zone, inside: archPieces(zone.element, zone.path) }));
  return {
    boxes: [...boxes, ...zones.flatMap(({ inside }) => inside.boxes)],
    all: [...boxes, ...zones.flatMap(({ zone, inside }) => [zone, ...inside.all])],
  };
}

/** A connection goes to a box or to one of its rows (`box.row`), never to a zone. */
const archEnds = (boxes: readonly Piece[]): Set<string> =>
  new Set(boxes.flatMap(({ element }) => {
    const id = nameIn(element.id);
    return id === undefined ? [] : [id, ...idsOf(piecesIn(element, 'endpoints')).map(({ name }) => `${id}.${name}`)];
  }));

export function archIssues(diagram: JsonObject): LookIssue[] {
  const { boxes, all } = archPieces(diagram);
  return [...repeatedIssues(idsOf(all)), ...endIssues(piecesIn(diagram, 'edges'), archEnds(boxes))];
}

/* ---------- flow ---------- */

export function flowIssues(diagram: JsonObject): LookIssue[] {
  const ids = idsOf(piecesIn(diagram, 'nodes'));
  const known = namesOf(ids);
  const inLane = new Set<string>();
  const lanes = piecesIn(diagram, 'lanes');
  const wrongInLanes = lanes.flatMap(({ element, path }) =>
    wordsIn(element, 'nodes', path).flatMap(({ name, path: at }) => {
      const lane = nameIn(element.id);
      if (!known.has(name)) return lane === undefined ? [] : [{ path: at, message: serverTexts().render.laneWithoutNode(lane, name) }];
      if (inLane.has(name)) return [{ path: at, message: serverTexts().render.nodeInTwoLanes(name) }];
      inLane.add(name);
      return [];
    }),
  );
  return [...repeatedIssues(ids), ...endIssues(piecesIn(diagram, 'edges'), known), ...repeatedIssues(idsOf(lanes)), ...wrongInLanes];
}

/* ---------- er ---------- */

export function erIssues(diagram: JsonObject): LookIssue[] {
  const ids = idsOf(piecesIn(diagram, 'entities'));
  return [...repeatedIssues(ids), ...endIssues(piecesIn(diagram, 'relations'), namesOf(ids))];
}

/* ---------- state ---------- */

/** A state with others inside is an end like the rest. */
const statesIn = (owner: JsonObject, path: Path = []): Piece[] => piecesIn(owner, 'states', path).flatMap((state) => [state, ...statesIn(state.element, state.path)]);

export function stateIssues(diagram: JsonObject): LookIssue[] {
  const ids = idsOf(statesIn(diagram));
  return [...repeatedIssues(ids), ...endIssues(piecesIn(diagram, 'transitions'), namesOf(ids))];
}

/* ---------- what an end can name ---------- */

export const ENDS_OF = {
  architecture: (diagram: JsonObject) => archEnds(archPieces(diagram).boxes),
  flow: (diagram: JsonObject) => namesOf(idsOf(piecesIn(diagram, 'nodes'))),
  er: (diagram: JsonObject) => namesOf(idsOf(piecesIn(diagram, 'entities'))),
  class: (diagram: JsonObject) => namesOf(idsOf(piecesIn(diagram, 'classes'))),
  state: (diagram: JsonObject) => namesOf(idsOf(statesIn(diagram))),
} as const;
