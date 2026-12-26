import { isObject } from '../../model/model.js';
import { between, chartContent, chartShapeBox, inDiagramLang, planChart } from '../../render/chart-shape.js';
import type { ContentMaker } from './makers.js';
import type { ContentSource, DataState } from './types.js';

export type ChartSource = ContentSource & Required<Pick<ContentSource, 'between'>>;

export const chartMaker = ((diagram): ChartSource[] =>
  (Array.isArray(diagram.shapes) ? diagram.shapes.filter(isObject) : []).flatMap((shape): ChartSource[] => {
    if (shape.kind !== 'chart' || typeof shape.id !== 'string') return [];
    const plan = inDiagramLang(diagram, () => planChart(diagram, shape));
    const from = plan.shape.data?.from;
    if (!plan.moves || from === undefined) return [];
    const box = chartShapeBox(shape);
    const specAt = (state: DataState): ReturnType<typeof plan.resolve> => plan.resolve(state.rows(from)?.set ?? plan.set);
    return [
      {
        piece: shape.id,
        slot: 'chart',
        reads: { data: [from] },
        draw: (state) => inDiagramLang(diagram, () => chartContent(plan.shape, specAt(state), box)),
        between: (a, b, share) =>
          inDiagramLang(diagram, () => {
            const to = specAt(b);
            return chartContent(plan.shape, { ...to, spec: between(specAt(a).spec, to.spec, share) }, box);
          }),
      },
    ];
  })) satisfies ContentMaker;
