import { sceneTexts } from '../../i18n/scene.js';
import { problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, repeated, text, within, yesNo, type Checks } from '../scene/checks.js';
import { bodyName } from './body-rules.js';
import { isCell } from './cells.js';
import { DATA_LIMITS, PACKET_OPENS } from './types.js';

const isFieldList = (v: unknown): v is unknown[] => Array.isArray(v) && v.length <= DATA_LIMITS.packetFields;

/** What a packet carries: its fields, its body and when it opens. */
export const PACKET_DATA: Checks = {
  fields: (v) => (isFieldList(v) ? undefined : sceneTexts().data.packetFields(DATA_LIMITS.packetFields)),
  open: words('open', PACKET_OPENS),
  headers: yesNo('headers'),
  body: bodyName,
};

const FIELD: Checks = { name: text('name'), value: (v) => (isCell(v) ? undefined : sceneTexts().data.cell), private: yesNo('private') };

/** What is wrong inside the list of the fields. */
export function packetFieldProblems(fields: unknown): LookProblem[] {
  if (!isFieldList(fields)) return [];
  return [
    ...fields.flatMap((field, i) => within(['fields', i], isFields(field) ? fieldProblems(field, FIELD, ['name', 'value']) : problem([], sceneTexts().notObject('fields')))),
    ...repeated(fields.map((field) => (isFields(field) ? field.name : undefined)), (i) => ['fields', i, 'name'], sceneTexts().data.repeatedField),
  ];
}
