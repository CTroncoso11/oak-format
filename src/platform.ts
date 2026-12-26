import { iconStore } from '@engine-web/drawing/icons';
import type { DrawLang } from '@engine/model/kinds';
import type { Platform } from '@engine/platform/types';
import { setAmbientLang } from '@engine/words';
import { css, defs } from 'virtual:oak-theme';
import type { Supply } from './protocol.ts';
import { scopedCss } from './scope-css.ts';

const nothing = (): never => {
  throw new Error('Not available in oak-format.');
};

let supply: Supply = { icons: nothing, layout: nothing };
let lang: DrawLang | undefined;
setAmbientLang(() => lang);

export const setSupply = (next: Supply): void => {
  supply = next;
};

export const icons = iconStore((shard) => supply.icons(shard));

const svgTheme = { css: scopedCss(css), defs };

/** Takes the place of the engine's Node platform. Drawings are made one at a time, so one language is enough. */
export const platform: Platform = {
  theme: () => svgTheme,
  icons,
  elk: (graph) => supply.layout(graph),
  lang: {
    run(next, draw) {
      lang = next;
      return draw();
    },
    current: () => lang,
  },
  files: { read: nothing, resolve: nothing },
};
