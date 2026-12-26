import { contentTypeOf } from '@engine/model/data/body/content';
import { readBody } from '@engine/model/data/body/read';
import type { Body } from '@engine/model/data/types';
import type { Host } from '../part.ts';
import { button, make } from './dom.ts';
import { bodyTexts, type BodyTexts } from './texts.ts';
import { hasPrivate, tableView, textSeen, textView, treeView, type Look } from './views.ts';

type ViewName = 'text' | 'tree' | 'table' | 'graphql';

const COPIED_MS = 1600;

/** Shows a body: its text, its tree or its table. What has a private name stays covered until the person asks for it. */
export class BodyDialog {
  onClose: (name: string) => void = () => undefined;
  private readonly dialog = make('dialog', 'dialog');
  private readonly texts: BodyTexts;
  private name = '';

  constructor(host: Host) {
    this.texts = bodyTexts(host.lang);
    const { dialog } = this;
    dialog.addEventListener('click', (event) => {
      const isOutside = event.composedPath()[0] === dialog;
      if (isOutside) this.close();
    });
    dialog.addEventListener('close', () => {
      dialog.replaceChildren();
      this.onClose(this.name);
    });
    host.view.append(dialog);
  }

  open(name: string, body: Body): void {
    this.name = name;
    const { texts, dialog } = this;
    const view = readBody(body);
    const isWrong = 'problem' in view;
    const isSecret = hasPrivate(view.tokens);
    const views: Partial<Record<ViewName, (look: Look) => HTMLElement>> = {
      text: (look) => textView(view.tokens, look),
      ...(isWrong
        ? {}
        : {
            ...(view.tree.children ? { tree: (look: Look) => treeView(view.tree, look) } : {}),
            ...(view.table ? { table: (look: Look) => tableView(view.table?.columns ?? [], view.tree, look) } : {}),
            ...(view.graphql ? { graphql: (look: Look) => textView(view.graphql ?? [], look) } : {}),
          }),
    };
    let chosen: ViewName = 'text';
    let isBare = false;

    const content = make('div', 'content');
    content.tabIndex = 0;
    content.setAttribute('role', 'region');
    content.setAttribute('aria-label', body.title ?? name);
    const tabs = (['text', 'tree', 'table', 'graphql'] as const).flatMap((id) => (views[id] ? [{ id, tab: button('tab', () => choose(id), texts[id]) }] : []));
    const reveal = button('act', () => {
      isBare = !isBare;
      paint();
    });
    const paint = (): void => {
      for (const { id, tab } of tabs) tab.setAttribute('aria-pressed', String(id === chosen));
      reveal.textContent = isBare ? texts.hide : texts.show;
      content.replaceChildren(views[chosen]?.({ texts, isBare }) ?? '');
    };
    const choose = (id: ViewName): void => {
      chosen = id;
      content.scrollTop = 0;
      paint();
    };
    const copy = button('act', () => void this.copy(textSeen(view.tokens, isBare), copy), texts.copy);
    copy.setAttribute('aria-live', 'polite');
    const close = button('close', () => this.close(), '×');
    close.setAttribute('aria-label', texts.close);
    const bytes = new TextEncoder().encode(body.text).length;
    const title = make('h2', '', body.title ?? name);
    const choices = make('div', 'tabs', ...(tabs.length > 1 ? tabs.map(({ tab }) => tab) : []));
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', texts.views);

    dialog.setAttribute('aria-label', body.title ?? name);
    dialog.replaceChildren(
      make(
        'div',
        'box',
        make('header', '', make('div', '', title, make('p', '', `${contentTypeOf(body)} · ${texts.bytes(bytes)}`)), close),
        ...(isWrong ? [make('p', 'wrong', texts.wrong(view.line))] : []),
        make('div', 'bar', choices, ...(isSecret ? [reveal] : []), copy),
        content,
      ),
    );
    paint();
    if (!dialog.open) dialog.showModal();
  }

  destroy(): void {
    this.dialog.remove();
  }

  private close(): void {
    this.dialog.close();
  }

  private async copy(text: string, from: HTMLButtonElement): Promise<void> {
    const isCopied = await Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error())).then(
      () => true,
      () => false,
    );
    from.textContent = isCopied ? this.texts.copied : this.texts.notCopied;
    setTimeout(() => {
      from.textContent = this.texts.copy;
    }, COPIED_MS);
  }
}
