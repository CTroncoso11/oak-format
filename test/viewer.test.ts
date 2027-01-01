// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { OakError, mount, paint, run, type MountOptions, type OakViewer } from '../src/index.ts';
import type { OakMotion } from '../src/types.ts';
import { FILE_PAGE, FLOW, HOSTILE, PAGES, SCENE, STEPS } from './texts.ts';

const STAGE = { width: 400, height: 300 };

let place: HTMLElement;
const made: OakViewer[] = [];
const uncaught = vi.fn();

beforeEach(() => {
  document.documentElement.lang = 'en';
  place = document.body.appendChild(document.createElement('section'));
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(STAGE.width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(STAGE.height);
  process.on('unhandledRejection', uncaught);
});

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve));
  for (const viewer of made.splice(0)) viewer.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  process.off('unhandledRejection', uncaught);
  expect(uncaught).not.toHaveBeenCalled();
});

const shadow = (host: Element = place): ShadowRoot => {
  const root = [host, ...host.children].find((element) => element.shadowRoot)?.shadowRoot;
  if (!root) throw new Error('There is no diagram.');
  return root;
};

function find<E extends Element>(selector: string, kind: new () => E, root = shadow()): E {
  const found = root.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`${selector} is not there.`);
  return found;
}

const show = async (text: string, options?: MountOptions): Promise<OakViewer> => {
  const viewer = mount(place, text, options);
  made.push(viewer);
  await viewer.update(text).catch(() => undefined);
  return viewer;
};

const stage = (): HTMLElement => find('.oak-stage', HTMLElement);
const scale = (): number => Number(/scale\(([\d.e-]+)\)/.exec(find('.oak-canvas', HTMLElement).style.transform)?.[1]);
const words = (): string => shadow().querySelector('.oak-canvas')?.textContent ?? '';
const button = (name: string): HTMLButtonElement => find(`button[aria-label="${name}"]`, HTMLButtonElement);
const problems = (): string | undefined => (find('.oak-problems', HTMLElement).hidden ? undefined : find('.oak-problems', HTMLElement).textContent);

