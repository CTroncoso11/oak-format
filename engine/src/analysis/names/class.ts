import { serverTexts } from '../../i18n/server.js';
import { CLASS_RELATION_LOOK } from '../../model/catalog.js';
import { CLASS_RELATION_KINDS } from '../../model/kinds.js';
import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { endIssues, repeatedIssues } from './graphs.js';
import { idsOf, nameIn, namesOf, piecesIn, repeatedIn, wordsIn } from './pieces.js';

const isTurned = ({ kind }: JsonObject): boolean => CLASS_RELATION_LOOK[CLASS_RELATION_KINDS.find((own) => own === kind) ?? 'association'].reversed;

function namespaceIssues(diagram: JsonObject, classes: ReadonlySet<string>): LookIssue[] {
  const namespaces = piecesIn(diagram, 'namespaces');
  const again = repeatedIn(idsOf(namespaces));
  const placed = new Set<string>();
  const told = new Set<string>();
  return namespaces.flatMap((namespace) => {
    const id = nameIn(namespace.element.id);
    if (id === undefined) return [];
    // A repeated namespace is told when the first of them comes, on the others.
    const same = classes.has(id) || told.has(id) ? [] : again.filter(({ name }) => name === id);
    told.add(id);
    const clash = classes.has(id) ? idsOf([namespace]) : same;
    const inside = wordsIn(namespace.element, 'classes', namespace.path).flatMap(({ name, path }) => {
      if (!classes.has(name)) return [{ path, message: serverTexts().render.namespaceWithoutClass(id, name) }];
      if (placed.has(name)) return [{ path, message: serverTexts().render.classInTwoNamespaces(name) }];
      placed.add(name);
      return [];
    });
    return [...clash.map(({ name, path }) => ({ path, message: serverTexts().render.duplicateId(name) })), ...inside];
  });
}

export function classIssues(diagram: JsonObject): LookIssue[] {
  const ids = idsOf(piecesIn(diagram, 'classes'));
  const classes = namesOf(ids);
  return [...repeatedIssues(ids), ...namespaceIssues(diagram, classes), ...endIssues(piecesIn(diagram, 'relations'), classes, isTurned)];
}
