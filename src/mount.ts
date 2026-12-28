import type { MountOptions, OakViewer } from './types.ts';
import { Viewer } from './viewer.ts';

/** Shows the text inside `element`, in place of what it had, and returns the handle to control it. */
export function mount(element: Element, text: string, options: MountOptions = {}): OakViewer {
  const host = document.createElement('div');
  host.style.height = '100%';
  element.replaceChildren(host);
  const viewer = new Viewer(host.attachShadow({ mode: 'open' }), options);
  void viewer.update(text);
  return {
    update: (next) => viewer.update(next),
    showPage: (page) => viewer.showPage(page),
    fit: () => viewer.fit(),
    zoomTo: (scale) => viewer.zoomTo(scale),
    play: (preset) => viewer.play(preset),
    stop: () => viewer.stop(),
    playScenario: (id) => viewer.playScenario(id),
    destroy() {
      viewer.destroy();
      host.remove();
    },
  };
}