describe('mount', () => {
  test('shows the drawing, its title and its name for screen readers, inside a shadow root', async () => {
    await show(FLOW);
    expect(place.querySelector('svg')).toBeNull();
    expect(words()).toContain('Take the order');
    expect(shadow().querySelector('h1')?.textContent).toBe('Orders');
    expect(stage().getAttribute('aria-label')).toBe('Orders');
    expect(stage().tabIndex).toBe(0);
    expect(shadow().querySelector('[aria-busy]')).toBeNull();
  });

  test('update shows the last of several texts', async () => {
    const viewer = await show(FLOW);
    const drawn = ['One', 'Two', 'Three'].map((name) => viewer.update(`flow right\na "${name}"`));
    await Promise.all(drawn);
    expect(words()).toContain('Three');
  });

  test('zooms with the handle, the buttons, the keyboard and ctrl with the wheel, and fits again', async () => {
    const viewer = await show(FLOW);
    const whole = scale();
    viewer.zoomTo(2);
    expect(scale()).toBe(2);
    viewer.fit();
    expect(scale()).toBe(whole);
    button('Zoom in').click();
    expect(scale()).toBeGreaterThan(whole);
    button('Fit').click();
    expect(scale()).toBe(whole);
    stage().dispatchEvent(new KeyboardEvent('keydown', { key: '-', cancelable: true }));
    expect(scale()).toBeLessThan(whole);
    stage().dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
    const wheel = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true });
    stage().dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(scale()).toBeGreaterThan(whole);
    viewer.zoomTo(1000);
    expect(scale()).toBe(8);
  });

  test('puts the drawing on whole pixels', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1001);
    await show('flow right\na "A"');
    expect(find('.oak-canvas', HTMLElement).style.transform).toMatch(/^translate\(\d+px, \d+px\) scale\(1\)$/);
  });

  test('a zoom that is not a number changes nothing', async () => {
    const viewer = await show(FLOW);
    const whole = scale();
    viewer.zoomTo(Number.NaN);
    expect(scale()).toBe(whole);
    viewer.zoomTo(2);
    expect(scale()).toBe(2);
  });

  test('one finger scrolls the page until the drawing is larger than its place', async () => {
    const viewer = await show(FLOW);
    stage().setPointerCapture = () => undefined;
    const position = (): string => find('.oak-canvas', HTMLElement).style.transform;
    const drag = (pointerType: string): boolean => {
      const before = position();
      for (const [name, clientX] of [['pointerdown', 100], ['pointermove', 60], ['pointerup', 60]] as const) stage().dispatchEvent(new PointerEvent(name, { pointerType, pointerId: 1, clientX, clientY: 50 }));
      return position() !== before;
    };
    expect(drag('touch')).toBe(false);
    expect(drag('mouse')).toBe(true);
    viewer.zoomTo(3);
    expect(drag('touch')).toBe(true);
  });

  test('leaves the plain wheel and the keys it does not know to the page', async () => {
    await show(FLOW);
    const events = [new WheelEvent('wheel', { deltaY: 100, cancelable: true }), new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }), new KeyboardEvent('keydown', { key: '0', ctrlKey: true, cancelable: true })];
    for (const event of events) stage().dispatchEvent(event);
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false, false]);
  });

  test('without interactive there is nothing to focus or press; without controls only the buttons go', async () => {
    await show(FLOW, { interactive: false });
    expect(shadow().querySelectorAll('button, [tabindex]')).toHaveLength(0);
    await show(FLOW, { controls: false });
    expect(shadow().querySelectorAll('button')).toHaveLength(0);
    expect(stage().tabIndex).toBe(0);
  });

  test('plays and stops', async () => {
    const viewer = await show(`${FLOW}animate build 3s loop\n`);
    const styles = (): string => shadow().adoptedStyleSheets.flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText).join('');
    expect(styles()).not.toContain('@keyframes oakm-');
    button('Play').click();
    await vi.waitFor(() => expect(styles()).toContain('@keyframes oakm-'));
    button('Stop').click();
    await vi.waitFor(() => expect(styles()).not.toContain('@keyframes oakm-'));
    viewer.play('pulse');
    await vi.waitFor(() => expect(shadow().querySelector('svg.oak-pulse')).not.toBeNull());
  });

  test('an arrow that moves by itself is enough for the play button', async () => {
    await show(FLOW);
    expect(button('Play').hidden).toBe(true);
    await show(FLOW.replace('next', 'next [motion: dot]'));
    expect(shadow().querySelector('.oak-mv')).toBeNull();
    button('Play').click();
    await vi.waitFor(() => expect(shadow().querySelector('.oak-mv')).not.toBeNull());
  });

  test('plays the actions of the steps, with its button and with a preset', async () => {
    const viewer = await show(SCENE);
    const packets = (): number => shadow().querySelectorAll('.oak-packet').length;
    expect(packets()).toBe(0);
    button('Play').click();
    await vi.waitFor(() => expect(packets()).toBe(1));
    viewer.play('pulse');
    await vi.waitFor(() => expect(packets()).toBe(0));
    viewer.play('scene');
    await vi.waitFor(() => expect(packets()).toBe(1));
    button('Stop').click();
    await vi.waitFor(() => expect(packets()).toBe(0));
    expect(problems()).toBeUndefined();
  });

  test('a name that is not a preset plays what the file says', async () => {
    const viewer = await show(SCENE);
    viewer.play('nothing' as string as OakMotion);
    await vi.waitFor(() => expect(shadow().querySelector('.oak-packet')).not.toBeNull());
    expect(problems()).toBeUndefined();
  });

  test('keeps playing with a new text, and stops also under a text that is wrong', async () => {
    const viewer = await show(SCENE, { animated: true });
    await viewer.update(SCENE.replace('Take the order', 'Another order'));
    expect(words()).toContain('Another order');
    expect(shadow().querySelector('.oak-packet')).not.toBeNull();
    await expect(viewer.update('wrong')).rejects.toBeInstanceOf(OakError);
    expect(shadow().querySelector('.oak-packet')).not.toBeNull();
    button('Stop').click();
    await vi.waitFor(() => expect(shadow().querySelector('.oak-packet')).toBeNull());
    expect(words()).toContain('Another order');
    await vi.waitFor(() => expect(problems()).toContain('Line 1'));
    button('Play').click();
    await vi.waitFor(() => expect(shadow().querySelector('.oak-packet')).not.toBeNull());
  });

  test('makes room for the texts of the steps while it plays', async () => {
    const viewer = await show(STEPS);
    const height = (): number => Number.parseFloat(find('.oak-canvas', HTMLElement).style.height);
    const still = height();
    viewer.play();
    await vi.waitFor(() => expect(words()).toContain('The bank answers'));
    expect(height()).toBeGreaterThan(still);
    viewer.stop();
    await vi.waitFor(() => expect(height()).toBe(still));
  });

  test('shows the page, the theme and the language asked for', async () => {
    await show(PAGES, { page: 'second', theme: 'dark', lang: 'es' });
    expect(shadow().querySelector('svg[data-oak="chart"]')).not.toBeNull();
    expect(shadow().querySelector('.oak-view.oak-theme-dark.is-solid')).not.toBeNull();
    expect(button('Acercar')).toBeDefined();
  });

  describe('goes to another page', () => {
    const TURNED = `${PAGES.replace('pages "Shop"', 'pages "Shop" [format: 4]\ntransition drop 500ms\n  at 0% [y: -60]\ntransition pages drop')}`;
    const animate = vi.fn<(frames: Keyframe[], options: KeyframeAnimationOptions) => { finished: Promise<void> }>();
    let finish: () => void = () => undefined;

    beforeEach(() => {
      const finished = new Promise<void>((resolve) => (finish = resolve));
      animate.mockReset().mockReturnValue({ finished });
      Object.assign(SVGElement.prototype, { animate });
    });
    afterEach(() => {
      Reflect.deleteProperty(SVGElement.prototype, 'animate');
      vi.unstubAllGlobals();
    });

    test('with the transition of the file, whole again in its place, and only when the page is another one', async () => {
      const viewer = await show(TURNED);
      viewer.zoomTo(3);
      await viewer.showPage('first');
      expect(animate).not.toHaveBeenCalled();
      await viewer.showPage('second');
      expect(problems()).toBeUndefined();
      expect(words()).toContain('AB');
      expect(scale()).toBeLessThanOrEqual(1);
      const played = animate.mock.calls.map(([frames, options]) => [frames.map(({ offset, opacity, translate }) => [offset, opacity ?? translate]), options.duration]);
      expect(played).toEqual([[[[0, '0'], [1, '1']], 500], [[[0, '0px -60px'], [1, '0px 0px']], 500]]);
      const isTurning = (): boolean => find('.oak-canvas', HTMLElement).classList.contains('is-turning');
      expect(isTurning()).toBe(true);
      finish();
      await vi.waitFor(() => expect(isTurning()).toBe(false));
      await viewer.update(TURNED.replace('One', 'Two'));
      viewer.play();
      await viewer.showPage();
      expect(words()).toContain('Two');
      expect(animate).toHaveBeenCalledTimes(4);
    });

    test('at once when the file asks for nothing, or the person for less motion', async () => {
      await (await show(PAGES)).showPage('second');
      expect(words()).toContain('AB');
      vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
      await (await show(TURNED)).showPage('second');
      expect(words()).toContain('AB');
      expect(animate).not.toHaveBeenCalled();
    });
  });

  test('is readable on any page: solid unless asked otherwise', async () => {
    await show(FLOW);
    expect(shadow().querySelector('.is-solid .oak-bg')).not.toBeNull();
    await show(FLOW, { background: 'transparent' });
    expect(shadow().querySelector('.is-solid, .oak-bg')).toBeNull();
  });

  test('shows what is wrong, with line and column, and recovers', async () => {
    const viewer = await show('flow right\na "A"\na -> gone\n');
    expect(problems()).toMatch(/Line 3, column 6: .*gone/);
    await viewer.update(FLOW);
    expect(problems()).toBeUndefined();
    await expect(viewer.update('nothing')).rejects.toBeInstanceOf(OakError);
    expect(problems()).toContain('Line 1');
    expect(words()).toContain('Take the order');
  });

  test('says why when the page does not let it build the drawing', async () => {
    vi.spyOn(DOMParser.prototype, 'parseFromString').mockImplementation(() => {
      throw new TypeError('Not allowed here');
    });
    const viewer = await show(FLOW);
    expect(problems()).toContain('Not allowed here');
    expect(shadow().querySelector('[aria-busy]')).toBeNull();
    await expect(viewer.update(FLOW)).rejects.toBeInstanceOf(OakError);
  });

  test('refuses a page in another file without reading it', async () => {
    const read = vi.spyOn(globalThis, 'fetch');
    await show(FILE_PAGE, { page: 'other' });
    expect(problems()).toMatch(/Line 7, column \d+/);
    expect(read).not.toHaveBeenCalled();
  });

  test('destroy leaves the element empty, also in the middle of the work', async () => {
    const viewer = mount(place, 'flow right\na "Late"');
    viewer.destroy();
    await viewer.update('flow right\na "Later"').catch(() => undefined);
    expect(place.childNodes).toHaveLength(0);
  });

  test.each(HOSTILE)('%s: puts nothing active in the page', async (_name, text) => {
    await show(text, { animated: true });
    const nodes = [...shadow().querySelectorAll('*')];
    expect(nodes.filter((node) => /^(?:script|foreignobject|iframe|img|image|a|object|embed|link)$/i.test(node.localName))).toEqual([]);
    expect(nodes.flatMap((node) => node.getAttributeNames()).filter((name) => name.startsWith('on'))).toEqual([]);
    expect(nodes.map((node) => node.getAttribute('href')).filter((href) => href !== null && !href.startsWith('#'))).toEqual([]);
  });
});

