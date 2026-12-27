import type { analysisEs } from '../es/analysis.js';

export const analysisEn: typeof analysisEs = {
  halfQuoted: (hex: string) => `This color has only one of its quotes: "${hex}".`,
};
