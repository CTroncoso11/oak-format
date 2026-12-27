import { serverTexts } from '../../i18n/server.js';
import { anchorIds } from '../../model/comments.js';
import { NOT_PIECES, allDocIds } from '../../model/doc-ids.js';
import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { idsOf, nameIn, piecesIn } from './pieces.js';

/** What the schema cannot check alone: the ids of the shapes apart from those of the diagram, and the `on` of each comment. An arrow tied to nothing is drawn by its own points. */
export function overlayIssues(diagram: JsonObject): LookIssue[] {
  const shapes = piecesIn(diagram, 'shapes');
  const comments = piecesIn(diagram, 'comments').flatMap(({ element, path }) => {
    const [id, on] = [nameIn(element.id), nameIn(element.on)];
    return id === undefined || on === undefined ? [] : [{ id, on, path: [...path, 'on'] }];
  });
  const taken = shapes.length > 0 ? allDocIds(diagram, NOT_PIECES) : new Set<string>();
  const anchors = comments.length > 0 ? anchorIds(diagram) : new Set<string>();
  return [
    ...idsOf(shapes).flatMap(({ name, path }) => (taken.has(name) ? [{ path, message: serverTexts().render.shapeIdTaken(name) }] : [])),
    ...comments.flatMap(({ id, on, path }) => (anchors.has(on) ? [] : [{ path, message: serverTexts().render.commentWithoutElement(id, on) }])),
  ];
}

/** What a free arrow can be tied to: the pieces of the drawing and the other shapes. */
export const tieNames = (diagram: JsonObject): string[] => [
  ...allDocIds(diagram, NOT_PIECES),
  ...idsOf(piecesIn(diagram, 'shapes').filter(({ element }) => element.kind !== 'arrow')).map(({ name }) => name),
];
