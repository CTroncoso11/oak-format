export const tenths = (v: number): number => Math.round(v * 10) / 10;
export const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;
/** The next even number, so that its half is whole. */
export const evenUp = (v: number): number => Math.ceil(v / 2) * 2;
/** The decimals that a number has, up to 6. */
export function decimalsOf(n: number): number {
  for (let d = 0; d < 6; d++) {
    const scaled = n * 10 ** d;
    if (Math.abs(Math.round(scaled) - scaled) < 1e-7 * Math.max(1, Math.abs(scaled))) return d;
  }
  return 6;
}
