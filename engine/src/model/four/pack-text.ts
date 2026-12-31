import { DocParser } from '../../dsl/document.js';
import { Out } from '../../dsl/context.js';
import { buildTree, NestingError } from '../../dsl/lexer.js';
import { readDefinition, writableDefinitions, writeDefinitions } from '../../dsl/look.js';
import { lookTexts } from '../../i18n/look.js';
import { definitionsIn } from '../look/definitions.js';
import { FORMAT_FOUR, FORMAT_MAX } from '../look/rules.js';
import { neededFormat } from '../look/format.js';
import { PACKAGES_BYTES_MAX } from './limits.js';
import { iconNotices } from './notices.js';
import type { ReadPack } from './pack-file.js';

/* A `.oakpack`: the text of one package, with the same lines that a file carries. */

/** Reads it whole, or tells what is wrong. It comes from anybody. */
export function readPack(text: string): { pack: ReadPack } | { errors: string[] } {
  const texts = lookTexts();
  if (new TextEncoder().encode(text).length > PACKAGES_BYTES_MAX) return { errors: [texts.packageTooBig(PACKAGES_BYTES_MAX / 1024)] };
  let lines: ReturnType<typeof buildTree>;
  try {
    lines = buildTree(text);
  } catch (error) {
    if (error instanceof NestingError) return { errors: [error.message] };
    throw error;
  }
  const [head] = lines;
  if (!head || lines.length > 1 || head.tokens[0]?.value !== 'package') return { errors: [texts.onePackage] };
  const doc = new DocParser({}, FORMAT_MAX);
  readDefinition(doc, head);
  if (doc.errors.length > 0) return { errors: doc.errors.map(({ line, col, message }) => `${line}:${col} ${message}`) };
  const [found] = Object.entries(definitionsIn(doc.data).packages ?? {});
  if (!found) return { errors: [texts.onePackage] };
  const [name, copy] = found;
  const refused = iconNotices(copy).map(({ path, message }) => `${path.join('.')}: ${message}`);
  return refused.length > 0 ? { errors: refused } : { pack: { name, copy } };
}

/** The text of a package. What the lines cannot hold is refused, and nothing is lost in silence. */
export function writePack({ name, copy }: ReadPack): string {
  const { packages } = writableDefinitions({ packages: { [name]: copy } }, FORMAT_MAX);
  if (!packages) throw new Error(lookTexts().unwritablePackage(name));
  const out = new Out(Math.max(FORMAT_FOUR, neededFormat({ packages }) ?? 0));
  writeDefinitions(out, { packages });
  return out.toString();
}
