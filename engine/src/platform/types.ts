import type { ElkNode } from '@openedges/elk-layout';
import type { ResolvedIcon } from '../icons.js';
import type { DrawLang } from '../model/kinds.js';

/** The CSS and symbol defs of the default look, read from assets/. */
export interface ThemeFiles {
  css: string;
  defs: string;
}

export interface PlatformIcons {
  /** An icon that is not one of LOCAL_ICONS; undefined when it does not exist. */
  resolve(name: string): ResolvedIcon | undefined;
  /** The `<symbol>` with this id (`si-…`, `vi-…`, `sl-…`, `ix-…`). */
  symbol(id: string): string | undefined;
}

export interface Platform {
  theme(): ThemeFiles;
  icons: PlatformIcons;
  /** Orders one graph with ELK; the layout cache lives in the caller. */
  elk(graph: ElkNode): Promise<ElkNode>;
  lang: {
    /** Runs a renderer with the language its own words are written in. */
    run<T>(lang: DrawLang, draw: () => T): T;
    current(): DrawLang | undefined;
  };
  files: {
    read(path: string): string;
    resolve(base: string, file: string): string;
  };
}
