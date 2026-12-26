import { isObject } from '../model/model.js';
import type { MotionBox } from '../motion/types.js';
import { reframe, viewBoxOf } from '../svg.js';
import type { DiagramSpec, RenderedDiagram } from '../types.js';
import { compileScene } from './compile.js';
import { scenariosIn, tapsIn } from './content/given.js';
import { readScene } from './read.js';
import { compileScenario } from './scenario.js';
import { sceneSourceOf } from './source.js';
import type { SceneInput } from './types.js';
import { compileTap } from './tap.js';
import { presetIn } from './timing.js';

const joined = (a: MotionBox, b: MotionBox): MotionBox => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};

const sameBox = (a: MotionBox, b: MotionBox): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** More than the sides that the card of a packet can choose. */
const FRAMES_MAX = 12;

/** With more room a card may choose another side, which can need more: the frame is right when what plays in it asks for no more. */
function settled(roomIn: (frame: MotionBox) => MotionBox, first: MotionBox): MotionBox {
  let frame = first;
  for (let i = 0; i < FRAMES_MAX; i++) {
    const room = roomIn(frame);
    if (sameBox(room, frame)) break;
    frame = room;
  }
  return frame;
}

/** The drawing in the frame that holds everything that moves in it, the same for the still image and for the animated ones. The same object for a diagram without a scene. */
export function withSceneFrame(spec: DiagramSpec, drawn: RenderedDiagram): RenderedDiagram {
  const source = sceneSourceOf(spec);
  if (!source) return drawn;
  // The actions run in the presets with steps; the frame does not depend on which one is asked when it is exported.
  const input = readScene(drawn.svg, source, presetIn(source.animate) && 'scene');
  const diagram = isObject(spec) ? spec : {};
  const [taps, scenarios] = [tapsIn(diagram), scenariosIn(diagram)];
  const roomIn = (framed: SceneInput): MotionBox =>
    [compileScene(framed), ...taps.map((tap) => compileTap(tap, { input: framed })), ...scenarios.map((scenario) => compileScenario(scenario, framed))].reduce((whole, { bounds }) => joined(whole, bounds), framed.frame);
  const frame = viewBoxOf(drawn.svg);
  const bounds = settled((box) => roomIn({ ...input, frame: box }), input.frame);
  if (!frame || sameBox(bounds, frame)) return drawn;
  return { ...drawn, svg: reframe(drawn.svg, bounds), width: bounds.width, height: bounds.height };
}
