import { FIRST_LINE, messageOf, withoutBom } from '../editable-source.js';
import { isTooDeep } from '../failure.js';
import { dslTexts } from '../i18n/dsl.js';
import { serverTexts } from '../i18n/server.js';
import { isObject } from '../model/model.js';
import { drawableOf } from './drawable.js';
import { findIn } from './found.js';
import { toldIn } from './told.js';
import type { Analysis, Fix } from './types.js';
import type { TextFormat } from '../text-format.js';

const moved = (fix: Fix, by: number): Fix => ({ ...fix, edits: fix.edits.map(({ from, to, insert }) => ({ from: from + by, to: to + by, insert })) });

function analyzeText(text: string, format: TextFormat): Analysis {
  const found = findIn(text, format);
  const { read } = found;
  const drawable = isObject(read.data) ? drawableOf(read.data, found.found.issues) : undefined;
  return { problems: toldIn(found), ...(drawable === undefined ? {} : { drawable }) };
}

/**
 * All that is wrong in a text, each thing on its word and with what puts it right, and the part of it that can be drawn.
 * It never throws: a person is writing, so most of the times the text is half done.
 */
export function analyze(text: string, format: TextFormat = 'oak'): Analysis {
  const own = withoutBom(text);
  const by = text.length - own.length;
  try {
    const analysis = analyzeText(own, format);
    return by === 0 ? analysis : { ...analysis, problems: analysis.problems.map((problem) => ({ ...problem, fixes: problem.fixes.map((fix) => moved(fix, by)) })) };
  } catch (err) {
    const message = isTooDeep(err) ? serverTexts().live.tooDeep : dslTexts().index.internalError(messageOf(err));
    return { problems: [{ ...FIRST_LINE, message, path: '', fixes: [] }] };
  }
}
