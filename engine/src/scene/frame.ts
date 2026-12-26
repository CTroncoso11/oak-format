import { reframe, viewBoxOf } from '../svg.js';
import type { DiagramSpec, RenderedDiagram } from '../types.js';
import { compileScene } from './compile.js';
import { readScene } from './read.js';
import { sceneSourceOf } from './source.js';
import { presetIn } from './timing.js';

/** The drawing in the frame that holds everything that moves in it, the same for the still image and for the animated ones. The same object for a diagram without a scene. */
export function withSceneFrame(spec: DiagramSpec, drawn: RenderedDiagram): RenderedDiagram {
  const source = sceneSourceOf(spec);
  if (!source) return drawn;
  // The actions run in the presets with steps; the frame does not depend on which one is asked when it is exported.
  const { bounds } = compileScene(readScene(drawn.svg, source, presetIn(source.animate) && 'scene'));
  const frame = viewBoxOf(drawn.svg);
  if (!frame || (bounds.x === frame.x && bounds.y === frame.y && bounds.width === frame.width && bounds.height === frame.height)) return drawn;
  return { ...drawn, svg: reframe(drawn.svg, bounds), width: bounds.width, height: bounds.height };
}
