/** Un número corto, como lo lee una persona. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
/** Un contraste nunca se redondea hacia arriba: 4,499 no llega a 4,5. */
const ratio = (v: number): string => String(Math.floor(v * 100 + 1e-6) / 100);
const more = (others: number): string => (others === 0 ? '' : others === 1 ? ' (y otro más)' : ` (y ${others} más)`);
const theme = (name: string): string => ({ light: 'claro', dark: 'oscuro', print: 'de impresión' })[name] ?? name;

export const visualLintColorEs = {
  smallText: (text: string, others: number, size: number, least: number) => `El texto «${text}»${more(others)} se ve a ${n(size)} px y necesita ${n(least)}.`,
  drawingSmall: (count: number, size: number, least: number, zoom: number) => `El dibujo se ve tan chico que ${count === 1 ? 'un texto no se lee' : `${count} textos no se leen`} bien: el menor mide ${n(size)} px y necesita ${n(least)}. Haría falta verlo ${n(zoom)} veces más grande.`,
  textOut: (text: string, node: string, by: number, area: number) => `El texto «${text}» se sale ${n(by)} px${node === '' ? ' de su lugar' : ` de «${node}»`}: ${n(area)} px².`,
  textCut: (text: string, by: number, area: number) => `El texto «${text}» se corta: no se ven ${n(by)} px de un lado, ${n(area)} px².`,
  textLost: (whole: string, lost: string, kept: number) => `Del texto «${whole}» no se ve «${lost}»: queda el ${n(kept * 100)} %.`,
  oddSize: (text: string, size: number, usual: number) => `El texto «${text}» mide ${n(size)} px y los que son como él, ${n(usual)}.`,
  lowContrast: (text: string, others: number, value: number, least: number, color: string, ground: string) => `El texto «${text}»${more(others)} tiene un contraste de ${ratio(value)} y necesita ${n(least)}: ${color} sobre ${ground}.`,
  fadedText: (text: string, others: number, value: number, least: number, color: string, ground: string) => `El texto «${text}»${more(others)} está atenuado y cuesta leerlo: su contraste es ${ratio(value)} y lo normal es ${n(least)} (${color} sobre ${ground}).`,
  lowGraphic: (name: string, others: number, value: number, least: number, color: string, ground: string) => `«${name}»${more(others)} casi no se distingue del fondo: su contraste es ${ratio(value)} y necesita ${n(least)} (${color} sobre ${ground}).`,
  thinLine: (route: string, others: number, width: number, least: number) => `La flecha «${route}»${more(others)} es muy fina: ${n(width)} px, y el mínimo es ${n(least)}.`,
  onlyColor: (a: string, colorA: string, b: string, colorB: string) => `Las flechas como «${a}» (${colorA}) y como «${b}» (${colorB}) solo se diferencian por el color: hace falta un texto u otro trazo.`,
  oneTheme: (name: string, others: number, bad: string, value: number, good: string, other: number, least: number) => `«${name}»${more(others)} se lee en el tema ${theme(good)} (${ratio(other)}) y no en el ${theme(bad)} (${ratio(value)}): necesita ${n(least)}.`,
  themeGone: (name: string, gone: string) => `«${name}» no aparece en el tema ${theme(gone)}.`,
  nearColor: (name: string, color: string, usual: string, uses: number) => `«${name}» usa ${color}, casi igual a ${usual}, que se usa ${uses} veces: podría ser el mismo color.`,
  unreadGround: 'Hay algo debajo del texto o de la línea cuyo color no se pudo leer.',
  gradientGround: 'Hay un degradado debajo del texto, y se lee en una parte de sus colores y en otra no.',
  themeUnread: 'No se pudo medir en todos los temas.',
  missingFont: 'La letra que pide el dibujo no está en la página, y sus medidas son las de otra.',
};
