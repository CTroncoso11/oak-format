export interface Size {
  width: number;
  height: number;
}

export interface Place {
  x: number;
  y: number;
  scale: number;
}

const MAX_SCALE = 8;

const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);

/** The place that shows the whole drawing in the middle, never larger than its own size. In whole pixels, so that its texts and its edges are sharp. */
export function fitted(stage: Size, drawing: Size): Place {
  const scale = stage.width > 0 && stage.height > 0 ? Math.min(1, stage.width / drawing.width, stage.height / drawing.height) : 1;
  const middle = (side: number, length: number): number => Math.round((side - length * scale) / 2);
  return { scale, x: middle(stage.width, drawing.width), y: middle(stage.height, drawing.height) };
}

/** Keeps the zoom in its limits and part of the drawing always in sight. */
export function limited(place: Place, stage: Size, drawing: Size): Place {
  const scale = between(place.scale, Math.min(fitted(stage, drawing).scale / 2, 1), MAX_SCALE);
  const margin = (side: number, length: number): number => Math.min(side, length * scale) / 2;
  const mx = margin(stage.width, drawing.width);
  const my = margin(stage.height, drawing.height);
  return {
    scale,
    x: between(place.x, mx - drawing.width * scale, stage.width - mx),
    y: between(place.y, my - drawing.height * scale, stage.height - my),
  };
}

/** Zooms so that the point (x, y) of the stage stays where it is. */
export function zoomedAt(place: Place, scale: number, x: number, y: number): Place {
  const next = between(scale, 0.01, MAX_SCALE);
  const ratio = next / place.scale;
  return { scale: next, x: x - (x - place.x) * ratio, y: y - (y - place.y) * ratio };
}
