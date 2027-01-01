import { answeredMotion } from '@engine/player/motion-query';
import { OakError } from './errors.ts';
import { listen } from './gestures.ts';
import { parts } from './parts-module.ts';
import type { Host, Part } from './part.ts';
import type { PlayPart } from './play.ts';
import { messageOf, type Drawing, type Scenery } from './protocol.ts';
import { HELD, LESS_MOTION, rootToHost } from './scope-css.ts';
import { draw } from './service.ts';
import { addStyles, dress, ownStyles } from './styles.ts';
import { TEXTS, langOf } from './texts.ts';
import type { MountOptions, OakMotion, OakPlaces, OakViewer } from './types.ts';
import { fitted, limited, zoomedAt, type Place, type Size } from './view-box.ts';
import { VIEWER_CSS } from './viewer-css.ts';

const ZOOM_STEP = 1.3;
const KEY_STEP = 48;
const RESTING: Place = { x: 0, y: 0, scale: 1 };

const ICONS = {
  zoomIn: 'M8 3v10M3 8h10',
  zoomOut: 'M3 8h10',
  fit: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
  play: 'M5 3.2v9.6L12.5 8z',
  stop: 'M4 4h8v8H4z',
} as const;

const ARROWS: Readonly<Record<string, readonly [dx: number, dy: number]>> = {
  ArrowLeft: [KEY_STEP, 0],
  ArrowRight: [-KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = ''): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  return made;
}

function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** Nodes of a piece of markup that the drawing side already checked, with its styles set by script. */
function nodesOf(markup: string, type: 'image/svg+xml' | 'text/html'): Node[] {
  const parsed = new DOMParser().parseFromString(markup, type);
  if (parsed.querySelector('parsererror')) throw new Error('The drawing is not valid XML.');
  const nodes = type === 'text/html' ? [...parsed.body.childNodes] : [parsed.documentElement];
  const box = document.createDocumentFragment();
  box.append(...nodes.map((node) => document.importNode(node, true)));
  ownStyles(box);
  return [...box.childNodes];
}

/** What the drawing on the screen was made from: the last text is another one if it cannot be drawn. */
interface Source {
  text: string;
  near: OakPlaces | undefined;
  scenery: Scenery;
}

type PartName = 'play' | 'body';

/** Shows .oak text inside a shadow root, so the styles of the page and of the drawing do not touch each other. */
export class Viewer implements OakViewer {
  private readonly texts: (typeof TEXTS)['es'];
  private readonly live: boolean;
  private readonly end = new AbortController();
  private readonly view = element('div', 'oak-view');
  private readonly header = element('div', 'oak-header');
  private readonly frame = element('div', 'oak-frame');
  private readonly stage = element('div', 'oak-stage');
  private readonly room = element('div', 'oak-size');
  private readonly canvas = element('div', 'oak-canvas');
  private readonly legend = element('div', 'oak-legend');
  private readonly problems = element('div', 'oak-problems');
  private readonly player: HTMLButtonElement;
  private readonly watcher?: ResizeObserver;
  private readonly lessMotion = typeof matchMedia === 'undefined' ? undefined : matchMedia(LESS_MOTION);

  private text = '';
  /** Where the boxes were when this text came. It stays while the text does, so that a tap or a theme moves nothing. */
  private near: OakPlaces | undefined;
  private scenery: Scenery;
  /** An animation that plays once has reached its end, and its last picture stays. */
  private hasEnded = false;
  private drawing: Drawing | undefined;
  private source: Source | undefined;
  private place = RESTING;
  private isFitted = true;
  private turn = 0;
  private busy: Promise<unknown> | undefined;
  private shown: Promise<void> = Promise.resolve();

  /** What only some files need, by its name, from when it is asked for. */
  private readonly loading = new Map<PartName, Promise<Part>>();
  private readonly ready: { play?: PlayPart; body?: Part } = {};
  private readonly partStyles: string[] = [];

  private readonly options: MountOptions;

