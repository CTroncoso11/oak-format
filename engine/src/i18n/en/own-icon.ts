import type { ownIconEs } from '../es/own-icon.js';

export const ownIconEn: typeof ownIconEs = {
  broken: 'the .svg is badly written: a tag, a quote or a comment is not closed',
  doctype: 'the .svg has a DOCTYPE line: delete it and try again',
  cdata: 'the .svg has a CDATA block: export it with its colours as attributes',
  entity: 'the .svg uses an entity that is not &amp; &lt; &gt; &quot; or &apos;',
  backslash: 'a value of the .svg has a backslash (\\)',
  characters: 'the .svg has characters that are not text',
  tooMany: (max: number) => `an own icon takes up to ${max} elements`,
  tooDeep: (max: number) => `an own icon takes up to ${max} levels of elements`,
  noSize: 'the .svg does not say its size: it needs viewBox, or width and height',
  nothingLeft: 'the .svg has no shapes that Oak can draw: photos, texts and links are not used',
};
