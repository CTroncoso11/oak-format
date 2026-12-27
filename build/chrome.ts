import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { ROOT, findPackage } from './engine.ts';

export interface Tab {
  goto(url: string): Promise<unknown>;
  evaluate(code: string): Promise<unknown>;
  emulateMedia(options: { reducedMotion?: 'reduce' | 'no-preference'; media?: 'print' }): Promise<void>;
  waitForFunction(code: string): Promise<{ jsonValue(): Promise<unknown> }>;
  close(): Promise<void>;
}

/** The part of playwright this package uses. */
interface Browser {
  version(): string;
  newPage(options?: { reducedMotion?: 'reduce' }): Promise<Tab>;
  close(): Promise<void>;
}

export interface Chrome {
  browser: Browser;
  /** Address of the served files, without a slash at the end. */
  origin: string;
  /** The same files at an address that is another origin for the browser, like a CDN. */
  otherOrigin: string;
  /** The addresses that the browser has asked for. */
  requests: string[];
  /** Addresses that the server answers as if there was no file. */
  missing: Set<string>;
  close(): Promise<void>;
}

const TYPES: Readonly<Record<string, string>> = { '.js': 'text/javascript', '.wasm': 'application/wasm' };

const playwright = findPackage('playwright');

export const hasPlaywright = playwright !== undefined;

/** Opens Chrome without a window, and a server with this folder and the `served` texts, by their address. */
export async function openChrome(served: Readonly<Record<string, string>>): Promise<Chrome> {
  if (playwright === undefined) throw new Error('Playwright is not installed.');
  const { chromium }: { chromium: { launch(options: { channel: string }): Promise<Browser> } } = createRequire(import.meta.url)(playwright);
  const browser = await chromium.launch({ channel: 'chrome' });
  const requests: string[] = [];
  const missing = new Set<string>();
  const server = createServer(({ url = '/' }, response) => {
    requests.push(url);
    response.setHeader('Content-Type', TYPES[extname(url)] ?? 'text/html; charset=utf-8');
    response.setHeader('Access-Control-Allow-Origin', '*');
    if (missing.has(url)) return response.writeHead(404).end();
    const text = served[url];
    if (text !== undefined) response.end(text);
    else createReadStream(join(ROOT, url)).on('error', () => response.writeHead(404).end()).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' ? address?.port : '';
  return {
    browser,
    origin: `http://127.0.0.1:${port}`,
    otherOrigin: `http://localhost:${port}`,
    requests,
    missing,
    async close() {
      await browser.close();
      server.closeAllConnections();
      server.close();
    },
  };
}