  constructor(
    private readonly root: ShadowRoot,
    options: MountOptions,
  ) {
    this.options = { ...options, background: options.background ?? 'solid' };
    this.near = options.near;
    this.texts = TEXTS[langOf(options.lang)];
    this.live = options.interactive !== false;
    this.scenery = options.animated ? { motion: {} } : {};
    this.player = this.button('play', () => (this.scenery.motion && !this.hasEnded ? this.stop() : this.play(this.scenery.motion?.preset)));
    this.player.hidden = true;
    this.problems.setAttribute('role', 'alert');
    this.problems.hidden = true;
    this.canvas.hidden = true;
    this.stage.append(this.room, this.canvas);
    this.frame.append(this.stage);
    this.view.append(this.problems, this.header, this.frame, this.legend);
    if (this.live) this.makeLive();
    for (const name of ['animationstart', 'animationend', 'animationcancel']) this.canvas.addEventListener(name, () => this.follow(), { signal: this.end.signal });
    this.lessMotion?.addEventListener('change', () => this.offerPlayer(), { signal: this.end.signal });
    root.replaceChildren(this.view);
    dress(root, [VIEWER_CSS], []);
    if (typeof ResizeObserver !== 'undefined') {
      this.watcher = new ResizeObserver(() => (this.isFitted ? this.fit() : this.move(this.place)));
      this.watcher.observe(this.stage);
    }
  }

  update(text: string): Promise<void> {
    if (text !== this.text || !this.drawing) {
      this.text = text;
      if (this.drawing && this.options.steady !== false) this.near = this.drawing.places;
      this.forget();
      this.redraw();
    }
    return this.shown;
  }

  showPage(page?: string): Promise<void> {
    if (page === this.options.page) return this.shown;
    this.options.page = page;
    this.near = undefined;
    if (this.text === '') return this.shown;
    this.isFitted = true;
    this.forget();
    this.redraw();
    return this.shown;
  }

  fit(): void {
    if (!this.drawing) return;
    this.isFitted = true;
    this.apply(fitted(this.stageSize(), this.drawing));
  }

  zoomTo(scale: number): void {
    if (!Number.isFinite(scale)) return;
    const { width, height } = this.stageSize();
    this.move(zoomedAt(this.place, scale, width / 2, height / 2));
  }

  play(preset?: OakMotion): void {
    this.go({ ...this.momentNow(), motion: preset ? { preset } : {} });
  }

  stop(): void {
    if (this.scenery.motion || this.scenery.program) this.go(this.momentNow());
  }

  playScenario(id?: string): void {
    void this.shown.then(() => this.loading.get('play')).then(() => this.ready.play?.scenario(id), () => undefined);
  }

  destroy(): void {
    this.turn++;
    this.end.abort();
    this.watcher?.disconnect();
    for (const part of Object.values(this.ready)) part.destroy();
    this.root.replaceChildren();
  }

  /** What a person did in the drawing of before says nothing of the next one. */
  private forget(): void {
    this.scenery = this.scenery.motion ? { motion: this.scenery.motion } : {};
    this.ready.play?.forget();
  }

  /** Shows the same text in another way. */
  private go(scenery: Scenery): Promise<void> {
    this.scenery = scenery;
    this.redraw();
    return this.shown;
  }

  private momentNow(): Pick<Scenery, 'moment'> {
    const { moment } = this.scenery;
    return moment === undefined ? {} : { moment };
  }

  private host(): Host {
    return {
      root: this.root,
      view: this.view,
      frame: this.frame,
      canvas: this.canvas,
      stage: this.stage,
      options: this.options,
      lang: langOf(this.options.lang),
      signal: this.end.signal,
      isCalm: () => this.lessMotion?.matches === true,
      go: (scenery) => this.go(scenery),
      ended: (on) => this.setEnded(on),
    };
  }

  private makeLive(): void {
    const { stage, texts } = this;
    const hint = element('span', 'oak-hint');
    hint.id = 'oak-hint';
    hint.textContent = texts.keys;
    stage.classList.add('is-live');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-describedby', hint.id);
    this.frame.append(hint);
    if (this.options.controls !== false) {
      const bar = element('div', 'oak-bar');
      bar.append(
        this.player,
        this.button('zoomOut', () => this.zoomTo(this.place.scale / ZOOM_STEP)),
        this.button('zoomIn', () => this.zoomTo(this.place.scale * ZOOM_STEP)),
        this.button('fit', () => this.fit()),
      );
      this.frame.append(bar);
    }
    listen(
      stage,
      {
        pan: (dx, dy) => this.pan(dx, dy),
        zoom: (factor, x, y) => this.move(zoomedAt(this.place, this.place.scale * factor, x, y)),
        takesFinger: () => stage.classList.contains('is-zoomed'),
        moving: (on) => stage.classList.toggle('is-moving', on),
        key: (name) => this.key(name),
      },
      this.end.signal,
    );
  }

