/** Un número corto, como lo lee una persona. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const percent = (v: number): string => `${Math.round(v * 1000) / 10} %`;
const list = (names: readonly string[]): string => names.map((name) => `«${name}»`).join(', ');

export const visualLintLayoutEs = {
  misaligned: (name: string, way: 'row' | 'column', off: number, others: number) => `«${name}» está corrido ${n(off)} respecto de ${others === 1 ? 'la otra caja' : `las otras ${others} cajas`} de su ${way === 'row' ? 'fila' : 'columna'}.`,
  unevenGap: (a: string, b: string, gap: number, usual: number) => `Entre «${a}» y «${b}» hay ${n(gap)}, y entre las demás cajas de su grupo hay ${n(usual)}.`,
  dense: (share: number, things: number, most: number) => `Hay ${things} elementos muy juntos: ocupan el ${percent(share)} de esa zona, y lo recomendado es hasta el ${percent(most)}.`,
  tooMuchAir: (spare: number, side: string, gap: number) => `Sobra el ${percent(spare)} del lienzo: hay ${n(gap)} px vacíos ${side}.`,
  hole: (share: number, route: string) => `Hay un vacío que ocupa el ${percent(share)} del dibujo y separa los extremos de la flecha «${route}».`,
  tilted: (off: number, heaviest: readonly string[]) => `El peso del dibujo se va hacia un lado: el ${percent(off)} de la distancia a una esquina. Lo que más pesa: ${list(heaviest)}.`,
};
