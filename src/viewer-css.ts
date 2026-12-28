import { TEXT_RESET } from './css-text.ts';

/** The frame around the drawing. Its colours are the ones of the drawing's theme. */
export const VIEWER_CSS = `
:host { display: block; color-scheme: light; }
:host([hidden]) { display: none; }
.oak-view { ${TEXT_RESET} position: relative; display: flex; flex-direction: column; gap: 10px; height: 100%; font: 14px/1.45 "Lato", "Segoe UI", Arial, sans-serif; color: var(--ink, #1E1A16); }
.oak-view.is-solid { box-sizing: border-box; padding: 16px; border-radius: 4px; background: var(--paper); }
.oak-view .page-header:empty, .oak-view .legend:empty { display: none; }
.oak-view .page-header h1 { font-size: 1.35rem; line-height: 1.25; text-wrap: balance; }
.oak-view .page-header .lead { font-size: .9rem; max-width: 70ch; }
.oak-view .kicker { font-size: .75rem; }
.oak-view .legend { font-size: .78rem; gap: 6px 18px; }
.oak-view .legend svg { width: 34px; height: 12px; }
.oak-frame { position: relative; flex: 1 1 auto; min-height: 0; }
.oak-stage { position: relative; overflow: hidden; height: 100%; border-radius: 4px; user-select: none; -webkit-user-select: none; }
.oak-stage.is-live { cursor: grab; touch-action: pan-x pan-y; }
.oak-stage.is-live.is-zoomed { touch-action: none; }
.oak-stage.is-live.is-moving { cursor: grabbing; }
.oak-stage:focus-visible, .oak-bar button:focus-visible { outline: 2px solid var(--accent, #C33C00); outline-offset: 2px; }
.oak-stage:focus-visible { outline-offset: -2px; }
.oak-size { margin: 0 auto; width: 100%; max-height: 85vh; }
.oak-canvas { position: absolute; left: 0; top: 0; transform-origin: 0 0; content-visibility: auto; }
.oak-canvas.is-turning { content-visibility: visible; }
.oak-canvas svg { display: block; width: 100%; height: 100%; }
.oak-stage.is-moving .oak-canvas { will-change: transform; }
.oak-bar { position: absolute; top: 6px; right: 6px; display: flex; gap: 2px; padding: 3px; border: 1px solid var(--line, #E3DFDA); border-radius: 8px; background: var(--surface, #FFFFFF); }
.oak-bar button { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 5px; background: none; color: inherit; cursor: pointer; }
.oak-bar button:hover { background: var(--soft, #F7F2EC); }
.oak-bar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.oak-problems { padding: 10px 14px; border: 1px solid #B5123E; border-radius: 4px; background: #FDF3F5; color: #1E1A16; overflow-wrap: anywhere; user-select: text; }
.oak-problems-title { font-weight: 700; color: #8E0C2F; }
.oak-problems ul { margin: 4px 0 0; padding: 0; list-style: none; }
.oak-problems li { margin: 0; }
.oak-problems li + li { margin-top: 4px; }
.oak-hint { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
[hidden] { display: none !important; }
@media (hover: hover) {
  .oak-bar { opacity: 0; }
  .oak-frame:hover .oak-bar, .oak-frame:focus-within .oak-bar { opacity: 1; }
}
@media (hover: none) {
  .oak-frame { display: flex; flex-direction: column; gap: 6px; }
  .oak-stage { flex: 1 1 auto; }
  .oak-bar { position: static; align-self: flex-end; }
  .oak-bar button { width: 40px; height: 40px; }
}
@media (prefers-reduced-motion: no-preference) {
  .oak-bar { transition: opacity .15s ease-out; }
}
/* No script runs when the paper gives another width, so there the whole drawing finds its place alone. */
@media print {
  :host { height: auto !important; }
  .oak-view { height: auto; break-inside: avoid; }
  .oak-stage { height: auto; }
  .oak-size, .oak-bar { display: none; }
  .oak-canvas { position: static; height: auto !important; max-width: 100%; margin: 0 auto; transform: none !important; content-visibility: visible; }
  .oak-canvas svg { height: auto; }
}
`;
