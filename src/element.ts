import { OakError } from './errors.ts';
import { OPTION_NAMES, optionsOf } from './options.ts';
import { whenRead } from './run.ts';
import { TEXTS, langOf } from './texts.ts';
import type { OakElementEvents } from './types.ts';
import { Viewer } from './viewer.ts';

export const ELEMENT_NAME = 'oak-diagram';

/** Defines `<oak-diagram>`: .oak text inside it, or the address of a file in `src`. Does nothing on a server or if it exists. */
export function defineElement(): void {
  if (typeof customElements === 'undefined' || customElements.get(ELEMENT_NAME)) return;

  class OakDiagram extends HTMLElement {
    static readonly observedAttributes = ['src', ...OPTION_NAMES];

    private viewer: Viewer | undefined;
    private readonly watcher = new MutationObserver(() => this.draw());
    private turn = 0;

    connectedCallback(): void {
      whenRead(() => {
        if (!this.isConnected || this.viewer) return;
        this.watcher.observe(this, { childList: true, characterData: true, subtree: true });
        this.start();
      });
    }

    disconnectedCallback(): void {
      this.watcher.disconnect();
      this.end();
    }

    attributeChangedCallback(name: string, before: string | null, after: string | null): void {
      if (!this.viewer || before === after) return;
      if (name === 'src') return this.draw();
      if (name === 'page') return void this.viewer.showPage(after ?? undefined);
      this.end();
      this.start();
    }

    private start(): void {
      this.open();
      this.draw();
    }

    private open(): void {
      this.viewer = new Viewer(this.shadowRoot ?? this.attachShadow({ mode: 'open' }), {
        ...optionsOf(this),
        onTap: (id) => this.say('oak-tap', { id }),
        onScenario: (result) => this.say('oak-scenario', result),
        onBody: (body) => this.say('oak-body', body),
      });
    }

    private say<T extends keyof OakElementEvents>(name: T, detail: OakElementEvents[T]): void {
      this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
    }

    private end(): void {
      this.turn++;
      this.viewer?.destroy();
      this.viewer = undefined;
    }

    private draw(): void {
      const src = this.getAttribute('src');
      if (src === null && this.textContent.trim() === '') {
        this.end();
        this.open();
        return;
      }
      const { viewer } = this;
      const turn = ++this.turn;
      if (src === null) {
        void viewer?.update(this.textContent);
        return;
      }
      void this.read(src).then(
        (text) => (turn === this.turn ? void viewer?.update(text) : undefined),
        (error: unknown) => (turn === this.turn ? viewer?.fail(error) : undefined),
      );
    }

    private async read(src: string): Promise<string> {
      const response = await fetch(src).catch(() => undefined);
      if (!response?.ok) throw new OakError([], TEXTS[langOf(optionsOf(this).lang)].noSource(src));
      return response.text();
    }
  }

  customElements.define(ELEMENT_NAME, OakDiagram);
}
