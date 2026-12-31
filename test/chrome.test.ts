import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { DIST } from '../build/bundle.ts';
import { hasPlaywright, openChrome, type Chrome, type Tab } from '../build/chrome.ts';
import { render } from '../src/index.ts';
import { TEXTS } from '../src/texts.ts';
import { movingExamples } from './engine-examples.ts';
import { ARCHITECTURE, BODIES, FLOW, HEAT, SCENARIOS, SCENE, TOUCH } from './texts.ts';

const page = (body: string, { html = 'lang="en"', css = '', policy = '' } = {}): string => `<!doctype html><html ${html}><meta charset="utf-8">${policy && `<meta http-equiv="Content-Security-Policy" content="${policy}">`}<link rel="icon" href="data:,"><style>${css}</style><body>${body}</body></html>`;
const viewers = `<pre class="oak">${ARCHITECTURE.replaceAll('>', '&gt;')}</pre><script src="/dist/oak-format.js"></script>`;
const PAGE_TEXT = 'body { letter-spacing: 4px; word-spacing: 12px; text-transform: uppercase; text-align: right; text-indent: 30px; white-space: pre; font: italic 900 30px/3 serif; }';

const PAGES = {
  '/empty': page('<div id="place"></div>'),
  '/plain': page(viewers),
  '/styled': page(viewers, { css: PAGE_TEXT }),
  '/rtl': page(viewers, { html: 'lang="en" dir="rtl"' }),
  '/no-workers': page('', { policy: "worker-src 'none'" }),
  '/strict': page('', { policy: "worker-src 'none'; script-src 'self'" }),
  '/strict-with-wasm': page('', { policy: "worker-src 'none'; script-src 'self' 'wasm-unsafe-eval'" }),
  '/strict-styles': page('', { policy: "style-src 'none'" }),
  '/editor-worker.js': `import { analyze } from '/dist/editor.js'; onmessage = ({ data }) => postMessage(analyze(data).problems.map(({ message }) => message));`,
  '/dark': page(viewers, { css: 'body { background: #111; color: #eee; }' }),
};

/** Where every text of the element is, from the corner of its drawing, and how wide. */
const PLACES = `const placesIn = (root) => {
  const corner = root.querySelector('svg:has(text)').getBoundingClientRect();
  return [...root.querySelectorAll('svg text, h1, .lead')].map((text) => {
    const range = document.createRange();
    range.selectNodeContents(text);
    const { x, y, width } = range.getBoundingClientRect();
    return [text.textContent, ...[x - corner.x, y - corner.y, width].map(Math.round)].join(' ');
  });
};`;
const DRAWN = `document.querySelector('.oak-diagram')?.firstElementChild?.shadowRoot?.querySelector('.oak-canvas svg')`;
/** The browser starts the animations of a drawing when it puts it on the screen. */
const SEEN = `const seen = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));`;
/** Draws in the page, as SVG put inside it, and says how many animations run in each one. */
const inline = (texts: readonly string[], options: object): string => `(async () => { ${SEEN}
  const { render } = await import('/dist/index.js');
  document.querySelector('#place').innerHTML = (await Promise.all(${JSON.stringify(texts)}.map((text, n) => render(text, ${JSON.stringify(options)}[n] ?? {})))).map(({ svg }) => '<div>' + svg + '</div>').join('');
  await seen();
  return [...document.querySelectorAll('#place > div')].map((one) => one.getAnimations({ subtree: true }).length);
})()`;

/** What plays in an element, without the mark that each SVG adds to its names. */
const PLAYED = `const playedIn = (root) => {
  const mark = root.querySelector('[data-oak-mark]')?.dataset.oakMark;
  return root.getAnimations({ subtree: true }).map((one) => {
    const { duration, delay, iterations } = one.effect.getTiming();
    return [one.animationName.replace('-' + mark, ''), one.effect.target.getAttribute('class'), duration, delay, iterations].join(' ');
  }).sort();
};`;
/** Shows the text in a viewer that plays, and gives what the code says of it. */
const inViewer = (text: string, code: string): string => `(async () => { ${PLAYED} ${SEEN}
  const { mount } = await import('/dist/index.js');
  const place = document.querySelector('#place');
  const viewer = mount(place, ${JSON.stringify(text)}, { animated: true });
  await viewer.update(${JSON.stringify(text)});
  const root = place.firstElementChild.shadowRoot;
  const player = root.querySelector('.oak-bar button');
  await seen();
  return ${code}; })()`;

