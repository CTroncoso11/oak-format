// @vitest-environment jsdom
import { StrictMode, act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { beforeAll, expect, test, vi } from 'vitest';
import { render } from '../src/index.ts';
import { OakDiagram } from '../src/react.tsx';
import { PAGES, TOUCH } from './texts.ts';

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

vi.setConfig({ testTimeout: 20_000 });
const soon = { timeout: 8000 };

/** The first run after a change of the engine prepares all its files again: that is not time of the component. */
beforeAll(() => render('flow right\na "Ready"'), 60_000);

const textOf = (place: Element): string => place.querySelector('.box')?.firstElementChild?.shadowRoot?.textContent ?? '';

test('draws, follows its props and cleans up', async () => {
  const place = document.body.appendChild(document.createElement('div'));
  const root = createRoot(place);
  const show = (element: ReactElement): Promise<void> => act(async () => root.render(<StrictMode>{element}</StrictMode>));
  await show(<OakDiagram className="box" text={'flow right\na "First"'} />);
  await vi.waitFor(() => expect(textOf(place)).toContain('First'), soon);
  await show(<OakDiagram className="box" text={'flow right\na "Second"'} />);
  await vi.waitFor(() => expect(textOf(place)).toContain('Second'), soon);
  await show(<OakDiagram className="box" text={'flow right\na "Second"'} theme="dark" />);
  await vi.waitFor(() => expect(place.querySelector('.box')?.firstElementChild?.shadowRoot?.querySelector('.oak-theme-dark')).not.toBeNull(), soon);
  expect(place.querySelectorAll('.box > div')).toHaveLength(1);
  const drawn = place.querySelector('.box')?.firstElementChild;
  await show(<OakDiagram className="box" text={PAGES} theme="dark" page="second" />);
  await vi.waitFor(() => expect(textOf(place)).toContain('AB'), soon);
  await show(<OakDiagram className="box" text={PAGES} theme="dark" page="first" />);
  await vi.waitFor(() => expect(textOf(place)).toContain('One'), soon);
  expect(place.querySelector('.box')?.firstElementChild).toBe(drawn);
  await act(async () => root.unmount());
  expect(place.childNodes).toHaveLength(0);
});

test('tells what a person does to the last function, without starting again', async () => {
  const [first, last] = [vi.fn(), vi.fn()];
  const place = document.body.appendChild(document.createElement('div'));
  const root = createRoot(place);
  const show = (onTap: (id: string) => void): Promise<void> => act(async () => root.render(<OakDiagram className="box" text={TOUCH} onTap={onTap} />));
  await show(first);
  const pieceOf = (): Element | null | undefined => place.querySelector('.box')?.firstElementChild?.shadowRoot?.querySelector('[data-oak-tap="api"]');
  await vi.waitFor(() => expect(pieceOf()).toBeInstanceOf(Element), soon);
  const piece = pieceOf();
  await show(last);
  expect(pieceOf()).toBe(piece);
  piece?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
  expect(first).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalledExactlyOnceWith('api');
  await act(async () => root.unmount());
});

test('renders on a server without drawing', () => {
  expect(renderToString(<OakDiagram className="box" text="flow" />)).toBe('<div class="box"></div>');
});
