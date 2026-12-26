import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DrawLang } from '../model/kinds.js';
import { setAmbientLang } from '../words.js';
import { nodeElk } from './node-elk.js';
import { nodeIcons } from './node-icons.js';
import { ROOT } from './root.js';
import type { Platform, ThemeFiles } from './types.js';

const ASSETS = join(ROOT, 'assets');

/** One stylesheet per diagram type in assets/types/*.css, appended after theme.css. */
function typeCss(): string[] {
  const dir = join(ASSETS, 'types');
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.css'))
        .sort()
        .map((f) => join(dir, f))
    : [];
}

let cache: ThemeFiles | undefined;

function theme(): ThemeFiles {
  cache ??= {
    css: [join(ASSETS, 'theme.css'), ...typeCss()].map((f) => readFileSync(f, 'utf8')).join('\n'),
    defs: readFileSync(join(ASSETS, 'defs.svg'), 'utf8'),
  };
  return cache;
}

const current = new AsyncLocalStorage<DrawLang>();
setAmbientLang(() => current.getStore());

export const platform: Platform = {
  theme,
  icons: nodeIcons,
  elk: nodeElk,
  lang: {
    run: (lang, draw) => current.run(lang, draw),
    current: () => current.getStore(),
  },
  files: {
    read: (path) => readFileSync(path, 'utf8'),
    resolve: (base, file) => resolve(base, file),
  },
};
