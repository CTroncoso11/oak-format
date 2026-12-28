import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';
import { ROOT, docPages, examplesOf, localLink, nameOf, narrows, renderOptions, thumbs, type DocPage, type OakExample } from '../docs/examples.ts';
import { GALLERY_OPTIONS, galleryDrawings } from '../docs/gallery.ts';
import * as oak from '../src/index.ts';

const { parse, render, stringify, validate } = oak;

const pages = docPages();
const examples = pages.flatMap((page) => examplesOf(page));
const named = (list: readonly OakExample[]): [string, OakExample][] => list.map((example) => [nameOf(example), example]);
const small = thumbs();
const narrow = narrows();
const right = examples.filter(({ problems }) => problems === undefined);
const wrong = examples.filter(({ problems }) => problems !== undefined);

const gallery = galleryDrawings();

const { DOMParser } = new JSDOM().window;

/** What goes after the text of a link or a picture, also when the text of the link is a picture. */
const LINK = /\]\(([^)\s]+)\)/g;
const HTML_LINK = /<(?:img|a)\b[^>]*\b(?:src|href)="([^"]+)"/g;
const CODE = /^(`{3,})[\s\S]*?^\1[ \t]*$|`[^`\n]+`/gm;
const HEADING = /^#{1,6}[ \t]+(.+)$/gm;

const prose = (page: DocPage): string => page.markdown.replace(CODE, '');

/** The anchor that GitHub gives to a heading. */
const anchorOf = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replaceAll(' ', '-');

function anchorsIn(markdown: string): string[] {
  const withoutBlocks = markdown.replace(/^(`{3,})[\s\S]*?^\1[ \t]*$/gm, '');
  return [...withoutBlocks.matchAll(HEADING)].map(([, heading = '']) => anchorOf(heading));
}

function linksOf(page: DocPage): string[] {
  const text = prose(page);
  return [LINK, HTML_LINK].flatMap((pattern) => [...text.matchAll(pattern)].map(([, target = '']) => target));
}

const picturesOf = (page: DocPage): string[] => linksOf(page).flatMap((link) => (link.endsWith('.svg') ? (localLink(page, link) ?? []) : []));

function brokenLinks(page: DocPage): string[] {
  return linksOf(page).filter((link) => {
    const [path, anchor] = localLink(page, link)?.split('#') ?? [];
    if (path === undefined) return false;
    const file = join(ROOT, path);
    if (!existsSync(file)) return true;
    return anchor !== undefined && !anchorsIn(readFileSync(file, 'utf8').replaceAll('\r\n', '\n')).includes(decodeURIComponent(anchor));
  });
}

describe('.oak examples of the docs', () => {
  test('there are examples of the thirteen types in both languages', () => {
    for (const lang of ['en', 'es']) {
      const types = new Set(right.filter(({ page }) => page.lang === lang).map(({ text }) => /\w+/.exec(text.replace(/^#.*$/gm, ''))?.[0]));
      expect([...types].sort()).toEqual(['architecture', 'chart', 'class', 'er', 'flow', 'gantt', 'gitgraph', 'mindmap', 'pages', 'sankey', 'sequence', 'state', 'topic', 'wireframe']);
    }
  });

  test.each(named([...right, ...small, ...narrow]))('%s is right, draws a well-formed SVG and survives a round trip', async (_name, example) => {
    const options = renderOptions(example);
    const { data, errors } = parse(example.text, options);
    expect(errors).toEqual([]);
    expect(await validate(example.text, options)).toEqual([]);
    expect(parse(stringify(data), options).data).toEqual(data);

    const { svg, width, height, warnings } = await render(example.text, options);
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.localName).toBe('svg');
    expect(Math.min(width, height)).toBeGreaterThan(0);
    expect(warnings).toEqual([]);
  });

  test.each(named(wrong))('%s has the errors that the page says', async (_name, example) => {
    const found = await validate(example.text, renderOptions(example));
    expect(found.map(({ line, column, message }) => `${line}:${column} ${message}`)).toEqual(example.problems);
  });
});

describe('gallery', () => {
  test.each(gallery.map((drawing) => [drawing.name, drawing] as const))('%s is right and draws without warnings', async (_name, { text }) => {
    expect(await validate(text, GALLERY_OPTIONS)).toEqual([]);
    expect((await render(text, GALLERY_OPTIONS)).warnings).toEqual([]);
  });

  test('the README shows every drawing', () => {
    const readme = pages.find(({ path }) => path === 'README.md')?.markdown ?? '';
    expect(gallery.filter(({ name }) => !readme.includes(`/gallery/${name}.`)).map(({ name }) => name)).toEqual([]);
  });
});

describe('small drawings of the tables', () => {
  const names = (lang: string): string[] => small.filter(({ page }) => page.lang === lang).map(({ picture = '' }) => basename(picture));

  test('both languages have the same ones', () => {
    expect(names('en')).not.toEqual([]);
    expect(names('es')).toEqual(names('en'));
  });

  test('each one is in a page', () => {
    const shown = new Set(pages.flatMap(picturesOf).map((path) => join(ROOT, path)));
    expect(small.filter(({ picture = '' }) => !shown.has(picture)).map(nameOf)).toEqual([]);
  });
});

describe('versions for a phone', () => {
  const names = (lang: string): string[] => narrow.filter(({ page }) => page.lang === lang).map(({ picture = '' }) => basename(picture));

  test('both languages have the same ones', () => {
    expect(names('es')).toEqual(names('en'));
  });

  test('each one is of a picture of the guide, and moves if that one does', () => {
    const moves = new Map(examples.map(({ picture, animated }) => [picture, animated]));
    expect(narrow.filter(({ picture, animated }) => moves.get(picture) !== animated).map(nameOf)).toEqual([]);
  });

  test('each one fits a phone', async () => {
    const drawn = await Promise.all(narrow.map(async (example) => ({ name: nameOf(example), width: (await render(example.text, renderOptions(example))).width })));
    expect(drawn.filter(({ width }) => width > 420)).toEqual([]);
  });
});

describe('links and pictures of the docs', () => {
  test.each(pages.map((page): [string, DocPage] => [page.path, page]))('%s has no broken links', (_path, page) => {
    expect(brokenLinks(page)).toEqual([]);
  });

  test('every picture of the docs is made from the example above it', () => {
    const made = new Set([...examples, ...small, ...gallery].flatMap(({ picture }) => picture ?? []));
    expect(pages.flatMap(picturesOf).filter((path) => !made.has(join(ROOT, path)))).toEqual([]);
  });

  test('a picture that is in two pages has the same text above it', () => {
    const texts = new Map(examples.map(({ picture, text }) => [picture, text]));
    expect(examples.filter(({ picture, text }) => picture !== undefined && texts.get(picture) !== text).map(nameOf)).toEqual([]);
  });

  test.each(pages.filter(({ path }) => path.startsWith('README')).map((page): [string, DocPage] => [page.path, page]))('%s links only to addresses that work outside of the package', (_path, page) => {
    const inGuide = new Set(pages.filter(({ path }) => path.startsWith('docs/')).flatMap(picturesOf));
    const inGallery = new Set(gallery.map(({ picture }) => picture));
    expect(linksOf(page).filter((link) => !link.startsWith('https://'))).toEqual([]);
    expect(picturesOf(page)).not.toEqual([]);
    expect(picturesOf(page).filter((path) => !inGuide.has(path) && !inGallery.has(join(ROOT, path)))).toEqual([]);
  });
});

describe.each(['docs/en/api.md', 'docs/es/api.md'])('%s', (path) => {
  const markdown = pages.find((page) => page.path === path)?.markdown ?? '';
  const bare = (code: string): string => code.replace(/\/\*\*[\s\S]*?\*\/|\/\/.*$|^export /gm, '').replace(/\s+/g, ' ').trim();

  test('names everything that the package exports', () => {
    expect(Object.keys(oak).filter((name) => !new RegExp(`^(?:function|class) ${name}\\b`, 'm').test(markdown))).toEqual([]);
  });

  test('shows the types as they are', () => {
    expect(bare(/^```ts\n(type [\s\S]*?)^```/m.exec(markdown)?.[1] ?? '')).toBe(bare(readFileSync(join(ROOT, 'src/types.ts'), 'utf8')));
  });
});

test('both languages have the same pages with the same examples', () => {
  const summary = (lang: string): string[] =>
    pages
      .filter((page) => page.lang === lang)
      .map((page) => `${page.path.replace(/^docs\/e[ns]\/|\.es(?=\.md$)/g, '')}: ${examplesOf(page).length} examples, ${[...page.markdown.matchAll(/^#+ /gm)].length} headings`)
      .sort();
  expect(summary('es')).toEqual(summary('en'));
});
