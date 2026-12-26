/** The marks that open a body, and the window that shows it. */
export const BODY_CSS = `
[data-oak-body] { cursor: pointer; outline: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
[data-oak-body]:is(:hover, :focus-visible) > rect:first-of-type { stroke: var(--accent, #C33C00); stroke-width: 2px; }
.oak-body-dialog { box-sizing: border-box; width: min(640px, calc(100vw - 24px)); max-height: min(80vh, 720px); margin: auto; padding: 0; border: 1px solid var(--line, #E3DFDA); border-radius: 12px; background: var(--surface, #FFFFFF); color: var(--ink, #1E1A16); font: 14px/1.45 "Lato", "Segoe UI", Arial, sans-serif; overflow: hidden; }
.oak-body-dialog::backdrop { background: rgb(20 16 12 / .45); }
.oak-body-box { display: flex; flex-direction: column; max-height: inherit; }
.oak-body-dialog header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 14px 12px 8px 16px; }
.oak-body-dialog h2 { margin: 0; color: inherit; font-size: 1.05rem; line-height: 1.3; overflow-wrap: anywhere; }
.oak-body-dialog p { margin: 2px 0 0; color: var(--muted, #655F59); font-size: .8rem; overflow-wrap: anywhere; }
.oak-body-dialog .oak-body-wrong { margin: 0 16px 8px; padding: 8px 12px; border: 1px solid var(--risk, #B5123E); border-radius: 8px; color: inherit; font-size: .85rem; }
.oak-body-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 0 16px 10px; }
.oak-body-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-right: auto; }
.oak-body-dialog button { min-height: 34px; padding: 4px 12px; border: 1px solid var(--line, #E3DFDA); border-radius: 8px; background: none; color: inherit; font: inherit; font-size: 13px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.oak-body-dialog button:hover { background: var(--soft, #F7F2EC); }
.oak-body-dialog button[aria-pressed="true"] { border-color: var(--accent, #C33C00); box-shadow: inset 0 0 0 1px var(--accent, #C33C00); font-weight: 700; }
.oak-body-dialog :is(button, summary, .oak-body-content):focus-visible { outline: 2px solid var(--accent, #C33C00); outline-offset: 2px; }
.oak-body-dialog .oak-body-content:focus-visible { outline-offset: -3px; }
.oak-body-dialog .oak-body-close { flex: none; width: 34px; padding: 0; border: 0; font-size: 20px; line-height: 1; }
.oak-body-content { flex: 1 1 auto; min-height: 0; overflow: auto; border-top: 1px solid var(--line, #E3DFDA); font: 13px/1.6 "Cascadia Mono", Consolas, Menlo, monospace; user-select: text; -webkit-user-select: text; }
.oak-body-lines { padding: 10px 0; counter-reset: line; }
.oak-body-lines > code { display: block; padding: 0 16px 0 52px; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; counter-increment: line; }
.oak-body-lines > code::before { content: counter(line); float: left; width: 28px; margin-left: -40px; color: var(--muted, #655F59); text-align: right; user-select: none; }
.oak-body-lines > code:empty::after { content: "\\200b"; }
.oak-body-key { color: #8C3A12; }
.oak-body-string { color: #2C6A1E; }
.oak-body-number { color: #00607A; }
.oak-body-word { color: #7B3F8F; }
.oak-body-comment, .oak-body-count { color: var(--muted, #655F59); }
.oak-theme-dark .oak-body-key { color: #FF9A66; }
.oak-theme-dark .oak-body-string { color: #92D277; }
.oak-theme-dark .oak-body-number { color: #6FC7E0; }
.oak-theme-dark .oak-body-word { color: #D59BE6; }
.oak-body-mask { color: var(--muted, #655F59); font-weight: 700; letter-spacing: .08em; }
.oak-body-content ul { margin: 0; padding: 0 0 0 18px; list-style: none; }
.oak-body-content .oak-body-tree { padding: 10px 16px; }
.oak-body-content li { margin: 0; overflow-wrap: anywhere; }
.oak-body-leaf { padding-left: 16px; }
.oak-body-content summary { cursor: pointer; }
.oak-body-content table { width: 100%; border-collapse: collapse; }
.oak-body-content :is(th, td) { padding: 6px 12px; border-bottom: 1px solid var(--line, #E3DFDA); text-align: left; vertical-align: top; }
.oak-body-content th { position: sticky; top: 0; background: var(--soft, #F7F2EC); white-space: nowrap; }
.oak-body-content .oak-body-right { text-align: right; font-variant-numeric: tabular-nums; }
.oak-body-dialog .oak-body-more { margin: 8px 16px; }
@media (max-width: 600px) {
  .oak-body-dialog { width: 100vw; max-width: 100vw; max-height: 85vh; margin: auto 0 0; border-radius: 16px 16px 0 0; }
  .oak-body-bar:has(.oak-body-act + .oak-body-act) .oak-body-tabs { flex: 1 1 100%; }
  .oak-body-dialog button { min-height: 44px; }
  .oak-body-dialog .oak-body-close { width: 44px; }
}
`;
