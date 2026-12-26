import type { Host } from '../part.ts';
import type { Bodies } from '../protocol.ts';
import { bodyTexts } from './texts.ts';

const BODY = 'data-oak-body';
/** A pointer that goes further than this moves the drawing. */
const REACH_PX = 10;
/** A finger that falls this near to a small mark meant it. */
const NEAR_PX = 14;

const bodyOf = (target: EventTarget | undefined): string | undefined => (target instanceof Element ? (target.closest(`[${BODY}]`)?.getAttribute(BODY) ?? undefined) : undefined);

/** What a person can touch to open a body: the mark of a message and the rows of endpoints that have one. */
export class Marks {
  private svg: SVGSVGElement | undefined;

  constructor(
    private readonly host: Host,
    private readonly open: (name: string) => void,
  ) {
    const { stage, signal } = host;
    let press: { name: string | undefined; x: number; y: number } | undefined;
    stage.addEventListener(
      'pointerdown',
      (event) => {
        press = { name: this.under(event), x: event.clientX, y: event.clientY };
      },
      { signal },
    );
    // The stage catches the pointer to move the drawing, so a click says the stage and not the mark.
    stage.addEventListener(
      'click',
      (event) => {
        const own = press;
        press = undefined;
        const isStill = own && Math.hypot(event.clientX - own.x, event.clientY - own.y) <= REACH_PX;
        const name = own ? (isStill ? own.name : undefined) : bodyOf(event.composedPath()[0]);
        if (name !== undefined) this.open(name);
      },
      { signal },
    );
    stage.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const name = bodyOf(event.composedPath()[0]);
        if (name === undefined) return;
        event.preventDefault();
        if (!event.repeat) this.open(name);
      },
      { signal },
    );
  }

  dress(svg: SVGSVGElement, { byName, rows }: Bodies): void {
    this.svg = svg;
    const texts = bodyTexts(this.host.lang);
    for (const piece of svg.querySelectorAll('.oak-body-mark[data-body], .oak-row[data-id]')) {
      const row = piece.getAttribute('data-id');
      const name = row === null ? piece.getAttribute('data-body') : Object.hasOwn(rows, row) ? rows[row] : undefined;
      if (typeof name !== 'string' || !Object.hasOwn(byName, name)) continue;
      piece.setAttribute(BODY, name);
      piece.setAttribute('role', 'button');
      piece.setAttribute('tabindex', '0');
      piece.setAttribute('aria-label', texts.open(byName[name]?.title ?? name));
    }
  }

  focus(name: string): void {
    const mark = [...(this.svg?.querySelectorAll(`[${BODY}]`) ?? [])].find((piece) => piece.getAttribute(BODY) === name);
    if (mark instanceof SVGElement) mark.focus({ preventScroll: true });
  }

  private under(event: PointerEvent): string | undefined {
    const [target] = event.composedPath();
    const direct = bodyOf(target);
    if (direct !== undefined || event.pointerType !== 'touch' || (target instanceof Element && target.closest('[data-oak-tap]'))) return direct;
    const near = [...(this.svg?.querySelectorAll(`[${BODY}]`) ?? [])].find((mark) => {
      const { left, right, top, bottom } = mark.getBoundingClientRect();
      return event.clientX >= left - NEAR_PX && event.clientX <= right + NEAR_PX && event.clientY >= top - NEAR_PX && event.clientY <= bottom + NEAR_PX;
    });
    return near?.getAttribute(BODY) ?? undefined;
  }
}
