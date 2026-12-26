import { tags } from '@engine/motion/markup';

const ACTIVE_TAG = /<(?:script|foreignObject|iframe|object|embed|img|audio|video|a|link|meta|base|form|input|handler|listener|!DOCTYPE|!ENTITY|\?)(?![\w-])/i;
const STYLE_BODY = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
/** An escape (`\75rl(`, `&#117;rl(`) counts as remote: the engine writes none, and it could hide one. */
const REMOTE_CSS = /@import|image-set\(|src\(|url\(\s*(?!["']?#)|\\|&#(?!39;)/i;
const LINKS = new Set(['href', 'xlink:href', 'src']);
const LOCAL_LINK = /^(?:#|data:image\/(?:png|jpeg|gif|webp);base64,)/;
/** Plain text for people or scripts: nothing in the browser follows it. */
const INERT = /^(?:data-|aria-|class$|id$)/;
const OPEN_TAG = /<[a-z][^<>]*>/gi;
const ATTRIBUTE = /(\s[\w:.-]+)(="[^"]*"|='[^']*')?(?=[\s/>])/g;
const NOT_XML = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu;

function isActive(name: string, value: string): boolean {
  if (INERT.test(name)) return false;
  if (name.startsWith('on')) return true;
  if (LINKS.has(name)) return !LOCAL_LINK.test(value);
  if (name === 'attributename') return LINKS.has(value.toLowerCase()) || value.toLowerCase().startsWith('on');
  return REMOTE_CSS.test(value);
}

/**
 * Whether the markup runs nothing and loads nothing. The engine escapes every text of the diagram, so this never fails
 * today: it is the second lock, for what a later engine could let through.
 */
export function isInert(markup: string): boolean {
  if (ACTIVE_TAG.test(markup)) return false;
  for (const [, css = ''] of markup.matchAll(STYLE_BODY)) if (REMOTE_CSS.test(css)) return false;
  for (const { attrs } of tags(markup)) for (const [name, value] of attrs) if (isActive(name.toLowerCase(), value)) return false;
  return true;
}

/**
 * Well-formed XML: an SVG on its own is refused whole for one forbidden character or for one attribute without a value,
 * and the engine writes some of those (`data-body`) because its pages are HTML.
 */
export const cleanXml = (markup: string): string =>
  markup.replace(NOT_XML, '').replace(OPEN_TAG, (tag) => tag.replace(ATTRIBUTE, (_whole, name: string, value: string | undefined) => name + (value ?? '=""')));
