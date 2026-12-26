import type { OakLang } from '../types.ts';

const es = {
  open: (name: string) => `Abrir el cuerpo ${name}`,
  close: 'Cerrar',
  views: 'Cómo se ve el cuerpo',
  text: 'Texto',
  tree: 'Árbol',
  table: 'Tabla',
  graphql: 'GraphQL',
  show: 'Mostrar datos privados',
  hide: 'Ocultar datos privados',
  hidden: 'Valor privado oculto',
  copy: 'Copiar',
  copied: 'Copiado',
  notCopied: 'No se pudo copiar',
  wrong: (line: number | undefined) => `El cuerpo está mal escrito${line === undefined ? '' : ` en la línea ${line}`}. Solo se ve su texto.`,
  more: (rest: number) => `Mostrar más (quedan ${rest})`,
  root: 'cuerpo',
  items: (count: number) => (count === 1 ? '1 elemento' : `${count} elementos`),
  fields: (count: number) => (count === 1 ? '1 campo' : `${count} campos`),
  bytes: (count: number) => `${count} bytes`,
};

const en: typeof es = {
  open: (name) => `Open the body ${name}`,
  close: 'Close',
  views: 'How the body is shown',
  text: 'Text',
  tree: 'Tree',
  table: 'Table',
  graphql: 'GraphQL',
  show: 'Show private data',
  hide: 'Hide private data',
  hidden: 'Private value hidden',
  copy: 'Copy',
  copied: 'Copied',
  notCopied: 'It could not be copied',
  wrong: (line) => `The body is badly written${line === undefined ? '' : ` on line ${line}`}. Only its text is shown.`,
  more: (rest) => `Show more (${rest} left)`,
  root: 'body',
  items: (count) => (count === 1 ? '1 item' : `${count} items`),
  fields: (count) => (count === 1 ? '1 field' : `${count} fields`),
  bytes: (count) => `${count} bytes`,
};

export type BodyTexts = typeof es;
export const bodyTexts = (lang: OakLang): BodyTexts => (lang === 'en' ? en : es);