describe('run', () => {
  test('draws every block, reads its options and can run again', async () => {
    document.body.innerHTML = `<pre class="oak" id="one" data-theme="dark" data-controls="false">\n${FLOW}</pre><pre><code class="language-oak">flow right\na "Code"\na -&gt; b\nb "End"</code></pre><pre class="oak">wrong</pre><pre>flow</pre>`;
    const viewers = await run();
    made.push(...viewers);
    expect(viewers).toHaveLength(3);
    const [one, code, wrong] = [...document.querySelectorAll('.oak-diagram')].map((host) => shadow(host));
    expect(document.querySelector('#one')?.localName).toBe('div');
    expect(one?.querySelector('.oak-theme-dark')).not.toBeNull();
    expect(one?.querySelector('button')).toBeNull();
    expect(code?.textContent).toContain('Code');
    expect(wrong?.textContent).toContain('Line 1');
    expect(document.querySelectorAll('pre')).toHaveLength(1);
    expect(await run()).toEqual([]);
  });

  test('draws once a block that is marked in both ways', async () => {
    document.body.innerHTML = '<pre class="oak"><code class="language-oak">flow right\na "A"</code></pre>';
    const viewers = await run();
    made.push(...viewers);
    expect(viewers).toHaveLength(1);
    expect(document.querySelectorAll('.oak-diagram')).toHaveLength(1);
  });

  test('takes another selector and options for all', async () => {
    document.body.innerHTML = '<p class="d">flow right\na "A"</p><pre class="oak">flow</pre>';
    made.push(...(await run({ selector: '.d', theme: 'print' })));
    expect(document.querySelectorAll('.oak-diagram')).toHaveLength(1);
    expect(document.querySelector('pre.oak')).not.toBeNull();
  });
});

