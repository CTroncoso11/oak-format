export type OakTheme = 'light' | 'dark' | 'print';
export type OakBackground = 'solid' | 'transparent';
export type OakLang = 'es' | 'en';
export type OakMotion = 'build' | 'walkthrough' | 'pulse' | 'scene';

/** One thing that is wrong in the text. Lines and columns start at 1. */
export interface OakProblem {
  line: number;
  column: number;
  /** The column after the last letter of what is wrong. */
  endColumn?: number;
  message: string;
}

export interface TextOptions {
  /** Language of the messages and of the words a drawing writes by itself. Default: the language of the page (`<html lang>`), else Spanish. A `lang` in the diagram wins for its words. */
  lang?: OakLang;
}

/** The content of a message: what a `body` of the file says. */
export interface OakBody {
  name: string;
  format: string;
  /** Its content type, when the file says it. */
  type?: string;
  title?: string;
  text: string;
}

/** A scenario that was seen until its end. */
export interface OakScenarioResult {
  id: string;
  title?: string;
  /** What the last packet said to who asked. */
  answer?: string;
  /** What the file says in `expect`. */
  expected?: string | number;
  /** Missing when the file expects nothing. */
  isAsExpected?: boolean;
}

/** Where the boxes of a drawing are, by id. */
export type OakPlaces = Readonly<Record<string, { x: number; y: number; width: number; height: number }>>;

export interface RenderOptions extends TextOptions {
  /** Default: `light`. */
  theme?: OakTheme;
  /** Default: solid in a viewer and with the dark and print themes, else transparent. */
  background?: OakBackground;
  /** Id of the page to show in a file with several pages. Default: the first one. */
  page?: string;
  /** Moves the drawing: with the preset of its `animate` block, or with running arrows if it has none. */
  animated?: boolean;
  /** The `places` of an earlier drawing of this diagram: the boxes stay as near to them as they can. */
  near?: OakPlaces;
}

export interface MountOptions extends RenderOptions {
  /** When the text changes, the boxes stay as near as they can to where they were. Default: true. */
  steady?: boolean;
  /** Shows the zoom and fit buttons. Default: true. */
  controls?: boolean;
  /** Lets people move and zoom the drawing. Default: true. Without it there are no buttons either. */
  interactive?: boolean;
  /** A person touched a piece with `on tap`: its id. */
  onTap?: (id: string) => void;
  /** A scenario reached its end. */
  onScenario?: (result: OakScenarioResult) => void;
  /** A person opened a body. */
  onBody?: (body: OakBody) => void;
}

/** What `<oak-diagram>` tells as events; each one has this in its `detail`. */
export interface OakElementEvents {
  'oak-tap': { id: string };
  'oak-scenario': OakScenarioResult;
  'oak-body': OakBody;
}

export interface RunOptions extends MountOptions {
  /** Which elements hold .oak text. Default: `pre.oak, pre > code.language-oak`. */
  selector?: string;
}

export interface ParseResult {
  /** The diagram as a plain object, the same one `stringify` takes. */
  data: unknown;
  errors: OakProblem[];
}

export interface PaintResult {
  /** Size of the drawing in CSS pixels. */
  width: number;
  height: number;
  warnings: string[];
}

export interface RenderResult extends PaintResult {
  /** A standalone SVG, with its styles inside. */
  svg: string;
  /** Where the boxes are, to give them as `near` to the next drawing. Empty in the diagrams that always have the same order, as a sequence. */
  places: OakPlaces;
}

export interface OakViewer {
  /** Shows another text. Resolves when it is drawn; rejects with OakError if it cannot be, and the element shows why. */
  update(text: string): Promise<void>;
  /** Shows another page of the text, by its id, with the transition that the file asks for; without one, the first page. */
  showPage(page?: string): Promise<void>;
  /** Shows the whole drawing, never larger than its own size. */
  fit(): void;
  /** Zooms on the centre; 1 is the drawing's own size. */
  zoomTo(scale: number): void;
  /** Starts the animation: the given preset, else the one of the file, else running arrows. */
  play(preset?: OakMotion): void;
  stop(): void;
  /** Plays a scenario of the file, by its id. Without one, all of them in a row. */
  playScenario(id?: string): void;
  destroy(): void;
}
