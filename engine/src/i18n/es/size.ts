const count = (n: number): string => Math.round(n).toLocaleString('es', { useGrouping: true });

export const sizeEs = {
  chart: (marks: number, max: number) => `Este gráfico dibuja ${count(marks)} valores y con más de ${count(max)} se pone muy lento. Muestra menos categorías o menos series.`,
  gantt: (marks: number, max: number) => `Este plan dibuja ${count(marks)} columnas y con más de ${count(max)} se pone muy lento. Divídelo en planes más cortos.`,
  ganttLoad: (marks: number, max: number) => `La carga por persona de este plan dibuja ${count(marks)} casillas y con más de ${count(max)} se pone muy lento. Quita workload o usa scale: month.`,
  wireframe: (height: number, max: number) => `Esta pantalla mide ${count(height)} px de alto y con más de ${count(max)} no se puede guardar como imagen. Usa un height más bajo.`,
};
