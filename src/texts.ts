import type { OakLang, OakProblem } from './types.ts';

const es = {
  diagram: 'Diagrama',
  keys: 'Flechas para mover, más y menos para el zoom, cero para ajustar.',
  zoomIn: 'Acercar',
  zoomOut: 'Alejar',
  fit: 'Ajustar',
  play: 'Reproducir',
  stop: 'Detener',
  failed: 'No se pudo dibujar el diagrama',
  problem: ({ line, column, message }: OakProblem) => `Línea ${line}, columna ${column}: ${message}`,
  filePage: (file: string) => `Esta página apunta a otro archivo ("${file}"). No se leen otros archivos: escribe el diagrama aquí mismo.`,
  unsafe: 'El dibujo tiene contenido que no es seguro y no se muestra.',
  notLoaded: 'No se pudo cargar una parte de oak-format. Abre la página desde un servidor web y revisa que la carpeta del paquete esté completa y que la Content-Security-Policy de la página la permita.',
  noIcons: 'Algunos íconos no se pudieron descargar. En su lugar hay uno genérico.',
  tooLong: 'El dibujo tardó demasiado. Prueba con un diagrama más pequeño.',
  stopped: 'El dibujo se detuvo antes de terminar.',
  noPicture: 'El navegador no pudo pintar el dibujo en el canvas.',
  noSource: (src: string) => `No se pudo leer ${src}.`,
};

const en: typeof es = {
  diagram: 'Diagram',
  keys: 'Arrow keys move, plus and minus zoom, zero fits.',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  play: 'Play',
  stop: 'Stop',
  failed: 'The diagram could not be drawn',
  problem: ({ line, column, message }: OakProblem) => `Line ${line}, column ${column}: ${message}`,
  filePage: (file: string) => `This page points to another file ("${file}"). Other files are not read: write the diagram here.`,
  unsafe: 'The drawing has content that is not safe, so it is not shown.',
  notLoaded: 'A part of oak-format did not load. Open the page from a web server and check that the package folder is complete and that the Content-Security-Policy of the page allows it.',
  noIcons: 'Some icons could not be downloaded. A generic one takes their place.',
  tooLong: 'The drawing took too long. Try a smaller diagram.',
  stopped: 'The drawing stopped before the end.',
  noPicture: 'The browser could not paint the drawing on the canvas.',
  noSource: (src: string) => `${src} could not be read.`,
};

export const TEXTS: Readonly<Record<OakLang, typeof es>> = { es, en };

/** The language of a tag like `en-US`: English, else Spanish, which is what the .oak format itself assumes. */
export const langIn = (tag: string): OakLang => (tag.toLowerCase().startsWith('en') ? 'en' : 'es');

/** The language asked for, else the one of the page. */
export const langOf = (lang: string | undefined): OakLang => langIn(lang || (typeof document === 'undefined' ? '' : document.documentElement.lang));
