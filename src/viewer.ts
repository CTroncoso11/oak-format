import { OakError } from './errors.ts';
import { listen } from './gestures.ts';
import { messageOf, type Drawing, type Motion } from './protocol.ts';
import { LESS_MOTION, rootToHost } from './scope-css.ts';
import { draw } from './service.ts';
import { dress, ownStyles } from './styles.ts';
import { TEXTS, langOf } from './texts.ts';
import type { MountOptions, OakMotion, OakViewer } from './types.ts';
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
  motion: Motion | undefined;
}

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
  private motion: Motion | undefined;
  /** An animation that plays once has reached its end, and its last picture stays. */
  private hasEnded = false;
  private drawing: Drawing | undefined;
  private source: Source | undefined;
  private place = RESTING;
  private isFitted = true;
  private turn = 0;
  private busy: Promise<unknown> | undefined;
  private shown: Promise<void> = Promise.resolve();

  private readonly options: MountOptions;

  constructor(
    private readonly root: ShadowRoot,
    options: MountOptions,
  ) {
    this.options = { ...options, background: options.background ?? 'solid' };
    this.texts = TEXTS[langOf(options.lang)];
    this.live = options.interactive !== false;
    this.motion = options.animated ? {} : undefined;
    this.player = this.button('play', () => (this.motion && !this.hasEnded ? this.stop() : this.play(this.motion?.preset)));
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
      this.redraw();
    }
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
    this.motion = preset ? { preset } : {};
    this.redraw();
  }

  stop(): void {
    if (!this.motion) return;
    this.motion = undefined;
    this.redraw();
  }

  destroy(): void {
    this.turn++;
    this.end.abort();
    this.watcher?.disconnect();
    this.root.replaceChildren();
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
    const { motion, source } = this;
    if (!source || source.motion === motion) return;
    const drawing = await draw(source.text, this.options, motion);
    if (turn === this.turn) this.show(drawing, { ...source, motion });
  }

  /** Only the last text matters: while one is being drawn, the ones that follow replace each other. */
  private redraw(): void {
    const turn = ++this.turn;
    this.view.setAttribute('aria-busy', 'true');
    const drawn = (this.busy ?? Promise.resolve()).then(() => (turn === this.turn ? draw(this.text, this.options, this.motion) : undefined));
    this.busy = drawn.catch(() => undefined);
    this.shown = drawn
      .then((drawing) => {
        if (turn !== this.turn) return this.end.signal.aborted ? undefined : this.shown;
        if (drawing) this.show(drawing, { text: this.text, motion: this.motion });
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
    const name = drawing.title || this.texts.diagram;
    svg.setAttribute('role', 'graphics-document document');
    svg.setAttribute('aria-label', name);
    if (this.live) this.stage.setAttribute('aria-label', name);

    this.drawing = drawing;
    this.source = source;
    this.view.className = ['oak-view', ...drawing.classes, svg.querySelector('.oak-bg') ? 'is-solid' : ''].join(' ').trim();
    this.header.replaceChildren(...nodesOf(drawing.header, 'text/html'));
    this.legend.replaceChildren(...nodesOf(drawing.legend, 'text/html'));
    for (const sample of this.legend.querySelectorAll('svg')) sample.setAttribute('aria-hidden', 'true');
    this.header.hidden = drawing.header === '';
    this.legend.hidden = drawing.legend === '';
    this.canvas.replaceChildren(svg);
    this.canvas.hidden = false;
    this.canvas.style.width = `${drawing.width}px`;
    this.canvas.style.height = `${drawing.height}px`;
    this.room.style.maxWidth = `${drawing.width}px`;
    this.room.style.aspectRatio = `${drawing.width} / ${drawing.height}`;
    this.problems.hidden = true;
    this.frame.hidden = false;
    this.offerPlayer();
    this.label(this.player, this.motion ? 'stop' : 'play');
    dress(this.root, [drawing.css, VIEWER_CSS], own.map(rootToHost));
    this.view.removeAttribute('aria-busy');
    if (this.isFitted) this.fit();
    else this.move(this.place);
    this.hasEnded = false;
  }

  /** For people who ask for less motion nothing moves, so there is nothing to play or stop. */
  private offerPlayer(): void {
    this.player.hidden = !this.drawing?.animates || this.lessMotion?.matches === true;
  }

  /** Offers to play again when everything has stopped. What always moves has no end, and what was hidden starts again when it is seen. */
  private follow(): void {
    const isMoving = this.canvas.getAnimations({ subtree: true }).some(({ playState }) => playState === 'running');
    if (!this.motion || isMoving !== this.hasEnded) return;
    this.hasEnded = !isMoving;
    this.label(this.player, isMoving ? 'stop' : 'play');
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
