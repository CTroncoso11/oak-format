import { suggestTexts } from '../../i18n/suggest.js';
import type { BodyFormat } from '../../model/data/types.js';
import { objects, str } from '../../model/parts/common.js';
import { quote } from '../../dsl/lexer.js';
import { PALETTE } from '../../specs/color.js';
import { named, type NameAndText } from './ctx.js';
import { fresh, taskIds, type Facts } from './facts.js';
import { dayText } from './values.js';

/* New lines that read well as they are: the person only changes their words. Each one goes after the first word of its line. */

/** A text of each format of a body. */
export const BODY_SAMPLE: Readonly<Record<BodyFormat, string>> = { json: '{}', xml: '<a/>', yaml: 'a: 1', csv: 'a,b', form: 'a=1', multipart: 'a=1', sql: 'SELECT 1', graphql: '{ a }', text: '…' };

const ICON_SVG = "<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='9'/></svg>";

/** The name of a new box, which is not that of any other piece. */
export const newName = (facts: Facts, sample: NameAndText, others: Iterable<string> = []): string => named(sample, [...facts.pieces.ids, ...others]);

const namesIn = (found: object | undefined): string[] => Object.keys(found ?? {});

export const newPacket = ({ defs }: Facts): string => named(suggestTexts().samples.packet, namesIn(defs.packets));
export const newMotion = ({ defs }: Facts): string => `${fresh(suggestTexts().samples.motion, namesIn(defs.motions))} 500ms\n  at 50% [scale: 1.1]`;
export const newIcon = ({ defs }: Facts): string => `${fresh(suggestTexts().samples.icon, namesIn(defs.icons))} ${quote(ICON_SVG)}`;
export const newColor = ({ defs }: Facts): string => `${fresh(suggestTexts().samples.color, namesIn(defs.colors))} ${quote(PALETTE.teal)}`;
export const newStyle = ({ defs }: Facts): string => fresh(`.${suggestTexts().samples.style}`, namesIn(defs.styles));
export const newBody = ({ defs }: Facts): string => fresh(suggestTexts().samples.dataset[0], namesIn(defs.bodies));

export function newDataset({ defs }: Facts): string {
  const { dataset, column, cell } = suggestTexts().samples;
  return `${named(dataset, namesIn(defs.datasets))}\n  columns id number, ${column} text\n  row 1, ${cell}`;
}

export function newScenario({ diagram }: Facts): string {
  const { scenario, step } = suggestTexts().samples;
  return `${named(scenario, objects(diagram.scenarios).map(({ id }) => str(id)))}\n  step : ${quote(step)}`;
}

/** A task goes after the last one, or today. */
export function newTask(facts: Facts): string {
  const last = taskIds(facts).at(-1);
  return `${named(suggestTexts().samples.task, taskIds(facts))} [${last === undefined ? `start: ${dayText()}` : `after: ${last}`}, duration: 1w]`;
}

/** The types of a column of a database that a new one is offered. */
export const SQL_TYPES = ['int', 'text', 'uuid', 'boolean', 'timestamp', 'date', 'numeric(12,2)'];
