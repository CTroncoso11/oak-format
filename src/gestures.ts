export interface GestureTarget {
  pan(dx: number, dy: number): void;
  /** Zooms by `factor`, keeping still the point at (x, y) of the element. */
  zoom(factor: number, x: number, y: number): void;
  moving(on: boolean): void;
  /** Whether one finger moves the drawing; if not, it scrolls the page. */
  takesFinger(): boolean;
  /** Does what a key asks; false if the key means nothing here. */
  key(name: string): boolean;
}

interface Point {
  x: number;
  y: number;
}

const WHEEL_STEP = 25;
const WHEEL_SPEED = 0.01;
const LINE_HEIGHT = 16;

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Drag, pinch, ctrl or cmd with the wheel, and the keyboard. A plain wheel is left to the page. */
export function listen(stage: HTMLElement, target: GestureTarget, signal: AbortSignal): void {
  const pointers = new Map<number, Point>();

  const at = (event: MouseEvent): Point => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const release = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) target.moving(false);
  };

  stage.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || pointers.size === 2) return;
      stage.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, at(event));
      target.moving(true);
    },
    { signal },
  );

  stage.addEventListener(
    'pointermove',
    (event) => {
      const before = pointers.get(event.pointerId);
      if (!before) return;
      const now = at(event);
      const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
      pointers.set(event.pointerId, now);
      if (!other) {
        if (event.pointerType !== 'touch' || target.takesFinger()) target.pan(now.x - before.x, now.y - before.y);
        return;
      }
      const from = middle(before, other);
      const to = middle(now, other);
      target.pan(to.x - from.x, to.y - from.y);
      target.zoom(distance(now, other) / Math.max(distance(before, other), 1), to.x, to.y);
    },
    { signal },
  );

  stage.addEventListener('pointerup', release, { signal });
  stage.addEventListener('pointercancel', release, { signal });

  stage.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * LINE_HEIGHT : event.deltaY;
      const { x, y } = at(event);
      target.zoom(Math.exp(-Math.min(Math.max(delta, -WHEEL_STEP), WHEEL_STEP) * WHEEL_SPEED), x, y);
    },
    { signal, passive: false },
  );

  stage.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.key(event.key)) event.preventDefault();
    },
    { signal },
  );
}
