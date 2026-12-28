import { iconFolder, iconHashes } from 'virtual:oak-embedded';
import { sha256 } from '../engine/src/sha256.ts';

/** A file with some of the icons. */
export interface IconFile {
  url: string;
  /** SHA-256 of its text. A file with the same one never changes, so it is a good name to keep it with. */
  hash: string;
  /** Whether a text is the one of this file, and not another thing or a changed one. */
  isRight(text: string): boolean;
}

export type IconLoader = (file: IconFile) => Promise<string>;

const TIME_LIMIT_MS = 15_000;

const files: readonly IconFile[] = iconHashes.map((hash, n) => ({ url: `${iconFolder}${n}.js`, hash, isRight: (text) => sha256(text) === hash }));

const download: IconLoader = async ({ url }) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIME_LIMIT_MS) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
};

let load = download;

/** Every file of icons, to keep them before they are needed. */
export const iconFiles = (): readonly IconFile[] => files;

/** Gives the text of the files of icons in place of a download, for example from what the app keeps. */
export function loadIconsWith(loader: IconLoader): void {
  load = loader;
}

/** The text of a file of icons; undefined if it does not come or is not the right one. */
export async function iconText(shard: number): Promise<string | undefined> {
  const file = files[shard];
  const text = file && (await load(file).catch(() => undefined));
  return text !== undefined && file?.isRight(text) ? text : undefined;
}
