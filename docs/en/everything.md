# Everything you can do

The map of Oak, ordered by what you want. Each row has one short piece of code and a link to the place that explains it.

- [The thirteen types](#the-thirteen-types)
- [Write the pieces](#write-the-pieces)
- [Connect](#connect)
- [Make it look good](#make-it-look-good)
- [Make it move](#make-it-move)
- [Data and people](#data-and-people)
- [Write less and share](#write-less-and-share)
- [Use it in your code](#use-it-in-your-code)
- [What Oak does not do](#what-oak-does-not-do)

The code in a row is a piece, not a whole file. The column “Format” says which number goes at the end of the first line, as in `flow right format 3`. A dash means that no number is needed. In a new file you can always write [`format 4`](README.md#which-format-do-i-write).

## The thirteen types

The first line of the file says which kind of diagram it is.

| I want to show | I write | Format | Read |
|---|---|---|---|
| steps and decisions | `flow right` | — | [Flow](types/flow.md) |
| an activity diagram (UML) | `send-signal tell "Order paid"` | — | [Activity](types/flow.md#activity-diagrams-uml) |
| a flow chart (ISO) | `document bill "Invoice"` | — | [Flow charts](types/flow.md#flow-charts-iso) |
| a data flow diagram | `dfd-store orders "Orders"` | — | [DFD](types/flow.md#data-flow-dfd) |
| a BPMN process | `bpmn-gateway ok [marker: exclusive]` | — | [BPMN](types/flow.md#bpmn) |
| systems and where they run | `architecture right` | — | [Architecture](types/architecture.md) |
| a C4 diagram | `shop "Shop" [kind: system]` | — | [C4](types/architecture.md#c4-diagrams) |
| a deployment diagram | `zone vm "Server" [kind: deployment-node]` | — | [Deployment](types/architecture.md#deployment) |
| who talks to whom, in order | `sequence` | — | [Sequence](types/sequence.md) |
| tables and keys | `er` | — | [Entity–relationship](types/er.md) |
| Chen notation | `entity buys "buys" [kind: relationship]` | — | [Chen](types/er.md#chen-notation) |
| classes and objects | `class` | — | [Class](types/class.md) |
| use cases | `class pay "Pay" [kind: usecase]` | — | [Use case](types/class.md#use-case-diagrams) |
| components | `class cart "Cart" [kind: component]` | — | [Component](types/class.md#component-diagrams) |
| the states of one thing | `state` | — | [State](types/state.md) |
| tasks and dates | `gantt` | — | [Gantt](types/gantt.md) |
| an idea and its branches | `mindmap` | — | [Mind map](types/mindmap.md) |
| branches and merges | `gitgraph` | — | [Git graph](types/gitgraph.md) |
| bars, lines and areas | `chart bar` | — | [Chart](types/chart.md#choose-a-kind) |
| parts of a total | `chart donut` | — | [Parts of a total](types/chart.md#parts-of-a-total) |
| combo, scatter, radar, funnel, heatmap | `chart funnel format 3` | 3 | [Charts of format 3](types/chart.md#the-kinds-of-format-3) |
| a sketch of a screen | `wireframe` | — | [Wireframe](types/wireframe.md) |
| how an amount is shared out | `sankey right format 3` | 3 | [Sankey](types/sankey.md) |
| a queue of events and who reads it | `topic orders "Orders" format 3` | 3 | [Topic](types/topic.md) |
| several diagrams in one file | `pages "Shop"` | — | [Pages](pages.md) |

The chart kinds are `bar`, `hbar`, `stacked`, `line`, `area`, `pie`, `donut`, `combo`, `scatter`, `radar`, `funnel` and `heatmap`.

## Write the pieces

| I want | I write | Format | Read |
|---|---|---|---|
| a piece with a text | `api "Orders API"` | — | [Pieces](language.md#pieces) |
| a technology with its logo | `db "Orders" [tech: postgres]` | — | [Technologies](icons.md#technologies) |
| an icon | `mail "Mail" [icon: mail]` | — | [Icons](icons.md#the-built-in-icons) |
| an icon of my own | `icon box "<svg viewBox='0 0 24 24'>…</svg>"` | 2 | [Your own icons](icons.md#your-own-icons) |
| logos in their colours | `iconColor brand` | — | [Colour of the icons](icons.md#colour-of-the-icons) |
| areas inside areas | `zone cloud "Cloud"` | — | [Zones](types/architecture.md#zones) |
| lanes | `lane shop "Shop"` | — | [A flow](types/flow.md#how-to-write-it) |
| a title and a text above | `title "Orders"`, `kicker "04"`, `lead "How it moves."` | — | [Whole diagram](language.md#lines-about-the-whole-diagram) |
| no legend, or another language | `legend off`, `lang es` | — | [Whole diagram](language.md#lines-about-the-whole-diagram) |
| something planned or in danger | `[status: prop]`, `[status: risk]` | — | [Status](styles.md#status) |
| a note that is drawn | `note n1 "Check this"` | — | [Notes](shapes-and-comments.md#notes-that-are-part-of-the-diagram) |
| a shape anywhere: arrow, brace, callout… | `shape s1 callout "Here" @ 40,0` | — | [All the shapes](shapes-and-comments.md#all-the-shapes) |
| a table or a list drawn by hand | `shape t table [rows: [[A, B], [1, 2]], header] @ 0,0` | — | [Tables and lists](shapes-and-comments.md#tables-lists-containers-and-charts) |
| a comment that is not drawn | `comment c1 "Ask Ana" [on: pay] @ 0,0` | — | [Review comments](shapes-and-comments.md#review-comments) |
| a note only for me | `# text` | — | [Comments](language.md#comments) |

## Connect

| I want | I write | Format | Read |
|---|---|---|---|
| one way, or both ways | `a -> b`, `a <-> b` | — | [Connections](language.md#connections) |
| a text on the line | `a -> b : pays` | — | [Connections](language.md#connections) |
| several in one line | `a -> b -> c` | 4 | [Chains](format4.md#chains) |
| what the line means | `[kind: async]` | — | [Kinds of connection](types/flow.md#connections) |
| dashed, dotted, thick, coloured | `[dashed]`, `[line: dotted]`, `[thick]`, `[color: blue]` | — | [Lines](styles.md#connections) |
| other ends | `[start: circle, end: diamond]` | — | [Ends of a line](style-fields.md#the-ends-of-a-line) |
| crow's feet | `users \|\|..o{ orders` | — | [Relations](types/er.md#relations) |
| class relations | `Car --\|> Vehicle` | — | [Relations](types/class.md#relations) |
| a small text at each end | `[fromCard: "1", toCard: "*"]` | — | [Connections](types/flow.md#connections) |
| blocks in a sequence | `alt "paid"` … `else "no"` … `end` | — | [Blocks](types/sequence.md#blocks) |

## Make it look good

### Colours and lines

| I want | I write | Format | Read |
|---|---|---|---|
| my colours in a piece | `[fill: "#e0f2fe", stroke: "#2f6db5"]` | — | [Colours](styles.md#colours-of-a-piece) |
| a colour you can see through | `[fill: "#2f6db540"]` | — | [Transparent](style-fields.md#transparent-colours) |
| the text | `[textColor: "#1e1a16", font: mono, fontSize: 16, align: left, valign: top]` | — | [Text](styles.md#text-of-a-piece) |
| a shadow, or a turn | `[shadow: deep, rotate: -6]` | — | [Shadow and turn](styles.md#shadow-and-turn) |
| corners, borders, gradients, see through | `[radius: 14, weight: 3, fillTo: "#ffb787", fillAngle: 0, opacity: 0.6]` | 2 | [Borders and gradients](styles.md#corners-borders-and-gradients) |
| a shadow of my own | `[shadowColor: red, shadowX: 0, shadowY: 6, shadowBlur: 18, shadowOpacity: 0.3]` | 2 | [Your own shadow](style-fields.md#your-own-shadow) |
| dashes and arrow heads | `[dash: [8, 4], headSize: 1.6]` | 2 | [Lines and heads](style-fields.md#thick-lines-dashes-and-heads) |
| out of focus, or lit | `set api [blur: 6]`, `[glow: 12]` | 4 | [Blur and glow](style-fields.md#blur-and-glow) |
| a complete look, ready | `style .card [radius: 14, shadow: soft]` | 2 | [Looks to copy](looks.md) |
| dark or print | `render(text, { theme: 'dark' })` | — | [Theme](styles.md#theme-and-background) |
| a colour for light and for dark | `palette teal "#d7eef2" "#0e3b45"`, in a package | 4 | [Two tones](style-fields.md#a-palette-with-two-tones) |

### Places

The engine places everything. Use these only when you want another result.

| I want | I write | Format | Read |
|---|---|---|---|
| the direction | `flow down` | — | [Direction](layout.md#direction-and-proportion) |
| a wider or taller drawing | `aspect 2` | — | [Proportion](layout.md#direction-and-proportion) |
| another order | write `ok -> pack` before `ok -> sorry` | — | [Order of the lines](layout.md#the-order-of-the-lines) |
| a fixed place | `api "API" @ 280,0` | — | [Fixed positions](layout.md#fixed-positions) |
| a square, curved or straight line | `[route: curved]` | — | [Shape of a line](layout.md#the-shape-of-a-line) |
| the sides and the points of a line | `[exit: right, enter: top, via: [200 40]]` | — | [Routes by hand](layout.md#routes-by-hand) |

## Make it move

### Ready movements and scenes

| I want | I write | Format | Read |
|---|---|---|---|
| all the pieces, one after another | `animate build` | — | [`build`](animation.md#build-one-piece-after-another) |
| a guided visit | `animate walkthrough` | — | [`walkthrough`](animation.md#walkthrough-a-guided-visit) |
| connections that move | `animate pulse` | — | [`pulse`](animation.md#pulse-it-is-alive) |
| a story with actions | `animate scene` | 2 | [`scene`](animation.md#scene-something-happens) |
| one total time, once or without end | `animate build 8s once`, `loop` | — | [The animate block](animation.md#the-animate-block) |
| steps with a text | `step a -> b : "Pay" hold 2s` | — | [Steps](animation.md#steps) |
| one arrow that moves | `[motion: dot, speed: fast]`; also `dashes`, `glow`, `none` | — | [One arrow](animation.md#one-arrow-that-moves) |
| which way it moves | `[travel: both]`; also `forward`, `back` | 2 | [One arrow](animation.md#one-arrow-that-moves) |
| packets that pass without end | `a -> b [carry: order, every: 900ms]` | 2 | [Packets](scenes.md#packets) |
| the look of a packet | `[icon: mail, color: teal, size: 20, shape: diamond, trail]` | 2 | [Packets](scenes.md#packets) |
| a piece that moves all the time | `[motion: beat]` | 2 | [Your own animations](scenes.md#your-own-animations) |
| the points of an animation | `at 50% [scale: 1.1, ease: out]` | 2 | [Your own animations](scenes.md#your-own-animations) |
| sparks | `motion win 1s [burst: 12]` | 3 | [Sparks](effects.md#sparks) |
| the colour and figure of the sparks | `[burstColor: amber, burstFigure: star]` | 4 | [Sparks](effects.md#sparks) |
| rings and a band of light | `motion w 1s [ripple: 2, shine]` | 4 | [Rings and light](effects.md#rings-and-light) |
| a cascade | the same indentation, with `[delay: 200ms]` | 2 | [One behind another](transitions.md#one-behind-another) |
| one piece in the place of another | `hide old [with: slide-up]`, `show new [with: slide-up]` | 2 | [Change of version](transitions.md#one-goes-out-and-another-comes-in) |
| a soft change of page | `transition pages slide`; also `fade`, `zoom` or my own | 4 | [Between pages](transitions.md#from-one-page-to-another) |

The fields that a point of an animation can change are `scale`, `scaleX`, `scaleY`, `rotate`, `x`, `y`, `opacity`, `fill`, `stroke`, `textColor`, `color`, `weight`, `radius`, `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity`, `blur`, `glow` and `ease`. `scaleX` and `scaleY` need `format 3`, and `blur` and `glow` need `format 4`.

The ready ways to show and hide are `fade`, `grow`, `draw`, `slide-left`, `slide-right`, `slide-up` and `slide-down`. The easings are `linear`, `in`, `out`, `smooth`, `back` or four numbers.

### The actions of a step

These are all the actions. Each one is a line below a `step`.

| I want to | I write | Format | Read |
|---|---|---|---|
| make a packet travel | `send order a -> b -> c [count: 3]` | 2 | [Long ways](scenes.md#long-ways-and-many-packets) |
| play an animation | `play beat on api [times: 2]` | 2 | [Actions](scenes.md#the-actions-of-a-step) |
| change the look | `set api [stroke: red, line: dashed]` | 2 | [Actions](scenes.md#the-actions-of-a-step) |
| make one piece appear, soft or fast | `show api [with: grow, over: 600ms, ease: back]` | 2 | [How long and how soft](transitions.md#how-long-and-how-soft) |
| take one piece away | `hide api [with: fade]` | 2 | [Show and hide](scenes.md#show-and-hide) |
| count a number | `count sales 0 -> 900 [with: wheel]` | 3 | [Count](scenes.md#count-a-number) |
| write a text | `write api "Paid" [with: type]` | 3 | [Write](scenes.md#write-a-text) |
| move the view | `camera api [zoom: 1.8]`, `camera follow order`, `camera all` | 3 | [Camera](scenes.md#move-the-view) |
| add a row | `insert orders 1003, Bag, 30, paid` | 3 | [Data actions](data.md#actions-that-change-data) |
| change a row | `update orders 1002 [state: paid]` | 3 | [Data actions](data.md#actions-that-change-data) |
| take a row away | `delete orders 1002` | 3 | [Data actions](data.md#actions-that-change-data) |
| mark some rows | `select orders [state: paid]` | 3 | [Data actions](data.md#actions-that-change-data) |
| change a packet | `data order "POST /charges" [id: 7]` | 3 | [Packets with fields](interaction.md#packets-with-fields) |
| change a datum of a case | `value stock 2` | 3 | [Live data](interaction.md#data-that-live-in-the-drawing) |
| run an effect | `run fail on api` | 4 | [Effects](effects.md#run-it-where-you-want) |

## Data and people

### Data

| I want | I write | Format | Read |
|---|---|---|---|
| a table of data | `dataset orders`, `columns id number, state text`, `row 1, paid` | 3 | [Table](data.md#a-table-of-data) |
| a box that shows its rows | `[table: orders, rows: 5]` | 3 | [Live table](data.md#a-live-table-in-a-box) |
| a chart from the data | `data orders [by: product, sum: total]` | 3 | [Chart from data](types/chart.md#a-chart-from-data) |
| a chart beside the boxes | `shape s chart [chart: bar, data: orders, by: state] @ 0,200` | 3 | [Chart beside](data.md#a-chart-beside-the-diagram) |
| a meter | `[meter: cpu, meterAs: dial, value: 40, warn: 70, crit: 85]` | 3 | [Meters](data.md#meters) |
| boxes painted by a number | `heat latency [data: day, on: service]` | 3 | [Heat map](data.md#a-heat-map) |
| the rows of an API | `endpoint new POST /orders [status: 201]` | 3 | [Endpoints](data.md#endpoints) |
| the time of each call | `a -> b [latency: 40ms]` | 3 | [Times](data.md#times-and-traces) |
| how long it all takes | `trace "GET /home" [limit: 250ms]` | 3 | [Traces](data.md#times-and-traces) |
| a sankey from data | `data orders [steps: [city, state], sum: total]` | 3 | [Sankey](types/sankey.md#from-data) |
| plans with dates | `api "API" [start: 2027-01-04, duration: 2w]` | — | [Gantt tasks](types/gantt.md#tasks) |

### Touch

All of this needs `format 3` and works in a viewer.

| I want | I write | Format | Read |
|---|---|---|---|
| something that runs on a touch | `on tap api`, with actions below | 3 | [Touch a piece](interaction.md#touch-a-piece) |
| buttons with cases | `scenario outage "Database is down" [expect: 503]` | 3 | [Scenarios](interaction.md#scenarios) |
| a value in a tag | `data stock: 3 [on: db]` | 3 | [Live data](interaction.md#data-that-live-in-the-drawing) |
| a value over the packets | `data total: 46 [travels: true]` | 3 | [Live data](interaction.md#data-that-live-in-the-drawing) |
| open what a message carries | `a -> b [body: order]` | 3 | [Bodies](interaction.md#bodies-what-a-message-carries) |
| fields that open on a packet | `total: 46`, below a `packet` | 3 | [Packets with fields](interaction.md#packets-with-fields) |
| a value that nobody sees | `token: "abc" [private]` | 3 | [Private values](interaction.md#private-values) |

## Write less and share

### Names

These lines go without indentation, before you use the name.

| I want to name | I write | Format | Read |
|---|---|---|---|
| a colour | `color brand "#c33c00"` | 2 | [Colours and styles](styles.md#your-own-colours-and-styles) |
| a look | `style .hot [stroke: brand]` then `[class: hot]` | 2 | [Colours and styles](styles.md#your-own-colours-and-styles) |
| a look based on another | `style .hot [class: card, stroke: red]` | 4 | [Based on others](styles.md#several-styles-and-styles-based-on-others) |
| an animation | `motion beat 500ms` | 2 | [Your own animations](scenes.md#your-own-animations) |
| something that travels | `packet order "Order" [shape: pill]` | 2 | [Packets](scenes.md#packets) |
| an icon | `icon box "<svg …>"` then `[icon: own:box]` | 2 | [Your own icons](icons.md#your-own-icons) |
| a table of data | `dataset orders` | 3 | [Data](data.md#a-table-of-data) |
| what a message carries | `body order json """` | 3 | [Bodies](interaction.md#bodies-what-a-message-carries) |
| a case with its end | `scenario ok "It works" [expect: 201]` | 3 | [Scenarios](interaction.md#scenarios) |
| a text that repeats | `value version "2.1"` then `{{version}}` | 4 | [Constants](format4.md#constants) |
| fields that repeat | `template svc [tech: nestjs]` then `[as: svc]` | 4 | [Templates](format4.md#templates) |
| how a piece comes in | `transition drop 700ms` then `[with: drop]` | 4 | [Your own transition](transitions.md#your-own-transition) |
| some actions | `effect fail target` then `run fail on api` | 4 | [Effects](effects.md) |
| all of the above, for many files | `package acme/brand 1` | 4 | [Packages](packages.md) |

### Several pages

| I want | I write | Format | Read |
|---|---|---|---|
| a file with pages | `page map "Map"`, with a diagram indented | — | [First file](pages.md#the-first-file-with-pages) |
| to draw one page | `render(text, { page: 'plan' })` | — | [Choose the page](pages.md#choose-the-page) |
| to go from one to another | `viewer.showPage('plan')` | — | [Go to a page](pages.md#go-from-one-page-to-another) |
| the same styles in all | write them before the first `page` | 2 | [Shared styles](pages.md#styles-for-all-the-pages) |

### Packages

| I want | I write | Read |
|---|---|---|
| the same look in many files | `package acme/brand 2 [license: "MIT"]` | [Make your own](packages.md#make-your-own) |
| a file that has only a package | `brand.oakpack` | [The .oakpack file](packages.md#the-oakpack-file) |
| a new version of it | `package acme/brand 3` | [Versions](packages.md#versions) |
| to publish it for others | the community of the editor | [Community](packages.md#share-it-with-the-community) |

## Use it in your code

### In your page

| I want | I write | Read |
|---|---|---|
| diagrams in a page, with no code | `<pre class="oak">` | [A web page](getting-started.md#a-web-page-without-tools) |
| an element of HTML | `<oak-diagram src="order.oak">` | [The element](getting-started.md#the-custom-element) |
| a diagram that my code changes | `mount(place, text)` | [mount](api.md#mount) |
| all the blocks of the page | `run()` | [run](api.md#run) |
| a React component | `<OakDiagram text={text} />` | [React](getting-started.md#react) |
| files and checks in Node | `validate(text, { lang: 'en' })` | [Check in CI](recipes.md#check-your-oak-files-in-ci) |
| one file with everything | `oak-format/embedded` | [Plugins](recipes.md#put-oak-inside-a-plugin-of-one-file) |
| an AI that writes diagrams | the cheat sheet, as context | [AI agents](recipes.md#let-an-ai-agent-write-oak) |

### Texts and files

| I want | I write | Read |
|---|---|---|
| to make the text from my data | `stringify(diagram)` | [Your own data](recipes.md#make-a-diagram-from-your-own-data) |
| the text as an object | `parse(text).data` | [API](api.md#parse) |
| the errors of a text | `validate(text)` | [Errors](limits.md#read-an-error) |
| an SVG file | `render(text)` | [Save an SVG](recipes.md#save-an-svg) |
| an SVG that moves | `render(text, { animated: true })` | [Play it](animation.md#play-it) |
| a picture on a canvas | `paint(canvas, text)` | [API](api.md#paint) |

The library reads only `.oak`.

## What Oak does not do

The way to the same end is beside each one.

| What it does not do | What to do |
|---|---|
| make a GIF, a video, a PNG or a PDF | the [editor](https://editor.openarchkit.dev) exports them. For a PNG in your page, [`paint`](api.md#paint) draws on a canvas, and the canvas makes the file |
| edit in your page: the viewer only shows | the [editor](https://editor.openarchkit.dev), or a text that changes with [`update`](api.md#mount) |
| run JavaScript that is in the file | [`on tap`](interaction.md#touch-a-piece) for a touch, and `onTap` in [your program](api.md#mount) |
| take CSS in the file | the [style fields](style-fields.md) |
| take the font of your brand | [four fonts](style-fields.md#text): `sans`, `serif`, `mono` and `hand` |
| show a photo or a picture of another site | an [icon of your own](icons.md#your-own-icons), as the text of an SVG |
| put a link in a box, to a page or to a site | [`on tap` and `showPage`](pages.md#go-from-one-page-to-another) |
| read another file, such as a `page` in its own file | write the page there, and share the look with a [package](packages.md) |
| ask a server for data | your program writes the [`dataset`](data.md#a-table-of-data) with fresh rows |
| colour a zone as you want | the [`kind` of a zone](style-fields.md#zones), which brings its colours |
| put things by hand in a sequence, a gantt, a chart or a mind map | the [order of the lines](layout.md#the-order-of-the-lines); in the types with boxes, [`@ x,y`](layout.md#fixed-positions) |
| read Mermaid, PlantUML or draw.io | make the diagram as an object and write it with [`stringify`](recipes.md#make-a-diagram-from-your-own-data) |

The numbers of the engine, such as how many packets or rows, are in the [limits](limits.md#limits).
