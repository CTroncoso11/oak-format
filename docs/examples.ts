import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OakLang, OakTheme, RenderOptions } from '../src/types.ts';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

const DIAGRAM_START = 'flow|architecture|sequence|er|class|state|gantt|mindmap|gitgraph|chart|wireframe|sankey|topic|pages';
const FENCE = /^(`{3,})(\w*)[ \t]*([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm;
const NEXT_PICTURE = /^\s*!\[[^\]]*\]\(([^)\s]+\.svg)\)/;
const NEXT_PROBLEMS = /^\s*```text\n([\s\S]*?)^```/m;
const IN_STRING = new RegExp(`\`((?:${DIAGRAM_START})\\b[^\`$]*)\``, 'g');
const IN_HTML = /<(?:pre|code|oak-diagram)\b[^>]*>\s*((?:(?!<\/?(?:pre|code|oak-diagram)\b)[\s\S])+?)<\/(?:pre|code|oak-diagram)>/g;
const STARTS_AS_DIAGRAM = new RegExp(`^(?:${DIAGRAM_START})\\b`);

export interface DocPage {
  /** Path from the root of the repository, with forward slashes. */
  path: string;
  lang: OakLang;
  markdown: string;
}

export interface OakExample {
  page: DocPage;
  line: number;
  text: string;
  theme: OakTheme;
  animated: boolean;
  /** Absolute path of the picture written right below the block. */
  picture?: string;
  /** For a block marked `invalid`: the `line:column message` list written right below it. */
  problems?: string[];
}

/** The site of the public guide. The README files link to it: npm shows them without the other files of the package. */
const SITE = 'https://openarchkit.dev/';
/** The gallery is not in the package nor in the site: the README files show it from the repository. */
const IN_REPOSITORY = /^https:\/\/(?:raw\.githubusercontent\.com\/CTroncoso11\/oak-format|github\.com\/CTroncoso11\/oak-format\/blob)\/main\/(.*)$/;
const IN_GUIDE = /^(es\/)?docs\/(.*)$/;

/** The path of a link of `page` from the root of the repository, with its #, or nothing if it leaves it. */
export function localLink(page: DocPage, link: string): string | undefined {
  if (link.startsWith(SITE)) {
    const [address = '', anchor] = link.slice(SITE.length).split('#');
    const [whole, spanish, path = ''] = IN_GUIDE.exec(address) ?? [];
    if (whole === undefined) return undefined;
    const file = path === '' || path.endsWith('/') ? `docs/${spanish ? 'es' : 'en'}/${path.slice(0, -1) || 'README'}.md` : `docs/${path}`;
    return anchor === undefined ? file : `${file}#${anchor}`;
  }
  if (/^[a-z]+:/.test(link)) return IN_REPOSITORY.exec(link)?.[1];
  return link.startsWith('#') ? page.path + link : posix.join(posix.dirname(page.path), link);
}

const isPresent = <T>(value: T | undefined): value is T => value !== undefined;

export function docPages(): DocPage[] {
  const inDocs = readdirSync(join(ROOT, 'docs'), { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.md'))
    .map((path) => join('docs', path));
  return ['README.md', 'README.es.md', ...inDocs].map((file) => {
    const path = file.replaceAll('\\', '/');
    return {
      path,
      lang: path.startsWith('docs/es/') || path.endsWith('.es.md') ? 'es' : 'en',
      markdown: readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n'),
    };
  });
}

const pictureBelow = (page: DocPage, after: string): Pick<OakExample, 'picture'> => {
  const link = NEXT_PICTURE.exec(after)?.[1];
  const path = link === undefined ? undefined : localLink(page, link);
  return path === undefined ? {} : { picture: join(ROOT, path) };
};

const lineAt = (text: string, index: number): number => text.slice(0, index).split('\n').length;

const unescapeHtml = (html: string): string => html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

function blockExample(page: DocPage, line: number, words: string[], text: string, after: string): OakExample {
  const problems = words.includes('invalid') ? (NEXT_PROBLEMS.exec(after)?.[1] ?? '').trimEnd().split('\n') : undefined;
  return {
    page,
    line,
    text,
    theme: words.includes('theme=dark') ? 'dark' : 'light',
    animated: words.includes('animated'),
    ...pictureBelow(page, after),
    ...(problems ? { problems } : {}),
  };
}

function embeddedExamples(page: DocPage, line: number, code: string, after: string): OakExample[] {
  const texts = [
    ...[...code.matchAll(IN_STRING)].map((match) => match[1]),
    ...[...code.matchAll(IN_HTML)].map((match) => (match[1] === undefined ? undefined : unescapeHtml(match[1]))),
  ];
  return texts
    .filter(isPresent)
    .filter((text) => STARTS_AS_DIAGRAM.test(text))
    .map((text, index) => ({ page, line, text, theme: 'light', animated: false, ...(index === 0 ? pictureBelow(page, after) : {}) }));
}

/** Every .oak text of a page: its `oak` blocks, and the ones inside its Markdown, HTML and TypeScript samples. */
export function examplesOf(page: DocPage, firstLine = 1): OakExample[] {
  return [...page.markdown.matchAll(FENCE)].flatMap((match) => {
    const [whole, , language = '', info = '', body = ''] = match;
    const line = firstLine + lineAt(page.markdown, match.index) - 1;
    if (language === 'markdown') return examplesOf({ ...page, markdown: body }, line + 1);
    const after = page.markdown.slice(match.index + whole.length);
    if (language === 'oak') return [blockExample(page, line, info.split(/\s+/), body, after)];
    return embeddedExamples(page, line, body, after);
  });
}

/** The diagrams of a folder with a file for each one. The first line can say `# theme=dark animated`. */
const filesIn = (folder: string, prefix = ''): OakExample[] =>
  (['en', 'es'] as const).flatMap((lang) =>
    readdirSync(join(ROOT, folder, lang))
      .filter((file) => file.endsWith('.oak'))
      .map((file) => {
        const path = `${folder}/${lang}/${file}`;
        const text = readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
        return {
          page: { path, lang, markdown: text },
          line: 1,
          text,
          theme: /^#.*\btheme=dark\b/.test(text) ? 'dark' : 'light',
          animated: /^#.*\banimated\b/.test(text),
          picture: join(ROOT, `docs/images/${lang}/${prefix}${file.replace(/\.oak$/, '.svg')}`),
        };
      }),
  );

/** The small drawings of the tables where people choose. */
export const thumbs = (): OakExample[] => filesIn('docs/thumbs', 'thumb-');

/** The version for a phone of a picture of the guide, with its name, when its own text cannot simply go from top to bottom. The site draws it. */
export const narrows = (): OakExample[] => filesIn('docs/narrow');

export const nameOf = ({ page, line }: OakExample): string => `${page.path}:${line}`;

/** How the docs draw an example: solid, so that it is readable on a light page and on a dark one. */
export const renderOptions = ({ page, theme, animated }: OakExample): RenderOptions => ({ lang: page.lang, theme, animated, background: 'solid' });
