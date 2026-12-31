import type { sizeEs } from '../es/size.js';

const count = (n: number): string => Math.round(n).toLocaleString('en');

export const sizeEn: typeof sizeEs = {
  chart: (marks, max) => `This chart draws ${count(marks)} values, and over ${count(max)} it gets very slow. Show fewer categories or fewer series.`,
  gantt: (marks, max) => `This plan draws ${count(marks)} columns, and over ${count(max)} it gets very slow. Split it into shorter plans.`,
  ganttLoad: (marks, max) => `The load per person of this plan draws ${count(marks)} cells, and over ${count(max)} it gets very slow. Remove workload or use scale: month.`,
  wireframe: (height, max) => `This screen is ${count(height)} px high, and over ${count(max)} it cannot be saved as an image. Use a lower height.`,
};
