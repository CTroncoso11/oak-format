import type { chartEs } from '../es/chart.js';

export const chartEn: typeof chartEs = {
  other: 'Other',
  total: 'Total',
  accumulated: 'Running total',
  noData: 'There is no data to show',
  radarAxes: 'A radar needs 3 axes or more',
  ofFirst: (percent: string) => `${percent} of the start`,
  lost: (amount: string, percent: string) => `${amount} lost (${percent})`,
  gained: (amount: string, percent: string) => `${amount} added (${percent})`,
  dataWithValues: 'with data there are no categories, series or points',
  warnings: {
    'chart-unordered-axis': 'lines and areas need an ordered axis (number or date)',
    'chart-unknown-dataset': 'the dataset of the chart does not exist',
    'chart-radar-axes': 'a radar draws 3 to 8 axes',
    'chart-funnel-series': 'a funnel draws the first series only',
    'chart-negative-values': 'negative values are drawn as 0',
  },
};
