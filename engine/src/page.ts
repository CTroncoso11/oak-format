import type { DiagramSpec, RenderedDiagram } from './types.js';
import { esc, withPageIds } from './svg.js';
import { htmlDoc } from './theme.js';
import { sheetWidth } from './render/page.js';
import { sheetLook } from './render/page-look.js';

export function diagramHeader(spec: Pick<DiagramSpec, 'title' | 'kicker' | 'lead'>): string {
  if (!spec.title && !spec.kicker && !spec.lead) return '';
  return (
    '<header class="page-header">' +
    (spec.kicker ? `<div class="kicker">${esc(spec.kicker)}</div>` : '') +
    (spec.title ? `<h1>${esc(spec.title)}</h1>` : '') +
    (spec.lead ? `<div class="lead">${esc(spec.lead)}</div>` : '') +
    '</header>'
  );
}

/** In a sheet the page of the drawing goes on behind its heading and its legend. The canvas of an editor has no sheet. */
const PAGE_SHEET_CSS =
  'body:not(.oak-free,.oak-edit) .oak-page-sheet{overflow:hidden}.oak-page-sheet>:is(.page-header,.legend){position:relative;z-index:1}.oak-page-sheet>.page-header :is(h1,.kicker,.lead){font-family:inherit}' +
  '.oak-bg-transparent .oak-page-sheet{background:transparent!important}' +
  'body:not(.oak-free,.oak-edit) .oak-page-sheet>svg.oak-page{overflow:visible}body:not(.oak-free,.oak-edit) .oak-page-sheet>svg>.oak-page-back{clip-path:none}' +
  'body:not(.oak-free,.oak-edit) .oak-page-sheet [data-layer="base"]{display:none}body:not(.oak-free,.oak-edit) .oak-page-sheet :is([data-layer="aura"],[data-layer="pattern"]){x:-4000px;y:-4000px;width:calc(100% + 8000px);height:calc(100% + 8000px)}';

function diagramSheet(spec: DiagramSpec, rendered: RenderedDiagram): string {
  if (spec.pageLook) {
    const { back, texts } = sheetLook(spec.pageLook);
    const dressed = (html: string): string => (texts === '' ? html : html.replace(/ class="(?:page-header|legend)"/, (found) => `${found} style="${texts}"`));
    return `<div class="oak-sheet oak-page-sheet" style="width:${sheetWidth(rendered.width)}px${back === '' ? '' : `;${back}`}"><style>${PAGE_SHEET_CSS}</style>${dressed(diagramHeader(spec))}${rendered.svg}${dressed(rendered.legend)}</div>`;
  }
  return `<div class="oak-sheet" style="width:${sheetWidth(rendered.width)}px">${diagramHeader(spec)}${rendered.svg}${rendered.legend}</div>`;
}

export function diagramPageHtml(spec: DiagramSpec, rendered: RenderedDiagram): string {
  return htmlDoc({ title: esc(spec.title ?? spec.type), body: diagramSheet(spec, rendered), bodyClass: 'oak-diagram' });
}

export interface SheetPage {
  id: string;
  name: string;
  spec: DiagramSpec;
  rendered: RenderedDiagram;
}

const PAGES_CSS = `
.oak-pages-bar{position:sticky;top:0;z-index:1;background:#FFFFFF;border-bottom:1px solid var(--line);padding:10px 16px 0}
.oak-pages-title{font-size:9pt;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);font-weight:700;margin-bottom:8px}
.oak-tabs{display:flex;gap:4px;flex-wrap:wrap}
.oak-tabs button{font:inherit;font-size:9.5pt;color:var(--muted);background:var(--soft);border:1px solid var(--line);border-bottom:none;border-radius:4px 4px 0 0;padding:6px 14px;cursor:pointer}
.oak-tabs button[aria-selected="true"]{background:#FFFFFF;color:var(--navy);font-weight:700;box-shadow:inset 0 2px 0 var(--brand)}
.oak-panel{display:none}
.oak-panel.on,body.oak-measure .oak-panel{display:block}
@media print{.oak-pages-bar{display:none}.oak-panel{display:block}}
`;

const PAGES_SCRIPT = `(function(){
var tabs=[].slice.call(document.querySelectorAll('.oak-tabs button')),panels=[].slice.call(document.querySelectorAll('.oak-panel'));
function show(i){tabs.forEach(function(t,j){t.setAttribute('aria-selected',String(j===i))});panels.forEach(function(p,j){p.classList.toggle('on',j===i)});try{history.replaceState(null,'','#'+panels[i].id)}catch(e){}}
tabs.forEach(function(t,i){t.addEventListener('click',function(){show(i)})});
var h=location.hash.slice(1),k=0;panels.forEach(function(p,j){if(p.id===h)k=j});show(k);
function size(){document.body.classList.add('oak-measure');var css=panels.map(function(p,i){var b=p.querySelector('.oak-sheet').getBoundingClientRect();return '@page pg-'+i+'{size:'+Math.ceil(b.width)+'px '+(Math.ceil(b.height)+1)+'px;margin:0}'}).join('');document.body.classList.remove('oak-measure');var s=document.createElement('style');s.textContent=css;document.head.appendChild(s)}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(size);else size();
})();`;

/**
 * The heads, the shadows and the gradients of a page need ids that no page before it has. The drawing of a file without
 * `format` stays as it is while no other page paints with the same ids.
 */
function withOwnIds(pages: readonly SheetPage[]): SheetPage[] {
  const painted = new Set<string>();
  return pages.map((page, i) => {
    const { spec, rendered } = page;
    const used = [...rendered.svg.matchAll(/url\(#([^)]+)\)/g)].map(([, id = '']) => id);
    const apart = i > 0 && (spec.format !== undefined || used.some((id) => painted.has(id)));
    for (const id of used) painted.add(id);
    return apart ? { ...page, rendered: { ...rendered, svg: withPageIds(rendered.svg, i + 1) } } : page;
  });
}

/** One document with a tab per page on screen; when printed, one PDF page per diagram, each sized to its sheet. */
export function pagesHtml(title: string | undefined, pages: readonly SheetPage[]): string {
  const heading = title ? `<div class="oak-pages-title">${esc(title)}</div>` : '';
  const tabs = pages.map((p, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-controls="${esc(p.id)}">${esc(p.name)}</button>`).join('');
  const panels = withOwnIds(pages)
    .map((p, i) => `<section class="oak-panel${i === 0 ? ' on' : ''}" id="${esc(p.id)}" role="tabpanel" style="page:pg-${i}">${diagramSheet(p.spec, p.rendered)}</section>`)
    .join('');
  return htmlDoc({
    title: esc(title ?? pages[0]?.name ?? 'pages'),
    body: `<nav class="oak-pages-bar">${heading}<div class="oak-tabs" role="tablist">${tabs}</div></nav>${panels}`,
    bodyClass: 'oak-diagram oak-pages',
    extraCss: PAGES_CSS,
    script: PAGES_SCRIPT,
  });
}
