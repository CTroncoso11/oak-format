import { withOwnIcons, withOwnSymbols } from '../model/icons/own-svg.js';
import { readDiagram } from '../read-diagram.js';
import { withSceneFrame } from '../scene/frame.js';
import type { DiagramSpec, DiagramSpecInput, RenderedDiagram } from '../types.js';
import { renderArch } from './arch.js';
import { renderFlow } from './flow.js';
import { renderChart } from './chart.js';
import { isBlankChart } from './chart-data.js';
import { renderClass } from './class.js';
import { renderEr } from './er.js';
import { renderGantt } from './gantt.js';
import { renderGitGraph } from './gitgraph.js';
import { renderMindmap } from './mindmap.js';
import { renderSankey } from './sankey.js';
import { namesParticipants, renderSequence } from './sequence.js';
import { renderState } from './state.js';
import { renderTopic } from './topic.js';
import { renderWireframe } from './wireframe.js';
import { checkOverlay, withOverlay } from './overlay.js';
import { drawIn } from './lang.js';
import { applyStack } from './stack.js';
import { beforeDraw, withFrames } from './frames.js';
import { withLinesFrame } from './lines-frame.js';
import { withDress } from './dress.js';
import { withPage } from './page-look.js';
import { withPalette } from './palette.js';
import { withSharedDefs } from './svg-defs.js';
import { rustReady } from './rust-module.js';
import type { Places } from './graph.js';

export { commentAnchors, diagramIds, renderShapes, type CommentAnchor } from './overlay.js';

export function parseDiagram(input: DiagramSpecInput | unknown): DiagramSpec {
  return readDiagram(input).spec;
}

/** What is drawn for the hand and not for who looks: the triangles that fold the open sections of a Gantt. */
const EDITOR_ONLY = /<path class="g-fold"[^>]*\/>/g;
const ROUTE_META = /<metadata class="oak-(?:route|arrows)">[^<]*<\/metadata>/g;

/** The mark that lets the theme (assets/theme.css) read a file with a `format` in another way, and its definitions once each. */
const withFormat = (svg: string, format: number | undefined): string => (format === undefined ? svg : withSharedDefs(svg).replace(/ data-oak="\w+"/, (kind) => `${kind} data-format="${format}"`));

const BLANK_SIZE = { width: 600, height: 120 };

/** Nothing to draw and nothing that names a piece: a connection between pieces that are not there is a mistake, and its drawing says so. */
const isBlank = (spec: DiagramSpec): boolean => {
  switch (spec.type) {
    case 'flow':
      return spec.nodes.length === 0 && spec.edges.length === 0 && !spec.lanes?.some(({ nodes }) => nodes.length > 0);
    case 'architecture':
      return spec.nodes.length === 0 && spec.zones.length === 0 && spec.edges.length === 0;
    case 'gantt':
      return spec.sections.length === 0;
    case 'sequence':
      return spec.participants.length === 0 && !namesParticipants(spec.steps);
    case 'er':
      return spec.entities.length === 0 && spec.relations.length === 0;
    case 'class':
      return spec.classes.length === 0 && spec.relations.length === 0 && !spec.namespaces?.some(({ classes }) => classes.length > 0);
    case 'state':
      return spec.states.length === 0 && spec.transitions.length === 0;
    case 'gitgraph':
      return spec.actions.length === 0;
    case 'chart':
      return isBlankChart(spec);
    case 'wireframe':
      return spec.screens.length === 0;
    case 'sankey':
      return !spec.data && spec.nodes.length === 0 && spec.links.length === 0;
    case 'mindmap':
    case 'topic':
      return false;
  }
};

function blankDiagram(spec: DiagramSpec): RenderedDiagram {
  const { width, height } = BLANK_SIZE;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-oak="${spec.type}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet"></svg>`;
  return { svg, width, height, legend: '' };
}

async function renderKind(spec: DiagramSpec, near?: Places): Promise<RenderedDiagram> {
  if (isBlank(spec)) return blankDiagram(spec);
  switch (spec.type) {
    case 'flow':
      return renderFlow(spec, near);
    case 'architecture':
      return renderArch(spec, near);
    case 'gantt':
      return renderGantt(spec);
    case 'sequence':
      return renderSequence(spec);
    case 'er':
      return renderEr(spec, near);
    case 'class':
      return renderClass(spec, near);
    case 'state':
      return renderState(spec, near);
    case 'mindmap':
      return renderMindmap(spec);
    case 'gitgraph':
      return renderGitGraph(spec);
    case 'chart':
      return renderChart(spec);
    case 'wireframe':
      return renderWireframe(spec);
    case 'sankey':
      return renderSankey(spec);
    case 'topic':
      return renderTopic(spec);
  }
}

/** The diagrams whose lines get a last look; in the others only the free arrows do. */
const HAS_LINES: ReadonlySet<DiagramSpec['type']> = new Set(['flow', 'architecture', 'er', 'class', 'state']);

/** What `renderDiagram` can do in more than one way. */
export interface RenderOptions {
  editor?: boolean;
  /** The `places` of an earlier drawing of the same diagram: the boxes stay as near to them as they can. */
  near?: Places | undefined;
}

/** The drawing that who looks sees, from one made for the editor: the same letters that `renderDiagram` gives without `editor`. */
export const withoutEditor = <T extends { svg: string }>(drawn: T): T => ({ ...drawn, svg: drawn.svg.replace(EDITOR_ONLY, '').replace(ROUTE_META, '') });

/** `editor: true` keeps what the live editor needs: the routing metadata, to re-route edges while dragging, and what is drawn for the hand. */
export async function renderDiagram(spec: DiagramSpec, opts: RenderOptions = {}): Promise<RenderedDiagram> {
  checkOverlay(spec);
  const drawn = withOwnIcons(spec);
  if (HAS_LINES.has(spec.type) || spec.shapes?.some(({ kind }) => kind === 'arrow')) await rustReady();
  const laid = await drawIn(spec.lang, () => renderKind(beforeDraw(drawn), opts.near));
  const kind = opts.editor ? laid : { ...laid, svg: laid.svg.replace(EDITOR_ONLY, '') };
  const placed = withFrames(drawn, withOverlay(drawn, withLinesFrame(kind)));
  const whole = withDress({ ...placed, svg: withOwnSymbols(withFormat(applyStack(spec, placed.svg), spec.format), spec.icons) }, spec.pieceLooks, spec.pageLook);
  const framed = withSceneFrame(spec, whole);
  const painted = spec.palette ? { ...framed, svg: withPalette(framed.svg, spec.palette) } : framed;
  const out = withPage(painted, spec.pageLook);
  return opts.editor ? out : { ...out, svg: out.svg.replace(ROUTE_META, '') };
}
