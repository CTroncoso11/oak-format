import type { Definitions } from '../../specs/look.js';
import { NO_DEFINITIONS, definitionsIn, joinDefinitions } from '../look/definitions.js';
import { lookElements } from '../look/elements.js';
import type { Json, JsonObject } from '../model.js';
import { overParts, portEnd, portsOf } from './parts.js';
import { shelvesOf } from './shelves.js';

export interface BoxParts {
  /** What its template gives. */
  given: JsonObject | undefined;
  /** That, with what the box writes. */
  parts: JsonObject | undefined;
  hasRows: boolean;
}

/** The parts of a template, over those of the ones that it is based on. */
export function templateParts(definitions: Definitions): (name: Json | undefined) => JsonObject | undefined {
  const { templates } = shelvesOf(definitions);
  const partsOf = (name: Json | undefined, seen: readonly string[]): JsonObject | undefined => {
    if (typeof name !== 'string' || seen.includes(name)) return undefined;
    const template = templates.find(name)?.value;
    return template && overParts(partsOf(template.as, [...seen, name]), template.parts);
  };
  return (name) => partsOf(name, []);
}

/** What is inside each box of a diagram as it is written, by its id. */
export function boxParts(diagram: JsonObject, shared: Definitions = NO_DEFINITIONS): Map<string, BoxParts> {
  const partsOf = templateParts(joinDefinitions(shared, definitionsIn(diagram)));
  return new Map(
    lookElements(diagram).flatMap(({ role, element }): [string, BoxParts][] => {
      if (role !== 'node' || typeof element.id !== 'string') return [];
      const given = partsOf(element.as);
      return [[element.id, { given, parts: overParts(given, element.parts), hasRows: element.endpoints !== undefined }]];
    }),
  );
}

/** The box and the port of the end of a connection, among the boxes of `boxParts`. */
export const portEndIn = (boxes: ReadonlyMap<string, BoxParts>, end: Json | undefined): ReturnType<typeof portEnd> => portEnd(end, (box) => boxes.get(box)?.parts, (id) => boxes.has(id));

/** Every port that a connection can name, as `box.port`. */
export const portNames = (boxes: ReadonlyMap<string, BoxParts>): string[] => [...boxes].flatMap(([id, { parts }]) => [...portsOf(parts).keys()].map((port) => `${id}.${port}`));