describe('<oak-diagram>', () => {
  const add = (html: string): Element => {
    place.innerHTML = html;
    const [element] = place.children;
    if (!element) throw new Error('No element.');
    return element;
  };
  const drawn = (element: Element, text: string): Promise<void> => vi.waitFor(() => expect(shadow(element).textContent).toContain(text), { timeout: 5000 });

  test('draws the text inside it, follows its changes and its attributes', async () => {
    const element = add(`<oak-diagram theme="dark">\n${FLOW}</oak-diagram>`);
    await drawn(element, 'Take the order');
    expect(shadow(element).querySelector('.oak-theme-dark')).not.toBeNull();
    element.textContent = 'flow right\na "Changed"';
    await drawn(element, 'Changed');
    element.setAttribute('theme', 'print');
    await vi.waitFor(() => expect(shadow(element).querySelector('.oak-theme-print')).not.toBeNull());
    element.remove();
    expect(element.shadowRoot?.childNodes).toHaveLength(0);
    place.append(element);
    await drawn(element, 'Changed');
  });

  test('shows nothing when its text is taken away, and draws the next one', async () => {
    const element = add('<oak-diagram lang="en-GB">flow right\na "One"</oak-diagram>');
    await drawn(element, 'One');
    expect(find('button[aria-label="Zoom in"]', HTMLButtonElement, shadow(element))).toBeDefined();
    element.textContent = '';
    await vi.waitFor(() => expect(shadow(element).querySelector('.oak-canvas svg')).toBeNull());
    element.setAttribute('theme', 'dark');
    expect(shadow(element).querySelector('.oak-canvas svg')).toBeNull();
    element.textContent = 'flow right\na "Two"';
    await drawn(element, 'Two');
  });

  test('another page takes the place of the one before in the same viewer', async () => {
    const element = add(`<oak-diagram>${PAGES}</oak-diagram>`);
    await vi.waitFor(() => expect(shadow(element).textContent).toContain('One'));
    const view = shadow(element).querySelector('.oak-view');
    element.setAttribute('page', 'second');
    await vi.waitFor(() => expect(shadow(element).textContent).toContain('AB'));
    expect(shadow(element).querySelector('.oak-view')).toBe(view);
    element.removeAttribute('page');
    await vi.waitFor(() => expect(shadow(element).textContent).toContain('One'));
  });

  test('reads a file from src and says it when it cannot', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => (input === 'good.oak' ? new Response('flow right\na "From a file"') : new Response('', { status: 404 })));
    const element = add('<oak-diagram src="good.oak"></oak-diagram>');
    await drawn(element, 'From a file');
    element.setAttribute('src', 'missing.oak');
    await drawn(element, 'missing.oak could not be read.');
  });
});