  private button(name: keyof typeof ICONS, action: () => void): HTMLButtonElement {
    const made = element('button');
    made.type = 'button';
    this.label(made, name);
    made.addEventListener('click', action, { signal: this.end.signal });
    return made;
  }

  private label(button: HTMLButtonElement, name: keyof typeof ICONS): void {
    button.title = this.texts[name];
    button.setAttribute('aria-label', this.texts[name]);
    button.replaceChildren(icon(name));
  }

  private key(name: string): boolean {
    const arrow = ARROWS[name];
    if (arrow) this.pan(...arrow);
    else if (name === '+' || name === '=') this.zoomTo(this.place.scale * ZOOM_STEP);
    else if (name === '-') this.zoomTo(this.place.scale / ZOOM_STEP);
    else if (name === '0') this.fit();
    else return false;
    return true;
  }

  private pan(dx: number, dy: number): void {
    this.move({ ...this.place, x: this.place.x + dx, y: this.place.y + dy });
  }

  private stageSize(): Size {
    return { width: this.stage.clientWidth, height: this.stage.clientHeight };
  }

  private move(place: Place): void {
    if (!this.drawing) return;
    this.isFitted = false;
    this.apply(limited(place, this.stageSize(), this.drawing));
  }

  private apply(place: Place): void {
    this.place = place;
    this.canvas.style.transform = `translate(${place.x}px, ${place.y}px) scale(${place.scale})`;
    const whole = this.drawing ? fitted(this.stageSize(), this.drawing).scale : 1;
    this.stage.classList.toggle('is-zoomed', place.scale > whole * 1.01);
  }

  /** The drawing that stays under a wrong text still plays and stops. */
  private async redrawShown(turn: number): Promise<void> {
    const { scenery, source } = this;
    if (!source || source.scenery === scenery) return;
    const drawing = await draw(source.text, { ...this.options, page: this.drawing?.page, near: source.near }, scenery);
    if (turn === this.turn) this.show(drawing, { ...source, scenery });
  }

  /** Only the last text matters: while one is being drawn, the ones that follow replace each other. */
  private redraw(): void {
    const turn = ++this.turn;
    this.view.setAttribute('aria-busy', 'true');
    const drawn = (this.busy ?? Promise.resolve()).then(() => (turn === this.turn ? draw(this.text, { ...this.options, near: this.near }, this.scenery) : undefined));
    this.busy = drawn.catch(() => undefined);
    this.shown = drawn
      .then((drawing) => {
        if (turn !== this.turn) return this.end.signal.aborted ? undefined : this.shown;
        if (drawing) this.show(drawing, { text: this.text, near: this.near, scenery: this.scenery });
        return undefined;
      })
      .catch(async (reason: unknown) => {
        if (turn === this.turn) await this.redrawShown(turn).catch(() => undefined);
        if (turn !== this.turn) return this.end.signal.aborted ? undefined : this.shown;
        const error = reason instanceof OakError ? reason : new OakError([], messageOf(reason));
        this.fail(error);
        throw error;
      });
    this.shown.catch(() => undefined);
  }

  private show(drawing: Drawing, source: Source): void {
    const [svg] = nodesOf(drawing.svg, 'image/svg+xml');
    if (!(svg instanceof SVGSVGElement)) return;
    const [, ...own] = [...svg.querySelectorAll('style')].map((style) => {
      style.remove();
      return style.textContent;
    });
    const isHeld = source.scenery.program !== undefined && this.lessMotion?.matches === true;
    svg.toggleAttribute(HELD, isHeld);
    const name = drawing.title || this.texts.diagram;
    svg.setAttribute('role', 'graphics-document document');
    svg.setAttribute('aria-label', name);
    if (this.live) this.stage.setAttribute('aria-label', name);

    const isTurn = this.drawing !== undefined && this.drawing.page !== drawing.page && this.source?.text === source.text;
    this.drawing = drawing;
    this.source = source;
    this.view.className = ['oak-view', ...drawing.classes, svg.querySelector('.oak-bg') ? 'is-solid' : ''].join(' ').trim();
    this.header.replaceChildren(...nodesOf(drawing.header, 'text/html'));
    this.legend.replaceChildren(...nodesOf(drawing.legend, 'text/html'));
    for (const sample of this.legend.querySelectorAll('svg')) sample.setAttribute('aria-hidden', 'true');
    this.header.hidden = drawing.header === '';
    this.legend.hidden = drawing.legend === '';
    this.ready.play?.leave();
    this.canvas.replaceChildren(svg);
    this.canvas.hidden = false;
    this.canvas.style.width = `${drawing.width}px`;
    this.canvas.style.height = `${drawing.height}px`;
    this.room.style.maxWidth = `${drawing.width}px`;
    this.room.style.aspectRatio = `${drawing.width} / ${drawing.height}`;
    this.problems.hidden = true;
    this.frame.hidden = false;
    this.offerPlayer();
    this.label(this.player, source.scenery.motion ? 'stop' : 'play');
    dress(this.root, [drawing.css, VIEWER_CSS, ...this.partStyles], own.map(rootToHost).map((css) => (isHeld ? answeredMotion(css, true) : css)));
    this.view.removeAttribute('aria-busy');
    if (this.isFitted) this.fit();
    else this.move(this.place);
    this.hasEnded = false;
    this.canvas.classList.remove('is-turning');
    if (isTurn) this.turnPage(svg, drawing);
    this.useParts(svg, drawing, source.scenery);
  }

