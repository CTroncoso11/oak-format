/** Un número corto, como lo lee una persona. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const seconds = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${Math.round(ms / 100) / 10} s`);
const percent = (v: number): string => `${Math.round(v * 100)} %`;

export const visualLintMotionEs = {
  packetOnNode: (packet: string, node: string, lasts: number, share: number) => `El paquete «${packet}» pasa por detrás de «${node}», que no está en su camino, durante ${seconds(lasts)}: queda tapado hasta un ${percent(share)}.`,
  packetsMeet: (top: string, under: string, lasts: number, share: number) => `El paquete «${top}» tapa a «${under}» durante ${seconds(lasts)}: hasta un ${percent(share)}.`,
  tooBrief: (text: string, shown: number, needed: number) => `El texto «${text}» se ve ${seconds(shown)}, y leerlo toma cerca de ${seconds(needed)}.`,
  tooFast: (packet: string, lasts: number, least: number) => `El paquete «${packet}» hace su camino en ${seconds(lasts)}: para seguirlo con la vista necesita al menos ${seconds(least)}.`,
  packetHidden: (packet: string, by: readonly string[], lasts: number) => `El paquete «${packet}» no se ve bien durante ${seconds(lasts)}: lo tapa ${by.join(', ')}.`,
  boxOf: (name: string) => `la caja «${name}»`,
  labelOf: (name: string) => `el texto «${name}»`,
  cardOf: (name: string) => `la tarjeta «${name}»`,
  packetSmall: (packet: string, shown: number, least: number) => `El paquete «${packet}» se ve de ${n(shown)} px y necesita ${n(least)}.`,
  packetPale: (packet: string, ratio: number, least: number) => `El paquete «${packet}» casi no se distingue del fondo: su contraste es ${n(ratio)} y necesita ${n(least)}.`,
  noAnswer: (expected: string) => `El caso espera la respuesta «${expected}» y ningún paquete vuelve a quien hizo la petición.`,
  tooEarly: (then: string, first: string, by: number, kind: 'then' | 'answer' | 'message') =>
    kind === 'answer' ? `La respuesta «${then}» sale ${seconds(by)} antes de que llegue la petición «${first}».` : kind === 'message' ? `«${then}» sale ${seconds(by)} antes de que llegue «${first}», y en el archivo va después.` : `«${then}» empieza ${seconds(by)} antes de que termine «${first}».`,
  noPause: (lasts: number | undefined) => `${lasts === undefined ? 'El movimiento no termina nunca' : `El movimiento dura ${seconds(lasts)}`} y no hay cómo detenerlo.`,
  flashes: (name: string, count: number, isRed: boolean) => `«${name}» da ${count} destellos${isRed ? ' rojos' : ''} en un segundo. Con más de 3 hay que revisar que no sea un riesgo para quien tiene epilepsia.`,
  motionBudget: 'Hay demasiados paquetes a la vez para revisar todos sus cruces.',
  motionColour: 'Hay un color que cambia muy rápido y no se pudo leer.',
};
