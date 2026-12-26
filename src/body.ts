import { BODY_CSS } from './body/css.ts';
import { BodyDialog } from './body/dialog.ts';
import { Marks } from './body/marks.ts';
import type { Host, Part } from './part.ts';
import type { Bodies } from './protocol.ts';

/** Opens the bodies of the messages: loaded with the first file that has some. */
export function createBodies(host: Host): Part {
  const dialog = new BodyDialog(host);
  let bodies: Bodies = { byName: {}, rows: {} };
  const marks = new Marks(host, (name) => {
    const body = Object.hasOwn(bodies.byName, name) ? bodies.byName[name] : undefined;
    if (!body) return;
    host.options.onBody?.({ name, ...body });
    dialog.open(name, body);
  });
  dialog.onClose = (name) => marks.focus(name);
  return {
    css: BODY_CSS,
    shown(svg, drawing) {
      bodies = drawing.bodies ?? { byName: {}, rows: {} };
      marks.dress(svg, bodies);
    },
    destroy() {
      dialog.destroy();
    },
  };
}
