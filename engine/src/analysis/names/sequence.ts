import { serverTexts } from '../../i18n/server.js';
import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { messagesIn } from '../../model/scene/messages.js';
import { repeatedIssues } from './graphs.js';
import { idsOf, nameIn, namesOf, piecesIn, wordsIn, type Path, type Piece } from './pieces.js';

export const participantIds = (diagram: JsonObject): ReturnType<typeof idsOf> => idsOf(piecesIn(diagram, 'participants'));

/** The notes, also those inside the blocks. */
function notesIn(owner: JsonObject, path: Path = []): Piece[] {
  return piecesIn(owner, 'steps', path).flatMap((step) => {
    if (step.element.from !== undefined) return [];
    if (typeof step.element.note === 'string') return [step];
    return [...notesIn(step.element, step.path), ...piecesIn(step.element, 'else', step.path).flatMap((other) => notesIn(other.element, other.path))];
  });
}

export function sequenceIssues(diagram: JsonObject): LookIssue[] {
  const ids = participantIds(diagram);
  const known = namesOf(ids);
  const texts = serverTexts().render;
  const messages = messagesIn(diagram).flatMap(({ element, path }) => {
    const [from, to] = [nameIn(element.from), nameIn(element.to)];
    if (from === undefined || to === undefined) return [];
    return Object.entries({ from, to }).flatMap(([end, name]) => (known.has(name) ? [] : [{ path: [...path, end], message: texts.messageWithoutParticipant(from, to, name) }]));
  });
  const notes = notesIn(diagram).flatMap(({ element, path }) =>
    wordsIn(element, 'over', path).flatMap(({ name, path: at }) => (known.has(name) || typeof element.note !== 'string' ? [] : [{ path: at, message: texts.noteWithoutParticipant(element.note, name) }])),
  );
  return [...repeatedIssues(ids), ...messages, ...notes];
}
