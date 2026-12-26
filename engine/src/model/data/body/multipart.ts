import { isPrivateName } from '../private.js';
import { codeSecrets } from './code.js';
import { parseCsv } from './csv.js';
import { parseForm } from './form.js';
import { parseJson } from './json.js';
import { BodyError, branch, grouped, leaf, lineIndex, scalar, under, type Place } from './node.js';
import { namesPrivate } from './tokens.js';
import type { BodyNode, Parsed, Span } from './types.js';
import { parseXml } from './xml.js';
import { parseYaml } from './yaml.js';

type Header = { value: string; start: number };
type Part = { headers: Map<string, Header>; content: string; start: number };

const asCode = (text: string): Parsed => {
  const hidden = codeSecrets(text);
  return { tree: leaf({ private: hidden.length > 0, line: 1 }, 'text', text), hidden };
};
/** How the content of a part is read, by its type. */
const READERS: readonly (readonly [media: RegExp, parse: (text: string) => Parsed])[] = [
  [/[/+]json\b/i, parseJson],
  [/[/+]xml\b/i, parseXml],
  [/[/+](?:x-)?ya?ml\b/i, parseYaml],
  [/\bx-www-form-urlencoded\b/i, parseForm],
  [/\/csv\b/i, parseCsv],
  [/\/(?:x-)?(?:sql|graphql)\b/i, asCode],
];

const PARAMETER = (name: string): RegExp => new RegExp(`(?:^|;)\\s*${name}="?((?<=")[^"]*|[^;\\s]*)`, 'di');

function boundaryOf(text: string, type: string | undefined): string {
  const written = type ? PARAMETER('boundary').exec(type)?.[1] : undefined;
  const first = /^\s*--(.+?)(?:--)?[ \t]*$/m.exec(text)?.[1];
  const boundary = written ?? first;
  if (!boundary) throw new BodyError('multipart-boundary', 0);
  return boundary;
}

function partAt(text: string, start: number, end: number): Part {
  const headers = new Map<string, Header>();
  let at = start;
  while (at < end) {
    const found = text.indexOf('\n', at);
    const stop = found < 0 || found > end ? end : found;
    const line = text.slice(at, stop).replace(/\r$/, '');
    if (line === '') return { headers, content: text.slice(stop + 1, Math.max(end, stop + 1)), start: stop + 1 };
    const colon = line.indexOf(':');
    if (colon < 1) throw new BodyError('multipart-part', at);
    const value = line.slice(colon + 1).trimStart();
    headers.set(line.slice(0, colon).trim().toLowerCase(), { value, start: at + line.length - value.length });
    at = stop + 1;
  }
  return { headers, content: '', start: end };
}

/** The pieces between the lines of the boundary; the break before such a line belongs to it. */
function partsOf(text: string, boundary: string): Part[] {
  const escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const marks = [...text.matchAll(new RegExp(`(^|\\r?\\n)--${escaped}(--)?[ \\t]*(?=\\r?\\n|$)`, 'g'))];
  if (!marks.length) throw new BodyError('multipart-boundary', 0);
  if (!marks.some((mark) => mark[2])) throw new BodyError('multipart-part', text.length);
  const parts: Part[] = [];
  for (const [i, mark] of marks.entries()) {
    if (mark[2]) break;
    const next = marks[i + 1];
    if (!next) break;
    const after = text.indexOf('\n', mark.index + mark[0].length);
    parts.push(partAt(text, after < 0 ? next.index : after + 1, next.index));
  }
  return parts;
}

export function parseMultipart(text: string, type?: string): Parsed {
  const lineAt = lineIndex(text);
  const hidden: Span[] = [];
  const root = { private: false, line: 1 };

  const inside = (place: Place, part: Part, media: string): BodyNode => {
    const parse = READERS.find(([type]) => type.test(media))?.[1];
    if (parse) {
      try {
        const parsed = parse(part.content);
        hidden.push(...parsed.hidden.map(([a, b]): Span => [a + part.start, b + part.start]));
        return placed(parsed.tree, place);
      } catch (error) {
        if (!(error instanceof BodyError)) throw error;
        if (namesPrivate(part.content)) hidden.push([part.start, part.start + part.content.length]);
      }
    }
    return scalar(place, part.content);
  };

  const placed = (node: BodyNode, place: Place): BodyNode => ({
    ...node,
    key: place.key,
    line: place.line,
    private: place.private || node.private,
    ...(node.children ? { children: node.children.map((child) => moved(child, place)) } : {}),
  });
  const moved = (node: BodyNode, place: Place): BodyNode => ({
    ...node,
    line: node.line + place.line - 1,
    private: place.private || node.private,
    ...(node.children ? { children: node.children.map((child) => moved(child, place)) } : {}),
  });

  const fields = partsOf(text, boundaryOf(text, type)).map((part) => {
    for (const [header, { value, start }] of part.headers) if (isPrivateName(header)) hidden.push([start, start + value.length]);
    const disposition = part.headers.get('content-disposition');
    const name = disposition && PARAMETER('name').exec(disposition.value)?.[1];
    const file = disposition && PARAMETER('filename').exec(disposition.value);
    const media = part.headers.get('content-type')?.value ?? '';
    const place = under(root, name ?? '', lineAt(part.start));
    if (place.private) hidden.push([part.start, part.start + part.content.length]);
    const content = inside(place, part, media);
    if (!disposition || !file?.indices?.[1]) return content;
    const [from, to] = file.indices[1];
    if (place.private) hidden.push([disposition.start + from, disposition.start + to]);
    const inner = { private: place.private, line: place.line };
    return branch(place, 'object', [
      leaf({ ...inner, key: 'filename' }, 'text', file[1] ?? ''),
      leaf({ ...inner, key: 'type' }, 'text', media || 'text/plain'),
      leaf({ ...inner, key: 'bytes' }, 'number', String(new TextEncoder().encode(part.content).length)),
    ]);
  });
  return { tree: branch(root, 'object', grouped(fields)), hidden };
}