  /** Brings the new page as the file says. Without it, or for who asks for less motion, the page is there at once. */
  private turnPage(svg: SVGSVGElement, { turn }: Drawing): void {
    if (!turn || this.lessMotion?.matches === true) return;
    const played = turn.tracks.map(({ property, frames }) => svg.animate(frames.map(({ value, ...frame }) => ({ ...frame, [property]: value })), { duration: turn.durationMs }).finished);
    this.canvas.classList.add('is-turning');
    void Promise.allSettled(played).then(() => svg.isConnected && this.canvas.classList.remove('is-turning'));
  }

  /** Each part comes with the first drawing that needs it, and from then on it sees them all. */
  private useParts(svg: SVGSVGElement, drawing: Drawing, scenery: Scenery): void {
    if (!this.live) return;
    const needed = { play: drawing.play !== undefined, body: drawing.bodies !== undefined };
    for (const name of ['play', 'body'] as const) {
      const part = this.ready[name];
      if (part) part.shown(svg, drawing, scenery);
      else if (needed[name] && !this.loading.has(name)) this.load(name);
    }
  }

  private load(name: PartName): void {
    const made = name === 'play' ? parts.play().then(({ createPlay }) => (this.ready.play = createPlay(this.host()))) : parts.body().then(({ createBodies }) => (this.ready.body = createBodies(this.host())));
    this.loading.set(name, made);
    made.then(
      (part) => {
        if (this.end.signal.aborted) return part.destroy();
        this.partStyles.push(part.css);
        addStyles(this.root, part.css);
        const svg = this.canvas.firstElementChild;
        if (this.drawing && this.source && svg instanceof SVGSVGElement) part.shown(svg, this.drawing, this.source.scenery);
      },
      () => {
        this.loading.delete(name);
        if (!this.end.signal.aborted) this.fail(new OakError([], this.texts.notLoaded));
      },
    );
  }

  /** For people who ask for less motion nothing moves, so there is nothing to play or stop. */
  private offerPlayer(): void {
    this.player.hidden = !this.drawing?.animates || this.lessMotion?.matches === true;
  }

  /** Offers to play again when everything has stopped. What always moves has no end, and what was hidden starts again when it is seen. */
  private follow(): void {
    const isMoving = this.canvas.getAnimations({ subtree: true }).some(({ playState }) => playState === 'running');
    if (!this.scenery.motion || this.ready.play?.drives || isMoving !== this.hasEnded) return;
    this.setEnded(!isMoving);
  }

  private setEnded(on: boolean): void {
    this.hasEnded = on;
    this.label(this.player, on ? 'play' : 'stop');
  }

  /** Says what is wrong above the last good drawing, if there is one. */
  fail(error: unknown): void {
    const title = element('div', 'oak-problems-title');
    title.textContent = this.texts.failed;
    this.problems.replaceChildren(title);
    const errors = error instanceof OakError ? error.errors : [];
    const lines = errors.length > 0 ? errors.map(this.texts.problem) : [messageOf(error)];
    const list = element('ul');
    list.append(
      ...lines.map((line) => {
        const item = element('li');
        item.textContent = line;
        return item;
      }),
    );
    this.problems.append(list);
    this.problems.hidden = false;
    this.frame.hidden = !this.drawing;
    this.view.removeAttribute('aria-busy');
  }
}
