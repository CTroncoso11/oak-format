import { sceneTexts } from '../../i18n/scene.js';
import { problem, type LookProblem } from '../look/rules.js';
import { fieldProblems, isFields, text } from '../scene/checks.js';
import { positive } from './query-rules.js';

export const heatProblems = (heat: unknown): LookProblem[] =>
  isFields(heat)
    ? fieldProblems(heat, { metric: text('metric'), data: text('data'), on: text('on'), time: text('time'), max: positive('max') }, ['metric', 'data', 'on'])
    : problem([], sceneTexts().notObject('heat'));
