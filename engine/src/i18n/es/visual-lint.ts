import { visualLintColorEs } from './visual-lint-color.js';
import { visualLintLayoutEs } from './visual-lint-layout.js';
import { visualLintMotionEs } from './visual-lint-motion.js';

/** Un número corto, como lo lee una persona. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const quoted = (names: readonly string[]): string => names.map((name) => `«${name}»`).join(' y ');

export const visualLintEs = {
  legend: 'la leyenda',
  brokenNumber: (name: string, attribute: string, value: string) => `«${name}» tiene un valor que no es un número en ${attribute}: ${value}.`,
  brokenNegative: (name: string, attribute: string, value: string) => `«${name}» tiene un tamaño negativo en ${attribute}: ${value}.`,
  brokenRoot: (count: number) => `El dibujo tiene ${count} raíces SVG y debe tener una.`,
  brokenView: (value: string) => `El viewBox del dibujo no sirve: «${value}».`,
  brokenTangent: (name: string) => `La flecha ${quoted([name])} mide cero y su punta no sabe hacia dónde mirar.`,
  nodeOverlap: (a: string, b: string, area: number, share: number) => `${quoted([a, b])} se enciman: ${n(area)} px², el ${n(share * 100)} % del más chico.`,
  throughNode: (route: string, node: string, length: number) => `La flecha «${route}» pasa por dentro de «${node}» durante ${n(length)} px.`,
  nearNode: (route: string, node: string, gap: number, least: number) => `La flecha «${route}» pasa a ${n(gap)} px de «${node}» y necesita ${n(least)}.`,
  textOverlap: (a: string, b: string, area: number) => `Los textos ${quoted([a, b])} se enciman: ${n(area)} px².`,
  textOnNode: (text: string, node: string, area: number) => `El texto «${text}» cae sobre «${node}»: ${n(area)} px².`,
  textOnIcon: (text: string, area: number) => `El texto «${text}» cae sobre un icono: ${n(area)} px².`,
  overflow: (child: string, frame: string, by: number) => `«${child}» se sale ${n(by)} px de «${frame}».`,
  onHeader: (child: string, frame: string, area: number) => `«${child}» tapa el título de «${frame}»: ${n(area)} px².`,
  canvasCut: (side: string, by: number) => `El dibujo se corta ${n(by)} px ${side}.`,
  canvasTight: (side: string, gap: number, least: number) => `Quedan ${n(gap)} px libres ${side} y hacen falta ${n(least)}.`,
  sides: { left: 'a la izquierda', top: 'arriba', right: 'a la derecha', bottom: 'abajo' },
  slanted: (route: string, off: number, angle: number) => `La flecha «${route}» tiene un tramo torcido: se desvía ${n(off)} (${n(angle)}°).`,
  crossing: (a: string, b: string, angle: number) => `Las flechas ${quoted([a, b])} se cruzan, con un ángulo de ${n(angle)}°.`,
  corridor: (a: string, b: string, length: number, isAgainst: boolean) => `Las flechas ${quoted([a, b])} van por la misma línea durante ${n(length)}${isAgainst ? ', en sentidos contrarios' : ''}: no se sabe cuál es cuál.`,
  tooClose: (a: string, b: string, gap: number, length: number) => `Las flechas ${quoted([a, b])} van casi pegadas, a ${n(gap)} px, durante ${n(length)} px.`,
  headsMeet: (a: string, b: string, area: number) => `Las puntas de ${quoted([a, b])} se enciman: ${n(area)} px².`,
  headsNear: (a: string, b: string, gap: number) => `Las puntas de ${quoted([a, b])} están a ${n(gap)} px.`,
  headOnText: (route: string, text: string, area: number) => `La punta de «${route}» y el texto «${text}» se enciman: ${n(area)} px².`,
  headOnNode: (route: string, node: string, area: number) => `La punta de «${route}» cae sobre «${node}»: ${n(area)} px².`,
  micro: (route: string, length: number, least: number) => `La flecha «${route}» tiene un tramo muy corto: ${n(length)}, y el mínimo es ${n(least)}.`,
  bends: (route: string, bends: number, better: number, length: number, shorter: number) => `La flecha «${route}» da ${bends} vueltas y mide ${n(length)}. Hay un camino con ${better} y ${n(shorter)}.`,
  borderRun: (route: string, frame: string, length: number) => `La flecha «${route}» corre sobre el borde de «${frame}» durante ${n(length)}.`,
  borderNear: (route: string, frame: string, gap: number, length: number) => `La flecha «${route}» va a ${n(gap)} px del borde de «${frame}» durante ${n(length)} px.`,
  labelOnRoute: (text: string, route: string, free: number, least: number) => `El texto «${text}» está a ${n(free)} px de la flecha «${route}», que no es la suya, y necesita ${n(least)}.`,
  labelOwner: (text: string, own: string, other: string) => `El texto «${text}» es de «${own}», pero parece de «${other}», que está más cerca.`,
  labelUnclear: (text: string, own: string, other: string) => `El texto «${text}» está igual de cerca de «${own}» que de «${other}»: no se sabe de cuál es.`,
  labelFar: (text: string, route: string, gap: number, most: number) => `El texto «${text}» está a ${n(gap)} de su flecha «${route}» y el máximo es ${n(most)}.`,
  crowded: (node: string, count: number, missing: number) => `En un lado de «${node}» entran ${count} flechas y no caben separadas: faltan ${n(missing)} px.`,
  samePort: (node: string, a: string, b: string) => `Las flechas ${quoted([a, b])} tocan «${node}» en el mismo punto.`,
  legendMissing: 'El archivo pide una leyenda y el dibujo no la tiene.',
  legendNear: (name: string, gap: number, least: number) => `«${name}» está a ${n(gap)} px de la leyenda y necesita ${n(least)}.`,
  legendCovered: (name: string, area: number) => `«${name}» tapa la leyenda: ${n(area)} px².`,
  pending: {
    glyphs: 'Hay que medir las letras en un navegador para estar seguro.',
    owner: 'No se sabe de qué flecha es el texto.',
    budget: 'La búsqueda de otro camino llegó a su límite.',
    geometry: 'Hay piezas con medidas rotas que no se pueden comparar.',
    drawable: (line: number | undefined, message: string) => `El archivo tiene errores y no todo se puede dibujar. El primero${line === undefined ? '' : `, en la línea ${line}`}: ${message}`,
  },
  ...visualLintColorEs,
  ...visualLintLayoutEs,
  ...visualLintMotionEs,
};
