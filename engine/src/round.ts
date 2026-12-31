export const tenths = (v: number): number => Math.round(v * 10) / 10;
export const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;
/** The next even number, so that its half is whole. */
export const evenUp = (v: number): number => Math.ceil(v / 2) * 2;
