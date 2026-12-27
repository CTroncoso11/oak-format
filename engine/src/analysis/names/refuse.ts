import type { LookIssue } from '../../model/look/issues.js';
import { isObject, type JsonObject } from '../../model/model.js';

/** A drawing stops at the first name that is wrong: the checks give them in the order in which it finds them. */
export function refuseWrong(spec: unknown, check: (diagram: JsonObject) => LookIssue[]): void {
  const [first] = isObject(spec) ? check(spec) : [];
  if (first) throw new Error(first.message);
}
