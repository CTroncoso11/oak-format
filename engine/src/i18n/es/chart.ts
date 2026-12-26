export const chartEs = {
  other: 'Otros',
  total: 'Total',
  accumulated: 'Acumulado',
  noData: 'No hay datos que mostrar',
  radarAxes: 'El radar necesita 3 ejes o más',
  ofFirst: (percent: string) => `${percent} del inicio`,
  lost: (amount: string, percent: string) => `se pierden ${amount} (${percent})`,
  gained: (amount: string, percent: string) => `se suman ${amount} (${percent})`,
  dataWithValues: 'con data no van categories, series ni points',
  warnings: {
    'chart-unordered-axis': 'líneas y áreas piden un eje ordenado (número o fecha)',
    'chart-unknown-dataset': 'el dataset del gráfico no existe',
    'chart-radar-axes': 'el radar dibuja entre 3 y 8 ejes',
    'chart-funnel-series': 'el embudo dibuja solo la primera serie',
    'chart-negative-values': 'los valores negativos se dibujan como 0',
  },
};