describe('paint', () => {
  test('gives the canvas the pixels of the screen and the size of the drawing', async () => {
    const canvas = document.createElement('canvas');
    const drawImage = vi.fn();
    vi.spyOn(canvas, 'getContext').mockReturnValue(Object.assign(Object.create(null), { drawImage }));
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    vi.stubGlobal('devicePixelRatio', 2);
    const { width, height } = await paint(canvas, FLOW);
    vi.unstubAllGlobals();
    expect([canvas.width, canvas.height]).toEqual([Math.round(width * 2), Math.round(height * 2)]);
    expect(canvas.style.width).toBe(`${width}px`);
    expect(canvas.getAttribute('aria-label')).toBe('Orders');
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLImageElement), 0, 0, canvas.width, canvas.height);
    expect(await paint(canvas, STEPS, { animated: true })).toEqual(await paint(canvas, STEPS));
    await expect(paint(canvas, 'wrong')).rejects.toBeInstanceOf(OakError);
  });
});

describe('a new text', () => {
  const flow = (first: string, second: string, more = ''): string => `flow right\na "A"\nb "B"\nc "C"\na -> ${first}\na -> ${second}\n${more}`;
  const isAbove = (one: string, other: string): boolean => {
    const top = (id: string): number => Number(find(`[data-id="${id}"] rect`, SVGElement).getAttribute('y'));
    return top(one) < top(other);
  };

  test('leaves the boxes near to where they were', async () => {
    const viewer = await show(flow('c', 'b'));
    expect(isAbove('c', 'b')).toBe(true);
    await viewer.update(flow('b', 'c', 'd "D"\nc -> d'));
    expect(isAbove('c', 'b')).toBe(true);
  });

  test('is drawn as the first one with `steady: false`', async () => {
    const viewer = await show(flow('c', 'b'), { steady: false });
    await viewer.update(flow('b', 'c', 'd "D"\nc -> d'));
    expect(isAbove('b', 'c')).toBe(true);
  });
});