/** What only a browser can tell. It needs Google Chrome. */
describe.skipIf(!hasPlaywright || !existsSync(join(DIST, 'index.js')))('in Chrome', () => {
  let chrome: Chrome;
  beforeAll(async () => {
    chrome = await openChrome(PAGES);
  }, 30_000);
  afterAll(() => chrome.close());

  async function inTab<T>(path: keyof typeof PAGES, work: (tab: Tab) => Promise<T>, options?: { reducedMotion?: 'reduce' }): Promise<T> {
    const tab = await chrome.browser.newPage(options);
    try {
      await tab.goto(chrome.origin + path);
      return await work(tab);
    } finally {
      await tab.close();
    }
  }

  const inPage = (path: keyof typeof PAGES, code: string, options?: { reducedMotion?: 'reduce' }): Promise<unknown> =>
    inTab(
      path,
      async (tab) => {
        if (PAGES[path].includes('class="oak"')) await tab.waitForFunction(DRAWN);
        return tab.evaluate(code);
      },
      options,
    );
  const viewerPlaces = `(() => { ${PLACES} return placesIn(document.querySelector('.oak-diagram').firstElementChild.shadowRoot); })()`;

  test.each(['/styled', '/rtl'] as const)('%s: the text styles of the page do not reach the viewer', async (path) => {
    const plain = await inPage('/plain', viewerPlaces);
    expect(plain).not.toEqual([]);
    expect(await inPage(path, viewerPlaces)).toEqual(plain);
  });

  test.each(['/styled', '/rtl'] as const)('%s: nor an SVG put inside the page', async (path) => {
    const places = `(async () => { ${PLACES}
      const { render } = await import('/dist/index.js');
      const place = document.body.appendChild(document.createElement('div'));
      place.innerHTML = (await render(${JSON.stringify(ARCHITECTURE)})).svg;
      return placesIn(place); })()`;
    expect(await inPage(path, places)).toEqual(await inPage('/plain', places));
  });

  test('a viewer in another window of the app has its styles', async () => {
    const code = `(async () => {
      const { mount } = await import('/dist/index.js');
      const other = document.body.appendChild(document.createElement('iframe')).contentDocument;
      const place = other.body.appendChild(other.createElement('div'));
      await mount(place, ${JSON.stringify(FLOW)}).update(${JSON.stringify(FLOW)});
      return other.defaultView.getComputedStyle(place.firstElementChild.shadowRoot.querySelector('.oak-view')).display; })()`;
    expect(await inPage('/empty', code)).toBe('flex');
  });

  test.each<[string, keyof typeof PAGES, string]>([
    ['a page with a strict policy', '/strict', `import('/dist/editor.js').then(({ analyze }) => analyze(text).problems.map(({ message }) => message))`],
    ['a worker', '/empty', `new Promise((done, failed) => { const worker = new Worker('/editor-worker.js', { type: 'module' }); worker.onmessage = ({ data }) => (worker.terminate(), done(data)); worker.onerror = failed; worker.postMessage(text); })`],
  ])('the entry for editors reads a text in %s, and asks for no other file', async (_name, path, code) => {
    await inTab(path, async (tab) => {
      const before = chrome.requests.length;
      const text = 'flow right\na "A" [icon: "si:github"]\nb "B" [icon: "si:not-a-brand"]\n';
      expect(await tab.evaluate(`(() => { const text = ${JSON.stringify(text)}; return ${code}; })()`)).toEqual([expect.stringContaining('si:not-a-brand')]);
      expect(chrome.requests.slice(before).filter((url) => url !== '/editor-worker.js')).toEqual(['/dist/editor.js']);
    });
  });

  test('on paper the whole drawing is in its place, with no more height than it needs, also after a zoom', async () => {
    await inTab('/empty', async (tab) => {
      await tab.evaluate(`import('/dist/index.js').then(async ({ mount }) => { const viewer = mount(document.querySelector('#place'), ${JSON.stringify(FLOW)}); await viewer.update(${JSON.stringify(FLOW)}); viewer.zoomTo(3); })`);
      await tab.emulateMedia({ media: 'print' });
      const code = `(() => {
        const place = document.querySelector('#place');
        place.style.width = '300px';
        const root = place.firstElementChild.shadowRoot;
        const [svg, stage] = ['.oak-canvas svg', '.oak-stage'].map((one) => root.querySelector(one).getBoundingClientRect());
        return [svg.left >= stage.left, svg.right <= stage.right, Math.abs(svg.height - stage.height) < 1, getComputedStyle(root.querySelector('.oak-bar')).display];
      })()`;
      expect(await tab.evaluate(code)).toEqual([true, true, true, 'none']);
    });
  });

  test('on a dark page the viewer keeps its own background', async () => {
    const background = `getComputedStyle(${DRAWN}.closest('.oak-view')).backgroundColor`;
    expect(await inPage('/dark', background)).toBe('rgb(255, 255, 255)');
  });

  test.each([
    ['running arrows', FLOW],
    ['build', `${FLOW}animate build 3s loop\n`],
    ['pulse', `${FLOW}animate pulse\n`],
    ['walkthrough', `${FLOW}animate walkthrough 4s loop\n`],
    ['an arrow that moves by itself', `${FLOW}shape s arrow [motion: dot] @ 0,90 -> 90,90\n`],
    ['texts of the steps', `${FLOW}animate build\n  step take : "One"\n`],
    ['a scene', SCENE],
  ])('%s: stands still for people who ask for less motion', async (_name, text) => {
    const viewer = inViewer(text, 'playedIn(root).length');
    const alone = inline([text], [{ animated: true }]);
    expect(await inPage('/empty', viewer)).toBeGreaterThan(0);
    expect(await inPage('/empty', viewer, { reducedMotion: 'reduce' })).toBe(0);
    expect(await inPage('/empty', alone)).not.toEqual([0]);
    expect(await inPage('/empty', alone, { reducedMotion: 'reduce' })).toEqual([0]);
  });

  test.each([true, false])('the play button is only there while the computer lets things move (animated: %s)', async (animated) => {
    await inTab(
      '/empty',
      async (tab) => {
        const player = `[document.querySelector('#place').firstElementChild.shadowRoot.querySelector('.oak-bar button')].map((one) => [one.checkVisibility(), one.getAttribute('aria-label')])[0]`;
        const later = `(async () => { ${SEEN} await seen(); return ${player}; })()`;
        await tab.evaluate(`import('/dist/index.js').then(({ mount }) => mount(document.querySelector('#place'), ${JSON.stringify(SCENE)}, { animated: ${animated} }).update(${JSON.stringify(SCENE)}))`);
        const label = animated ? 'Stop' : 'Play';
        expect(await tab.evaluate(later)).toEqual([false, label]);
        await tab.emulateMedia({ reducedMotion: 'no-preference' });
        expect(await tab.evaluate(later)).toEqual([true, label]);
        await tab.emulateMedia({ reducedMotion: 'reduce' });
        expect(await tab.evaluate(later)).toEqual([false, 'Play']);
        await tab.emulateMedia({ reducedMotion: 'no-preference' });
        expect(await tab.evaluate(later)).toEqual([true, label]);
      },
      { reducedMotion: 'reduce' },
    );
  });

  test('an animated SVG does not move another one of the same page', async () => {
    const once = `${FLOW}animate build 4s once\n`;
    const [alone] = [await inPage('/empty', inline([once], [{ animated: true }]))].flat();
    const together = await inPage('/empty', inline([FLOW, once, `${FLOW}animate build 1s loop\n`], [{}, { animated: true }, { animated: true }]));
    expect(together).toEqual([0, alone, alone]);
    const longest = `Math.max(...document.querySelectorAll('#place > div')[1].getAnimations({ subtree: true }).map((one) => one.effect.getTiming().duration))`;
    expect(await inPage('/empty', `${inline([FLOW, once, `${FLOW}animate build 1s loop\n`], [{}, { animated: true }, { animated: true }])}.then(() => [${longest}, Math.min(...document.querySelectorAll('#place > div')[1].getAnimations({ subtree: true }).map((one) => one.effect.getTiming().duration))])`)).toEqual([4000, 4000]);
  });

  test.each(movingExamples())('%s: an SVG plays the same as a viewer', async (_name, text) => {
    const alone = await inPage('/empty', `${inline([text], [{ animated: true }])}.then(() => { ${PLAYED} return playedIn(document.querySelector('#place')); })`);
    expect(alone).not.toEqual([]);
    /* Only a viewer takes taps, and it shows where after a moment. */
    expect(await inPage('/empty', inViewer(text, `playedIn(root).filter((one) => !one.startsWith('oak-tap-'))`))).toEqual(alone);
  });

  test('each scene of a page plays as if it were alone, also the same one twice and with other presets', async () => {
    const texts = [SCENE, SCENE, ...['build', 'walkthrough', 'pulse'].map((preset) => SCENE.replace('scene 1200ms', `${preset} 2s`)), FLOW];
    const options = texts.map((text) => ({ animated: text !== FLOW }));
    const played = (some: readonly string[], ofThem: object[]): Promise<unknown> => inPage('/empty', `${inline(some, ofThem)}.then(() => { ${PLAYED} return [...document.querySelectorAll('#place > div')].map(playedIn); })`);
    const alone = await Promise.all(texts.map((text, n) => played([text], [options[n] ?? {}])));
    expect(await played(texts, options)).toEqual(alone.flat());
  });

  test('a scene that plays once gives back the play button when it ends, and plays again', async () => {
    const label = `player.getAttribute('aria-label')`;
    const seen = await inPage('/empty', inViewer(SCENE, `[${label}, await Promise.all(root.getAnimations().map(({ finished }) => finished)).then(() => new Promise((done) => setTimeout(done))).then(() => ${label}), (player.click(), await viewer.update(${JSON.stringify(SCENE)}), ${label})]`));
    expect(seen).toEqual(['Stop', 'Play', 'Stop']);
  });

  test.each([
    ['hidden and shown while it plays', `place.style.display = 'none'; await seen(); place.style.display = ''`],
    ['moved to another place while it plays', `document.body.appendChild(document.createElement('div')).append(place)`],
    ['hidden and shown again after its end', `await ended(); place.style.display = 'none'; await seen(); place.style.display = ''`],
  ])('a scene that plays once says what it does: %s', async (_name, change) => {
    const label = `player.getAttribute('aria-label')`;
    const code = `(async () => {
      const ended = () => Promise.all(root.getAnimations().map(({ finished }) => finished)).then(seen);
      ${change};
      await seen();
      const first = ${label};
      await ended();
      return [first, ${label}];
    })()`;
    expect(await inPage('/empty', inViewer(SCENE, `await ${code}`))).toEqual(['Stop', 'Play']);
  });

  test('two SVGs of one page do not take the arrow heads of each other', async () => {
    const code = `${inline([FLOW, FLOW, FLOW], [{}, { theme: 'dark' }, {}])}.then(() => {
      const ids = [...document.querySelectorAll('#place [id]')].map(({ id }) => id).filter((id) => id !== 'place');
      const used = [...document.querySelectorAll('#place .oak-edge path')].map((path) => getComputedStyle(path).markerEnd).filter((end) => end !== 'none').map((end) => end.slice(end.indexOf('#') + 1, -2));
      return { repeated: ids.length - new Set(ids).size, arrows: used.length, others: [...document.querySelectorAll('#place > div')].filter((one, n) => !one.querySelector('[id="' + used[n] + '"]')).length };
    })`;
    expect(await inPage('/empty', code)).toEqual({ repeated: 0, arrows: 3, others: 0 });
  });

  test('with the dark theme, only a file with a format has dark text on a light fill', async () => {
    const colours = await inPage(
      '/empty',
      `(async () => {
  const { render, mount } = await import('/dist/index.js');
  const place = document.querySelector('#place');
  const found = [];
  for (const head of ['flow', 'flow format 2']) {
    const text = head + '\\na "A" [fill: "#dfe8ff"]\\n';
    place.innerHTML = (await render(text, { theme: 'dark' })).svg + '<div id="viewer"></div>';
    const viewer = mount(document.querySelector('#viewer'), text, { theme: 'dark' });
    await viewer.update(text);
    for (const root of [place, document.querySelector('#viewer').firstElementChild.shadowRoot]) found.push(getComputedStyle(root.querySelector('.oak-node text')).fill);
    viewer.destroy();
  }
  return found;
})()`,
    );
    expect(colours).toEqual(['rgb(246, 243, 239)', 'rgb(246, 243, 239)', 'rgb(30, 26, 22)', 'rgb(30, 26, 22)']);
  });

  describe('what a person can do', () => {
    const asked = (file: string): number => chrome.requests.filter((url) => url === `/dist/${file}`).length;
    /** Shows a text and gives what the code says, with `root`, `find` (which waits) and `told`. */
    const acting = (text: string, code: string): string => `(async () => { ${SEEN}
      const { mount } = await import('/dist/index.js');
      const place = document.querySelector('#place') ?? document.body;
      const told = [];
      const viewer = mount(place, ${JSON.stringify(text)}, { onTap: (id) => told.push(id), onScenario: ({ id, isAsExpected }) => told.push([id, isAsExpected]), onBody: ({ name }) => told.push(name) });
      await viewer.update(${JSON.stringify(text)});
      const root = place.lastElementChild.shadowRoot;
      const until = async (get) => { for (let n = 0; n < 300; n++) { const found = get(); if (found) return found; await new Promise((done) => setTimeout(done, 20)); } throw new Error('It did not come: ' + get); };
      const find = (selector) => until(() => root.querySelector(selector));
      /** As a mouse does it: the stage catches the pointer, so the click comes from there. */
      const click = (piece) => {
        const { x, y, width, height } = piece.getBoundingClientRect();
        const at = { clientX: x + width / 2, clientY: y + height / 2, bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 };
        root.elementFromPoint(at.clientX, at.clientY).dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
        root.querySelector('.oak-stage').dispatchEvent(new PointerEvent('pointerup', at));
        root.querySelector('.oak-stage').dispatchEvent(new PointerEvent('click', at));
      };
      ${code} })()`;

    test.each([
      ['nothing to touch', FLOW, 0, 0],
      ['a scene', SCENE, 0, 0],
      ['a touch', TOUCH, 1, 0],
      ['the moments of a heat map', HEAT, 1, 0],
      ['a body', BODIES, 0, 1],
    ])('%s: only the parts that the file needs are asked for', async (_name, text, play, body) => {
      const before = [asked('play.js'), asked('body.js')];
      await inPage('/empty', acting(text, `${play ? `await find('.oak-play');` : ''} ${body ? `await find('[data-oak-body]');` : ''} await new Promise((done) => setTimeout(done, 150));`));
      expect([asked('play.js') - (before[0] ?? 0), asked('body.js') - (before[1] ?? 0)]).toEqual([play, body]);
    });

    test('a click on a piece and on a mark, with a pointer that the stage catches', async () => {
      expect(await inPage('/empty', acting(TOUCH, `click(await find('[data-oak-tap="api"]')); await until(() => told.length > 0); return told;`))).toEqual(['api']);
      expect(await inPage('/empty', acting(BODIES, `click(await find('[data-oak-body="order"]')); const box = await find('dialog[open]'); const { x, width } = box.getBoundingClientRect(); return [told, Math.abs(x + width / 2 - document.documentElement.clientWidth / 2) < 2];`))).toEqual([['order'], true]);
    });

    test('for people who ask for less motion a scenario ends too, and nothing runs', async () => {
      const code = acting(SCENARIOS, `await find('.oak-play'); viewer.playScenario('fails'); await until(() => told.length > 0); return [told, root.querySelector('.oak-canvas').getAnimations({ subtree: true }).filter(({ playState }) => playState === 'running').length];`);
      expect(await inPage('/empty', code, { reducedMotion: 'reduce' })).toEqual([[['fails', false]], 0]);
    });

    test('a policy that forbids styles in the page still shows the controls and the window with theirs', async () => {
      const code = (text: string, look: string): string => acting(text, `const bad = []; document.addEventListener('securitypolicyviolation', ({ violatedDirective }) => bad.push(violatedDirective)); ${look}`);
      expect(await inPage('/strict-styles', code(SCENARIOS, `const bar = await find('.oak-play-in'); await seen(); return [getComputedStyle(bar).display, bad];`))).toEqual(['flex', []]);
      expect(await inPage('/strict-styles', code(TOUCH, `const ring = await find('.oak-tap-hint, .oak-tap-focus'); await seen(); return [getComputedStyle(ring).pointerEvents, bad];`))).toEqual(['none', []]);
      expect(await inPage('/strict-styles', code(BODIES, `(await find('[data-oak-body]')).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true })); const box = await find('dialog[open]'); await seen(); return [getComputedStyle(box).borderRadius, bad];`))).toEqual(['12px', []]);
    });

    test('the script loads the same parts, from its own address', async () => {
      const code = `(async () => { const tag = Object.assign(document.createElement('script'), { src: '${chrome.otherOrigin}/dist/oak-format.js' }); tag.setAttribute('data-manual', ''); const loaded = new Promise((done, failed) => { tag.onload = done; tag.onerror = failed; }); document.head.append(tag); await loaded;
        const place = document.querySelector('#place'); oak.mount(place, ${JSON.stringify(SCENARIOS)});
        for (let n = 0; n < 300; n++) { const bar = place.firstElementChild?.shadowRoot.querySelector('.oak-play'); if (bar) return bar.querySelectorAll('.oak-play-tab').length; await new Promise((done) => setTimeout(done, 20)); } return 'nothing'; })()`;
      expect(await inPage('/empty', code)).toBe(2);
    });
  });

  describe('the layout engine', () => {
    const WASM = '/dist/elk.wasm';
    const BRANDS = 'architecture\na "A" [icon: "si:react"]\nb "B" [icon: "si:nestjs"]\na -> b\n';
    /** The file for plugins, which takes the icons of this build and not the published ones. */
    const embedded = (answer = 'get(file)'): string => `import('/dist/embedded.js').then((oak) => {
      const get = ({ url }) => fetch('/dist/icons/' + url.split('/').pop()).then((response) => response.text());
      oak.loadIconsWith(async (file) => ${answer});
      return oak;
    })`;
    /** This type finds its places without the layout engine. */
    const MINDMAP = 'mindmap\nroot Idea\n  One\n';
    const MODULE = `import('/dist/index.js')`;
    const script = (origin: string): string => `new Promise((done, failed) => {
      const tag = Object.assign(document.createElement('script'), { src: '${origin}/dist/oak-format.js', onload: () => done(window.oak), onerror: failed });
      tag.setAttribute('data-manual', '');
      document.head.append(tag);
    })`;
    /** Gives the SVG, or the message of the error. */
    const drawn = (library: string, text: string): string => `(window.library ??= ${library}).then(({ render }) => render(${JSON.stringify(text)})).then(({ svg }) => svg, (error) => error.message)`;
    const WORKERS = `window.names = []; window.Worker = class extends Worker { constructor(url, options) { super(url, options); this.addEventListener('message', () => names.push(options.name), { once: true }); } };`;
    const timesAsked = (): number => chrome.requests.filter((url) => url === WASM).length;

    test.each<[string, keyof typeof PAGES, () => string, string[]]>([
      ['a module, in its worker', '/empty', () => MODULE, ['oak-draw', 'oak-layout']],
      ['a script of another origin, in its worker', '/empty', () => script(chrome.otherOrigin), ['oak-draw', 'oak-layout']],
      ['a module where no worker starts', '/no-workers', () => MODULE, []],
      ['a script of another origin where no worker starts', '/no-workers', () => script(chrome.otherOrigin), []],
      ['a strict policy that allows WebAssembly', '/strict-with-wasm', () => MODULE, []],
    ])('%s: it loads with the first diagram that needs it and draws as in Node', async (_name, path, library, workers) => {
      const { svg } = await render(FLOW, { lang: 'en' });
      await inTab(path, async (tab) => {
        const before = timesAsked();
        await tab.evaluate(WORKERS);
        expect(await tab.evaluate(drawn(library(), MINDMAP))).toContain('<svg');
        expect(timesAsked() - before).toBe(0);
        expect(await tab.evaluate(drawn(library(), FLOW))).toBe(svg);
        await tab.evaluate(drawn(library(), ARCHITECTURE));
        expect(timesAsked() - before).toBe(1);
        expect(await tab.evaluate('names')).toEqual(workers);
      });
    });

    test.each<[keyof typeof PAGES, string[]]>([
      ['/empty', ['oak-draw', 'oak-layout']],
      ['/no-workers', []],
    ])('%s: the file for plugins carries every part but the icons, and draws again after it is closed', async (path, workers) => {
      const [flow, withIcons] = await Promise.all([FLOW, BRANDS].map((text) => render(text, { lang: 'en' })));
      await inTab(path, async (tab) => {
        const before = chrome.requests.length;
        await tab.evaluate(WORKERS);
        expect(await tab.evaluate(drawn(embedded(), FLOW))).toBe(flow?.svg);
        expect(chrome.requests.slice(before)).toEqual(['/dist/embedded.js']);
        expect(await tab.evaluate(drawn(embedded(), BRANDS))).toBe(withIcons?.svg);
        expect(chrome.requests.slice(before + 1).every((url) => /^\/dist\/icons\/\d+\.js$/.test(url))).toBe(true);
        expect(await tab.evaluate('names')).toEqual(workers);
        await tab.evaluate(`library.then(({ close }) => close())`);
        expect(await tab.evaluate(drawn(embedded(), `${FLOW}extra "Extra"\n`))).toContain('Extra');
        expect(await tab.evaluate('names')).toEqual([...workers, ...workers]);
      });
    });

    test.each([
      ['do not come', `Promise.reject(new Error('offline'))`],
      ['were changed on their way', `get(file).then((text) => text.replace('M', 'L'))`],
      ['are another thing', `'<!doctype html>'`],
    ])('in the file for plugins, icons that %s leave a generic one, and they are asked for again', async (_name, answer) => {
      await inTab('/empty', async (tab) => {
        const result = `library.then(({ render }) => render(${JSON.stringify(BRANDS)}, { lang: 'en' })).then(({ svg, warnings }) => [svg.includes('id="si-'), warnings])`;
        await tab.evaluate(`window.library = ${embedded(`window.isBack ? get(file) : ${answer}`)}; undefined`);
        expect(await tab.evaluate(result)).toEqual([false, [TEXTS.en.noIcons]]);
        await tab.evaluate('window.isBack = true');
        expect(await tab.evaluate(result)).toEqual([true, []]);
      });
    });

    test.each(['/empty', '/no-workers'] as const)('%s: says that its file did not load, and draws once the file is there', async (path) => {
      await inTab(path, async (tab) => {
        chrome.missing.add(WASM);
        try {
          expect(await tab.evaluate(drawn(MODULE, FLOW))).toBe(TEXTS.en.notLoaded);
        } finally {
          chrome.missing.delete(WASM);
        }
        expect(await tab.evaluate(drawn(MODULE, FLOW))).toContain('<svg');
      });
    });

    test('a policy that forbids WebAssembly gives the error of a file that did not load', async () => {
      expect(await inPage('/strict', drawn(MODULE, FLOW))).toBe(TEXTS.en.notLoaded);
    });
  });
});
