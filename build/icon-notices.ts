import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';
import { ENGINE } from './engine.ts';

/** A library of icons, as the engine describes it. */
interface IconLibrary {
  id: string;
  label: string;
  status: string;
  count: number;
  licence: { holder: string; source: string; sourceLicence: string; terms: string; trademark: string; url: string };
}

const libraryNotice = ({ id, label, count, licence }: IconLibrary): string => `# ${label} icons

The ${count} icons that begin with \`${id}:\`.

- Source: ${licence.source}
- Licence of the source: ${licence.sourceLicence}
- Owner: ${licence.holder}
- Terms: ${licence.terms}
- Trademarks: ${licence.trademark}
- Address: ${licence.url}
`;

/** What each file of `notices/icons` says, by its name: each library, and the brands. */
export async function iconNotices(): Promise<ReadonlyMap<string, string>> {
  const engine: { iconManifest(): { libs: readonly IconLibrary[] } } = await tsImport(pathToFileURL(join(ENGINE, 'src/icon-libs.ts')).href, import.meta.url);
  const libraries = engine.iconManifest().libs.filter(({ status }) => status === 'ready');
  const brands = await readFile(join(ENGINE, 'notices/icons/si.md'), 'utf8');
  return new Map([...libraries.map((library) => [`${library.id}.md`, libraryNotice(library)] as const), ['si.md', brands]]);
}
