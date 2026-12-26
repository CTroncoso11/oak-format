/** The controls under a drawing. They ask for their own width and not for that of the page: a viewer can be in a narrow column. */
export const PLAY_CSS = `
.oak-play { container-type: inline-size; font-size: 13px; }
.oak-play-in { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid var(--line, #E3DFDA); }
.oak-play-row, .oak-play-moment { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.oak-play :is(button, select) { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 5px 12px; border: 1px solid var(--line, #E3DFDA); border-radius: 8px; background: var(--surface, #FFFFFF); color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
.oak-play button:hover { background: var(--soft, #F7F2EC); }
.oak-play button[aria-pressed="true"] { border-color: var(--accent, #C33C00); box-shadow: inset 0 0 0 1px var(--accent, #C33C00); }
.oak-play :is(button, select, input):focus-visible { outline: 2px solid var(--accent, #C33C00); outline-offset: 2px; }
.oak-play svg { flex: none; width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.oak-play select { display: none; }
.oak-play-status { display: flex; flex: 1 1 200px; align-items: center; gap: 6px; min-height: 34px; overflow-wrap: anywhere; }
.oak-play-good { color: var(--ok, #2F7D4F); }
.oak-play-bad { color: var(--risk, #B5123E); }
.oak-play-data { color: var(--muted, #655F59); overflow-wrap: anywhere; }
.oak-play input { flex: 1 1 140px; max-width: 360px; height: 34px; margin: 0; accent-color: var(--accent, #C33C00); cursor: pointer; }
.oak-play output { min-width: 3ch; font-weight: 700; font-variant-numeric: tabular-nums; }
@container (max-width: 560px) {
  .oak-play select { display: block; flex: 1 1 160px; min-width: 0; font-size: 16px; }
  .oak-play .oak-play-tab { display: none; }
  .oak-play :is(button, select) { min-height: 44px; }
  .oak-play input { max-width: none; height: 44px; }
}
@media print { .oak-play { display: none; } }
`;
