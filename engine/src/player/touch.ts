/* Who touches what in a drawing that is made again while it plays. */

const TAP = 'data-oak-tap';
/** A finger that goes further than this is moving the page. */
const REACH_PX = 14;
/** A browser gives the `click` of a touch before this. */
const CLICK_MS = 700;

interface Press {
  id: string;
  pointerId: number;
  x: number;
  y: number;
}

const tappedBy = (event: Event): string | undefined => {
  const [target] = event.composedPath();
  return target instanceof Element ? (target.closest(`[${TAP}]`)?.getAttribute(TAP) ?? undefined) : undefined;
};

/**
 * Calls `onTap` once for each touch, click or key on a piece marked with `data-oak-tap`. The end of the press counts and not its
 * `click`: the drawing may change between the two, and then there is no click. The one that comes after it is let go.
 */
export function listenTaps(root: HTMLElement | ShadowRoot, onTap: (id: string) => void): () => void {
  const page = root.ownerDocument;
  let press: Press | undefined;
  let handled: number | undefined;

  const down = (event: Event): void => {
    handled = undefined;
    press = undefined;
    const id = tappedBy(event);
    if (id === undefined || !(event instanceof MouseEvent) || event.button !== 0) return;
    press = { id, pointerId: 'pointerId' in event ? Number(event.pointerId) : 0, x: event.clientX, y: event.clientY };
  };
  const up = (event: Event): void => {
    const own = press;
    if (!own || !(event instanceof MouseEvent) || ('pointerId' in event && Number(event.pointerId) !== own.pointerId)) return;
    press = undefined;
    if (Math.hypot(event.clientX - own.x, event.clientY - own.y) > REACH_PX) return;
    handled = event.timeStamp;
    onTap(own.id);
  };
  const cancel = (): void => {
    press = undefined;
  };
  const click = (event: Event): void => {
    const isAgain = handled !== undefined && event.timeStamp - handled < CLICK_MS;
    handled = undefined;
    const id = tappedBy(event);
    if (!isAgain && id !== undefined) onTap(id);
  };
  const key = (event: Event): void => {
    if (!(event instanceof KeyboardEvent) || (event.key !== 'Enter' && event.key !== ' ')) return;
    const id = tappedBy(event);
    if (id === undefined) return;
    event.preventDefault();
    if (!event.repeat) onTap(id);
  };

  root.addEventListener('pointerdown', down);
  page.addEventListener('pointerup', up);
  page.addEventListener('pointercancel', cancel);
  root.addEventListener('click', click);
  root.addEventListener('keydown', key);
  return () => {
    root.removeEventListener('pointerdown', down);
    page.removeEventListener('pointerup', up);
    page.removeEventListener('pointercancel', cancel);
    root.removeEventListener('click', click);
    root.removeEventListener('keydown', key);
  };
}

const SVGNS = 'http://www.w3.org/2000/svg';
const HAND = 'M7 11V3.5a2 2 0 0 1 4 0V10l5.6 1.2c1.3.3 2.1 1.5 1.9 2.8l-.9 5A3 3 0 0 1 14.7 21.5H10a3 3 0 0 1-2.3-1.1L2.6 14.2a1.7 1.7 0 0 1 2.5-2.3z';
export const HINT_CLASS = 'oak-tap-hint';

export const TAP_CSS =
  `[${TAP}]{cursor:pointer;outline:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}` +
  `.${HINT_CLASS},.oak-tap-focus{pointer-events:none;fill:none}.oak-tap-focus{stroke:var(--ink);stroke-width:3;opacity:0}` +
  `[${TAP}]:focus-visible>.oak-tap-focus{opacity:1}` +
  `.oak-tap-ring{stroke:var(--brand);stroke-width:2;opacity:.75;animation:oak-tap-ring 2.4s ease-out infinite}` +
  `.oak-tap-hand{fill:var(--brand);stroke:var(--paper);stroke-width:1.6;stroke-linejoin:round;animation:oak-tap-hand 2.4s ease-in-out infinite}` +
  `.oak-tap-calm :is(.oak-tap-ring,.oak-tap-hand){animation:none}` +
  `@keyframes oak-tap-ring{0%{stroke-width:1.5;opacity:.8}70%,100%{stroke-width:9;opacity:0}}` +
  `@keyframes oak-tap-hand{0%,60%,100%{translate:0 0}75%{translate:0 -3px}}` +
  `@media print{.${HINT_CLASS}{display:none}}`;

function make(page: Document, name: string, attributes: Readonly<Record<string, string | number>>): SVGElement {
  const el = page.createElementNS(SVGNS, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  return el;
}

export interface TouchablePiece {
  id: string;
  hint?: 'ring' | 'hand' | 'none';
}

const nameOf = (piece: Element, id: string): string => [...piece.querySelectorAll('text')].map((text) => text.textContent?.trim() ?? '').find((text) => text !== '') ?? id;
const PIECES = '.oak-node,.oak-zone,.oak-lane,.oak-shape';

export const pieceIn = (svg: Element, id: string): Element | undefined => [...svg.querySelectorAll(PIECES)].find((el) => el.getAttribute('data-id') === id && el.closest('.legend') === null);

/** What is written in a piece, to say its name. */
export function nameIn(svg: Element, id: string): string {
  const piece = pieceIn(svg, id);
  return piece ? nameOf(piece, id) : id;
}

export interface DressOptions {
  /** Without movement in the hints. */
  calm: boolean;
  /** Only the pieces, without their hints: something plays where a tap is not the point. */
  quiet: boolean;
  say: (name: string) => string;
}

/** Makes buttons of the pieces that answer to a tap, with their hints. */
export function dressTaps(svg: SVGSVGElement, pieces: readonly TouchablePiece[], { calm, quiet, say }: DressOptions): void {
  const page = svg.ownerDocument;
  const found = pieces.flatMap(({ id, hint = 'ring' }) => {
    const el = pieceIn(svg, id);
    return el ? [{ id, hint, el }] : [];
  });
  if (found.length === 0) return;
  // A drawing that is one image hides its buttons from a screen reader.
  svg.setAttribute('role', 'group');
  const style = make(page, 'style', {});
  style.textContent = TAP_CSS;
  svg.prepend(style);
  svg.classList.toggle('oak-tap-calm', calm);
  for (const { id, hint, el } of found) {
    el.setAttribute(TAP, id);
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', say(nameOf(el, id)));
    const [x = 0, y = 0, width = 0, height = 0] = ['data-x', 'data-y', 'data-w', 'data-h'].map((key) => Number(el.getAttribute(key)) || 0);
    const box = { x: x - 4, y: y - 4, width: width + 8, height: height + 8, rx: 9 };
    if (hint !== 'none' && !quiet) {
      const group = make(page, 'g', { class: HINT_CLASS, 'aria-hidden': 'true' });
      group.append(hint === 'hand' ? make(page, 'path', { class: 'oak-tap-hand', d: HAND, transform: `translate(${x + width - 20} ${y + height - 14})` }) : make(page, 'rect', { class: 'oak-tap-ring', ...box }));
      el.append(group);
    }
    el.append(make(page, 'rect', { class: 'oak-tap-focus', ...box }));
  }
}

export const focusedTap = (root: DocumentOrShadowRoot): string | undefined => root.activeElement?.getAttribute(TAP) ?? undefined;
export function focusTap(svg: SVGSVGElement, id: string): void {
  const piece = pieceIn(svg, id);
  if (piece instanceof SVGElement) piece.focus({ preventScroll: true });
}
