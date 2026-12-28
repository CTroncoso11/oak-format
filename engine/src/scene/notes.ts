import { animationTexts } from '../i18n/animation.js';
import { sceneTexts } from '../i18n/scene.js';
import { SHOW_WITHS } from '../model/kinds.js';
import { ROUND_POINTS_MAX } from '../model/limits.js';
import type { LookIssue } from '../model/look/names.js';
import type { ActionTarget } from '../model/scene/data.js';
import { actionKeys, type ActionPath } from '../model/scene/walk.js';
import { suggest } from '../suggest.js';
import type { TimedAction } from './schedule.js';
import type { SceneOwnDefinitions, ScenePiece } from './types.js';

type Path = LookIssue['path'];
type Field = readonly (string | number)[];

/** What a scene leaves out, each thing with the path of its field in the diagram. */
export class Notes {
  private readonly found: LookIssue[] = [];
  private readonly ids: readonly string[];
  private pointsLeft = ROUND_POINTS_MAX;
  private isFull = false;

  constructor(
    pieces: readonly ScenePiece[],
    private readonly definitions: SceneOwnDefinitions,
  ) {
    this.ids = pieces.flatMap(({ ref }) => (ref.in === 'edge' ? [] : [ref.id]));
  }

  get all(): readonly LookIssue[] {
    return this.found;
  }

  at(path: Path, message: string | undefined): void {
    if (message !== undefined) this.found.push({ path, message });
  }

  action(step: number, path: ActionPath, field: Field, message: string | undefined): void {
    this.at(['animate', 'steps', step, ...actionKeys(path), ...field], message);
  }

  /** How many times fit in what is left of the points of the round; it says it the first time that some do not. */
  timesFor(where: TimedAction | ScenePiece, times: number, points: number): number {
    const fits = Math.min(times, Math.floor(this.pointsLeft / Math.max(1, points)));
    this.pointsLeft -= fits * points;
    if (fits < times && !this.isFull) this.name(where, !('action' in where) ? 'motion' : where.action.do === 'send' ? 'count' : 'times', sceneTexts().tooManyRepeats);
    this.isFull ||= fits < times;
    return fits;
  }

  add({ step, path }: TimedAction, field: Field, message: string | undefined): void {
    this.action(step, path, field, message);
  }

  lost(timed: TimedAction, field: Field, target: ActionTarget): void {
    const gone = (typeof target === 'string' ? [target] : [target.from, target.to]).find((id) => !this.ids.includes(id));
    if (gone !== undefined) this.add(timed, field, sceneTexts().missingPiece(gone, suggest(gone, this.ids)));
    else if (typeof target !== 'string') this.add(timed, field, sceneTexts().missingEdge(target.from, target.to));
  }

  missingMotion(where: TimedAction | ScenePiece, name: string): void {
    const message = sceneTexts().missingMotion(name, suggest(name, Object.keys(this.definitions.motions ?? {})));
    this.name(where, 'motion', message);
  }

  missingTransition(timed: TimedAction, name: string): void {
    this.add(timed, ['with'], sceneTexts().missingTransition(name, suggest(name, [...SHOW_WITHS, ...Object.keys(this.definitions.transitions ?? {})])));
  }

  missingPacket(where: TimedAction | ScenePiece, name: string): void {
    const message = sceneTexts().missingPacket(name, suggest(name, Object.keys(this.definitions.packets ?? {})));
    this.name(where, 'action' in where ? 'packet' : 'carry', message);
  }

  missingDataset(timed: TimedAction, name: string, known: readonly string[]): void {
    this.add(timed, ['data'], animationTexts().scene.missingDataset(name, suggest(name, known)));
  }

  missingCaseData(timed: TimedAction, name: string, known: readonly string[]): void {
    this.add(timed, ['data'], sceneTexts().data.missingCaseData(name, known, suggest(name, known)));
  }
  rowRefused(timed: TimedAction, name: string): void {
    this.add(timed, [], animationTexts().scene.rowRefused(name));
  }

  noText(timed: TimedAction, id: string): void {
    this.add(timed, ['on'], animationTexts().scene.noText(id));
  }

  neverSent(timed: TimedAction, packet: string): void {
    this.add(timed, ['follow'], animationTexts().scene.neverSent(packet));
  }

  private name(where: TimedAction | ScenePiece, field: string, message: string): void {
    if ('action' in where) this.add(where, [field], message);
    else this.at([...(where.path ?? []), field], message);
  }
}
