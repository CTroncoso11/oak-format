import { BodyError, branch, grouped, lineIndex, scalar, under } from './node.js';
import type { BodyNode, Parsed, Span } from './types.js';

export function parseForm(text: string): Parsed {
  const lineAt = lineIndex(text);
  const hidden: Span[] = [];
  const fields: BodyNode[] = [];
  const root = { private: false, line: 1 };
  for (const found of text.matchAll(/[^&\r\n]+/g)) {
    const pair = found[0];
    const equals = pair.indexOf('=');
    const decode = (part: string): string => {
      try {
        return decodeURIComponent(part.replaceAll('+', ' '));
      } catch {
        throw new BodyError('form-encoding', found.index);
      }
    };
    const key = decode(equals < 0 ? pair : pair.slice(0, equals));
    const place = under(root, key, lineAt(found.index));
    if (place.private && equals >= 0) hidden.push([found.index + equals + 1, found.index + pair.length]);
    fields.push(scalar(place, equals < 0 ? '' : decode(pair.slice(equals + 1))));
  }
  return { tree: branch(root, 'object', grouped(fields)), hidden };
}
