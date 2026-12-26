import { sceneTexts } from '../../i18n/scene.js';
import { ACTIONS_MAX } from '../limits.js';
import { issueAt, type LookIssue } from '../look/issues.js';
import type { RowAction } from '../scene/data.js';
import { fitsColumn } from './cells.js';
import { fitRowAction } from './fit.js';
import { columnIssues, tableIssues } from './names.js';
import { applyChange, matches } from './rows.js';
import { DATA_LIMITS, type Cell, type Cells, type Column, type Dataset } from './types.js';

/* What the steps do to the rows of the datasets, one after another. */

type Path = LookIssue['path'];

/** The rows as they are in a moment of the steps. */
export class LiveRows {
  private readonly sets: Record<string, Dataset>;
  private changes = 0;

  /** `isLoose` when nobody knows what happened before: a row that is there twice is not wrong. */
  constructor(
    datasets: Readonly<Record<string, Dataset>> | undefined,
    private readonly isLoose = false,
  ) {
    this.sets = Object.assign(Object.create(null), datasets);
  }

  private apply(action: RowAction): void {
    const set = this.sets[action.data];
    if (set) this.sets[action.data] = applyChange(set, action);
  }

  /** For what plays in any moment: these rows with all that these actions add. */
  withAll(actions: readonly RowAction[]): LiveRows {
    const rows = new LiveRows(this.sets, true);
    for (const action of actions.slice(0, ACTIONS_MAX)) if (action.do === 'insert') rows.apply(fitRowAction(action, rows.sets));
    return rows;
  }

  copy(): LiveRows {
    return new LiveRows(this.sets, this.isLoose);
  }

  /** What is wrong with a change; a right one stays for the next ones. */
  change(action: RowAction, at: Path): LookIssue[] {
    // A file with more is refused for it.
    if (++this.changes > ACTIONS_MAX) return [];
    const lost = tableIssues([...at, 'data'], action.data, { datasets: this.sets });
    const set = this.sets[action.data];
    if (lost.length > 0 || !set) return lost;
    const change = fitRowAction(action, this.sets);
    const issues = this.problems(change, at, set);
    if (issues.length === 0) this.apply(change);
    return issues;
  }

  private problems(action: RowAction, at: Path, set: Dataset): LookIssue[] {
    const { data } = action;
    switch (action.do) {
      case 'insert': {
        const { row } = action;
        if (row.length !== set.columns.length) return issueAt([...at, 'row'], sceneTexts().data.cells(set.columns.length, row.length));
        const wrong = row.flatMap((cell, i) => cellIssues([...at, 'row', i], cell, set.columns[i], i === 0));
        if (wrong.length > 0 || this.isLoose) return wrong;
        if (hasRow(set, row[0] ?? null)) return issueAt([...at, 'row', 0], sceneTexts().data.repeatedKey(String(row[0])));
        return set.rows.length >= DATA_LIMITS.rows ? issueAt([...at, 'row'], sceneTexts().data.tooManyRows(DATA_LIMITS.rows)) : [];
      }
      case 'update': {
        const [first] = set.columns;
        const key = first && Object.hasOwn(action.cells, first.name) ? (action.cells[first.name] ?? null) : action.key;
        const isTaken = !this.isLoose && String(key) !== String(action.key) && hasRow(set, key);
        return [
          ...keyIssues([...at, 'key'], action.key, set, data),
          ...cellsIssues([...at, 'cells'], action.cells, set, data),
          ...(isTaken && first ? issueAt([...at, 'cells', first.name], sceneTexts().data.repeatedKey(String(key))) : []),
        ];
      }
      case 'delete':
        return keyIssues([...at, 'key'], action.key, set, data);
      case 'select':
        return Object.keys(action.where).flatMap((name) => columnIssues([...at, 'where', name], name, set, data));
    }
  }
}

function hasRow(set: Dataset, key: Cell): boolean {
  const [first] = set.columns;
  return first !== undefined && set.rows.some((row) => matches(set, row, { [first.name]: key }));
}

const keyIssues = (at: Path, key: Cell, set: Dataset, data: string): LookIssue[] => (hasRow(set, key) ? [] : issueAt(at, sceneTexts().data.missingRow(String(key), data)));

function cellIssues(at: Path, cell: Cell, column: Column | undefined, isKey: boolean): LookIssue[] {
  if (!column) return [];
  if (isKey && cell === null) return issueAt(at, sceneTexts().data.emptyKey(column.name));
  return fitsColumn(cell, column.type) ? [] : issueAt(at, sceneTexts().data.cellType(column.name, column.type));
}

const cellsIssues = (at: Path, cells: Cells, set: Dataset, data: string): LookIssue[] =>
  Object.entries(cells).flatMap(([name, cell]) => {
    const lost = columnIssues([...at, name], name, set, data);
    const index = set.columns.findIndex((column) => column.name === name);
    return lost.length > 0 ? lost : cellIssues([...at, name], cell, set.columns[index], index === 0);
  });
