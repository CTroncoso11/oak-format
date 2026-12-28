# What Oak does not do

Can Oak do it? Look for it here: each thing has its answer and a way to get the same result.

“Not alone” means that the [Oak editor](https://editor.openarchkit.dev) or your own program does a part of the work.

- [Colours, fonts and pictures](#colours-fonts-and-pictures)
- [Links, touch and code](#links-touch-and-code)
- [Data, files and exports](#data-files-and-exports)
- [Places by hand](#places-by-hand)

## Colours, fonts and pictures

| Can Oak…? | Answer | What to do |
|---|---|---|
| use a dark background | Yes | The dark theme is not in the text: you choose it when you draw. See [Theme and background](styles.md#theme-and-background). |
| show the logo of a company | Yes | Write `[icon: "si:github"]`, and `iconColor brand` for its own colours. If the logo is not in the [catalogue](icons.md#icons), bring its `.svg`, as in the next row. |
| show an icon of my own | Yes | Put the text of an `.svg` file in a line `icon box "…"`, and use it with `[icon: own:box]`. See [Your own icons](icons.md#your-own-icons). |
| show a photo, or a picture from another site | No | Put the photo in your page, beside the diagram. An icon of your own takes only drawn figures. |
| use the font of my brand | No | Choose one of the [four fonts](style-fields.md#text): `sans`, `serif`, `mono` and `hand`. |
| take CSS in the file | No | Use the [style fields](style-fields.md). |
| colour a zone as I want | No | Choose the [`kind` of the zone](style-fields.md#zones), which brings its colours. Or give the zone `[kind: boundary]` and put a [free shape](shapes-and-comments.md#free-shapes) with `fill` and `z: -1` behind it. |

## Links, touch and code

| Can Oak…? | Answer | What to do |
|---|---|---|
| open another page of the file when a person touches a piece | Not alone | Write [`on tap`](interaction.md#touch-a-piece) in the file, and call `showPage` in your program: see [Go from one page to another](pages.md#go-from-one-page-to-another). |
| put a link to a site in a piece | Not alone | Write [`on tap`](interaction.md#touch-a-piece) in the file, and open the site from `onTap` in [your program](api.md#mount). |
| show a tooltip when the mouse is over a piece | No | Write the text in the piece, with `stereotype`, `sub` or `lines`. For a long text, put a [`body`](interaction.md#bodies-what-a-message-carries) on a connection: a touch opens it. |
| run JavaScript that is in the file | No | Use [`on tap`](interaction.md#touch-a-piece) with actions, or `onTap` in [your program](api.md#mount). |
| let people edit the diagram in my page | No | The viewer only shows. People can write in the [editor](https://editor.openarchkit.dev), or in a field of your page that [draws while they write](recipes.md#draw-while-a-person-writes). |

## Data, files and exports

| Can Oak…? | Answer | What to do |
|---|---|---|
| show live data from a server | Not alone | Your program asks the server, writes the rows in the [`dataset`](data.md#a-table-of-data) and calls [`update`](api.md#mount) with the new text. |
| make a PNG, a PDF, a GIF or a video | Not alone | The [editor](https://editor.openarchkit.dev) exports them. In your page, [`paint`](api.md#paint) draws on a canvas, and the canvas makes a PNG. An SVG is what Oak makes: see [Save an SVG](recipes.md#save-an-svg). |
| read Mermaid | Not alone | The [editor](https://editor.openarchkit.dev) imports it, and gives you the `.oak` text. |
| read PlantUML or draw.io | No | Write the diagram in `.oak`. If your program has the data, make an object and turn it into text with [`stringify`](recipes.md#make-a-diagram-from-your-own-data). |
| read another file, such as a `page` in its own file | No | Write the page in the same file, and share the look with a [package](packages.md). |

## Places by hand

| Can Oak…? | Answer | What to do |
|---|---|---|
| put a box where I want | Yes | In flow, architecture and the other types with boxes, write [`@ x,y`](layout.md#fixed-positions). |
| put things by hand in a sequence, a gantt, a chart or a mind map | No | Change the [order of the lines](layout.md#the-order-of-the-lines). A [free shape](shapes-and-comments.md#free-shapes) goes anywhere, in all the types. |

How many pieces, rows or packets fit in a diagram is in the [limits](limits.md#limits-of-oak).
