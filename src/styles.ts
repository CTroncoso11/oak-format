const shared = new Map<string, CSSStyleSheet>();

/** A built stylesheet only serves the document that made it, and an app can show a viewer in another window. */
const canShare = (root: ShadowRoot): boolean => root.ownerDocument === document && 'adoptedStyleSheets' in root && 'replaceSync' in CSSStyleSheet.prototype;

function sheetOf(css: string): CSSStyleSheet {
  const known = shared.get(css);
  if (known) return known;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  shared.set(css, sheet);
  return sheet;
}

/**
 * Dresses a shadow root. Built stylesheets are shared by every diagram of the page and are not stopped by a content
 * policy that forbids inline styles; `own` styles belong to one drawing and are not kept.
 */
export function dress(root: ShadowRoot, common: readonly string[], own: readonly string[]): void {
  if (canShare(root)) {
    const mine = own.map((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      return sheet;
    });
    root.adoptedStyleSheets = [...common.map(sheetOf), ...mine];
    return;
  }
  for (const child of [...root.children]) if (child.localName === 'style') child.remove();
  for (const css of [...common, ...own]) {
    const style = document.createElement('style');
    style.textContent = css;
    root.append(style);
  }
}

/** Adds the styles of a part that was loaded later. */
export function addStyles(root: ShadowRoot, css: string): void {
  if (canShare(root)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheetOf(css)];
    return;
  }
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);
}

/** Turns `style="…"` into the same styles set by script, which a strict content policy allows. */
export function ownStyles(root: ParentNode): void {
  for (const element of root.querySelectorAll('[style]')) {
    if (!(element instanceof HTMLElement || element instanceof SVGElement)) continue;
    const css = element.getAttribute('style') ?? '';
    element.removeAttribute('style');
    element.style.cssText = css;
  }
}
