// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { mount, render, run, type MountOptions, type OakBody, type OakScenarioResult, type OakViewer } from '../src/index.ts';
import { FLOW, BODIES, HEAT, SCENARIOS, SECRET, TOUCH } from './texts.ts';

vi.setConfig({ testTimeout: 20_000 });
const soon = { timeout: 8000 };

let place: HTMLElement;
let viewer: OakViewer | undefined;

beforeAll(async () => {
  // jsdom has no modal windows.
  HTMLDialogElement.prototype.showModal = function (): void {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (): void {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  await render(FLOW);
}, 60_000);

beforeEach(() => {
  document.documentElement.lang = 'en';
  place = document.body.appendChild(document.createElement('section'));
});

afterEach(() => {
  viewer?.destroy();
  document.body.replaceChildren();
});

const root = (): ShadowRoot => {
  const shadow = place.firstElementChild?.shadowRoot;
  if (!shadow) throw new Error('There is no diagram.');
  return shadow;
};

const find = async (selector: string): Promise<Element> =>
  vi.waitFor(() => {
    const found = root().querySelector(selector);
    if (!found) throw new Error(`${selector} is not there.`);
    return found;
  }, soon);

const show = async (text: string, options?: MountOptions): Promise<OakViewer> => {
  viewer = mount(place, text, options);
  await viewer.update(text);
  return viewer;
};

const named = (name: string): HTMLButtonElement => {
  const found = [...root().querySelectorAll('button')].find((button) => button.textContent === name);
  if (!found) throw new Error(`There is no button ${name}.`);
  return found;
};
const press = (piece: Element, key = 'Enter'): boolean => piece.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
const status = (): string => root().querySelector('.oak-play-status')?.textContent ?? '';

describe('touching a piece', () => {
  test('says it, plays it and does not offer the play button of a file that moves by itself', async () => {
    const onTap = vi.fn();
    await show(TOUCH, { onTap });
    const piece = await find('[data-oak-tap="api"]');
    expect(piece.getAttribute('role')).toBe('button');
    expect(piece.getAttribute('aria-label')).toContain('Orders API');
    expect(root().querySelector('.oak-bar button')).toHaveProperty('hidden', true);
    press(piece);
    expect(onTap).toHaveBeenCalledExactlyOnceWith('api');
    await vi.waitFor(() => expect(named('Back to the start').hidden).toBe(false), soon);
  });

  test('a touch while something plays waits, and runs once', async () => {
    const onTap = vi.fn();
    await show(TOUCH, { onTap });
    const base = await find('[data-oak-tap="base"]');
    press(await find('[data-oak-tap="api"]'));
    press(base, ' ');
    press(base);
    expect(status()).toContain('Database');
    await vi.waitFor(() => expect(status()).toBe('Database'), soon);
    expect(onTap.mock.calls).toEqual([['api'], ['base'], ['base']]);
  });

  test('is not possible without interaction', async () => {
    await show(TOUCH, { interactive: false });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(root().querySelector('[data-oak-tap], .oak-play')).toBeNull();
  });
});

describe('scenarios', () => {
  test('one plays until its end and says if it was as expected, with words', async () => {
    const onScenario = vi.fn<(result: OakScenarioResult) => void>();
    await show(SCENARIOS, { onScenario });
    await find('.oak-play');
    named('It works').click();
    await vi.waitFor(() => expect(onScenario).toHaveBeenCalled(), soon);
    expect(onScenario.mock.calls).toEqual([[{ id: 'good', title: 'It works', answer: '201', expected: 201, isAsExpected: true }]]);
    expect(named('It works').getAttribute('aria-label')).toMatch(/^It works\. .+/);
    expect(root().querySelector('.oak-play-data')?.textContent).toContain('stock: 3');
  });

  test('a case that ended asks for no more frames', async () => {
    const onScenario = vi.fn();
    await show(SCENARIOS, { onScenario });
    await find('.oak-play');
    named('It works').click();
    await vi.waitFor(() => expect(onScenario).toHaveBeenCalled(), soon);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const frames = vi.spyOn(window, 'requestAnimationFrame');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(frames).not.toHaveBeenCalled();
    frames.mockRestore();
    named('It works').click();
    await vi.waitFor(() => expect(onScenario).toHaveBeenCalledTimes(2), soon);
  });

  test('all play in a row from the handle', async () => {
    const onScenario = vi.fn<(result: OakScenarioResult) => void>();
    const made = await show(SCENARIOS, { onScenario });
    made.playScenario();
    await vi.waitFor(() => expect(onScenario).toHaveBeenCalledTimes(2), soon);
    expect(onScenario.mock.calls.map(([{ id, isAsExpected }]) => [id, isAsExpected])).toEqual([['good', true], ['fails', false]]);
  });

  test('a name that the file does not have, or a file without scenarios, does nothing', async () => {
    const made = await show(SCENARIOS);
    made.playScenario('nope');
    await made.update(FLOW);
    made.playScenario('good');
    await made.update(FLOW);
    expect(root().querySelector('.oak-canvas')?.textContent).toContain('Take the order');
    expect(root().querySelector('.oak-play')).toHaveProperty('hidden', true);
  });

  test('without controls there are no buttons, and the handle still plays', async () => {
    const onScenario = vi.fn();
    const made = await show(SCENARIOS, { controls: false, onScenario });
    made.playScenario('good');
    await vi.waitFor(() => expect(onScenario).toHaveBeenCalledOnce(), soon);
    expect(root().querySelector('.oak-play')).toBeNull();
  });
});

test('<oak-diagram> tells what a person does with events that go up', async () => {
  run();
  const heard = vi.fn();
  for (const name of ['oak-tap', 'oak-body', 'oak-scenario']) place.addEventListener(name, (event) => heard(name, event instanceof CustomEvent && event.detail));
  const element = place.appendChild(document.createElement('oak-diagram'));
  element.textContent = TOUCH;
  const piece = await vi.waitFor(() => {
    const found = element.shadowRoot?.querySelector('[data-oak-tap="api"]');
    if (!found) throw new Error('Not drawn yet.');
    return found;
  }, soon);
  press(piece);
  expect(heard.mock.calls).toEqual([['oak-tap', { id: 'api' }]]);
});

test('the slider of a heat map shows each moment, from the last one', async () => {
  await show(HEAT);
  const range = await find('.oak-play input');
  if (!(range instanceof HTMLInputElement)) throw new Error('It is not a slider.');
  const drawn = (): string => root().querySelector('.oak-canvas')?.textContent ?? '';
  expect(range.getAttribute('aria-valuetext')).toBe('13');
  expect(drawn()).toContain('222');
  range.value = '0';
  range.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(drawn()).toContain('111'), soon);
  expect(range.getAttribute('aria-valuetext')).toBe('9');
});

describe('bodies', () => {
  const dialog = (): Promise<Element> => find('dialog[open]');

  test('a mark opens its body, what is private waits for a person, and closing goes back to the mark', async () => {
    const onBody = vi.fn<(body: OakBody) => void>();
    await show(BODIES, { onBody });
    const mark = await find('[data-oak-body="order"]');
    expect(mark.getAttribute('aria-label')).toBe('Open the body New order');
    press(mark);
    const box = await dialog();
    expect(onBody.mock.calls[0]?.[0]).toMatchObject({ name: 'order', format: 'json', type: 'application/json', title: 'New order' });
    expect(box.textContent).toContain('"sku"');
    expect(root().host.shadowRoot?.innerHTML).not.toContain(SECRET);
    named('Tree').click();
    expect(box.querySelectorAll('details').length).toBeGreaterThan(1);
    expect(box.innerHTML).not.toContain(SECRET);
    named('Show private data').click();
    expect(box.textContent).toContain(SECRET);
    root().querySelector<HTMLButtonElement>('.oak-body-close')?.click();
    expect(root().innerHTML).not.toContain(SECRET);
    expect(root().activeElement).toBe(mark);
    press(mark);
    expect((await dialog()).innerHTML).not.toContain(SECRET);
  });

  test('a row of endpoints opens its table', async () => {
    await show(BODIES);
    press(await find('[data-oak-body="list"]'));
    const box = await dialog();
    named('Table').click();
    expect([...box.querySelectorAll('th')].map(({ textContent }) => textContent)).toEqual(['id', 'product', 'token']);
    expect([...box.querySelectorAll('tbody tr')].map(({ textContent }) => textContent)).toEqual(['1Shoes•••', '2Shirt•••']);
  });

  test('copies what is seen', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    try {
      await show(BODIES);
      press(await find('[data-oak-body="list"]'));
      await dialog();
      named('Copy').click();
      expect(writeText).toHaveBeenCalledWith('id,product,token\n1,Shoes,•••\n2,Shirt,•••');
      await vi.waitFor(() => named('Copied'));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('a long body comes in parts, and one that is badly written shows its text and where it fails', async () => {
    const rows = Array.from({ length: 450 }, (_, n) => `${n},x`).join('\n');
    const made = await show(BODIES.replace(/1,Shoes[\s\S]*?(?=\n""")/, rows).replace('id,product,token', 'id,product'));
    press(await find('[data-oak-body="list"]'));
    const box = await dialog();
    expect(box.querySelectorAll('.oak-body-lines > code')).toHaveLength(300);
    named('Show more (151 left)').click();
    expect(box.querySelectorAll('.oak-body-lines > code')).toHaveLength(451);
    root().querySelector<HTMLButtonElement>('.oak-body-close')?.click();
    await made.update(BODIES.replace('"id": 7,', '"id": 7'));
    press(await find('[data-oak-body="order"]'));
    expect((await dialog()).textContent).toMatch(/badly written on line 1/);
    expect(() => named('Tree')).toThrow();
    expect(root().innerHTML).not.toContain(SECRET);
  });

  test('a text with markup stays text', async () => {
    await show(BODIES.replace('"A1"', '"<img src=x onerror=alert(1)>"'));
    press(await find('[data-oak-body="order"]'));
    const box = await dialog();
    named('Tree').click();
    expect(box.querySelector('img')).toBeNull();
  });
});
