# Pages

One file can hold many diagrams, one on each page: the map, then the detail of each part, then the plan. They share their look, and a viewer goes from one to another.

- [The first file with pages](#the-first-file-with-pages)
- [Choose the page](#choose-the-page)
- [Go from one page to another](#go-from-one-page-to-another)
- [Transition between pages](#transition-between-pages)
- [Styles for all the pages](#styles-for-all-the-pages)
- [Pages in other files](#pages-in-other-files)
- [Limits and traps](#limits-and-traps)

## The first file with pages

```oak
pages "Online shop" [format: 4]

page map "Map"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  db "Orders" [tech: postgres]
  web -> api
  api -> db

page plan "Plan"
  chart hbar
  unit "%"
  categories Web, API, Orders
  series Done 80, 55, 30
```

![The first page: the map of the shop, with a web app, an API and a database](../images/en/pages-first.svg)

1. The first line is `pages "Title"`. The title is optional. The format of all the pages goes there too: `[format: 4]`.
2. Each `page id "Name"` has a whole diagram indented below, with its own type line. Any [type](README.md) can go there, and each page can be of a different one.
3. The `id` is what you use to ask for a page. The name is for people, for example in the tabs of the [Oak editor](https://editor.openarchkit.dev/).

The ids of the boxes are of each page. Two pages can have a box `api`, and they are two different boxes.

## Choose the page

You draw one page at a time. Without a page, you get the first one.

| Where | How you say it |
|---|---|
| `render`, `paint` | `render(text, { page: 'plan' })` |
| `mount` | `{ page: 'plan' }`, and later `viewer.showPage('plan')` |
| `run`, in a block of a page | the attribute `data-page="plan"` in the block |
| `<oak-diagram>` | the attribute `page="plan"` |
| `OakDiagram` of React | the property `page="plan"` |

This saves one page as a picture:

```ts
import { render } from 'oak-format';

export async function drawPlan(text: string): Promise<string> {
  const { svg } = await render(text, { page: 'plan' });
  return svg;
}
```

An id that does not exist gives the first page, without an error. If you see the map when you asked for the plan, look at the id.

## Go from one page to another

The viewer has no tabs: you put the buttons that your page needs, and they call `showPage`. This writes one button for each page:

```ts
import { mount } from 'oak-format';

const PAGES = [
  { id: 'map', name: 'Map' },
  { id: 'plan', name: 'Plan' },
];

export function withTabs(place: HTMLElement, tabs: HTMLElement, text: string): void {
  const viewer = mount(place, text);
  for (const { id, name } of PAGES) {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click', () => void viewer.showPage(id));
    tabs.append(button);
  }
}
```

A box can be a door too. A diagram has no word for a link to a page, but it has [pieces that a person can touch](interaction.md#touch-a-piece), and your program knows which one was touched. Give the box the same id as the page:

```oak
pages "Online shop" [format: 4]

style .door [fill: "#fff1e8", stroke: "#c65a1e", weight: 3]
transition pages slide

page map "Map"
  architecture right
  web "Web" [tech: react]
  order "Orders" [tech: nestjs, stereotype: "touch to go in", class: door]
  db "Orders DB" [tech: postgres]
  web -> order -> db
  on tap order
    set order [scale: 1.05]

page order "Inside Orders"
  flow right
  map "Back to the map" [class: door]
  pay "Pay"
  pack "Pack"
  send "Send"
  map -> pay [line: dotted]
  pay -> pack -> send
  on tap map
    set map [scale: 1.05]
```

![A web app, an orders service with a thick orange border that says touch to go in, and a database](../images/en/pages-doors.svg)

```ts
import { mount } from 'oak-format';

const PAGES = new Set(['map', 'order']);

export function withDoors(place: HTMLElement, text: string): void {
  const viewer = mount(place, text, {
    onTap: (id) => {
      if (PAGES.has(id)) void viewer.showPage(id);
    },
  });
}
```

- `on tap` needs at least one action below it. Here the box becomes a little larger.
- It works with a mouse, a finger and the keyboard.
- Always draw a door to go back. The viewer does not remember the page before.

## Transition between pages

By default the new page is there at once. With `[format: 4]`, one line says that it slides, fades or comes nearer:

```text
transition pages slide
```

It goes before the first `page`. All the ways, and how to make your own, are in [Transitions](transitions.md). You see it only in a viewer, when the page changes, and never if the person asked the computer for less motion.

## Styles for all the pages

What you write before the first `page` is for all of them. So a colour is changed in one place:

```oak
pages "Online shop" [format: 4]

color brand "#c33c00"
style .critical [stroke: brand, weight: 2.4]

page map "Map"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs, class: critical]
  web -> api

page order "Order"
  flow right
  style .critical [fill: brand]
  pay "Pay" [class: critical]
  send "Send"
  pay -> send
```

![The first page: the API has an orange border, from the style that both pages share](../images/en/pages-styles.svg)

| Format | You can share |
|---|---|
| `[format: 2]` or higher | [`color` and `style`](styles.md#your-own-colours-and-styles), [`motion`](scenes.md#your-own-animations), [`packet`](scenes.md#packets), [`icon`](icons.md#your-own-icons) |
| `[format: 3]` or higher | also [`dataset`](data.md) and [`body`](interaction.md#bodies-what-a-message-carries) |
| `[format: 4]` | also [`value`, `template`](format4.md), [`transition`](transitions.md), [`effect`](effects.md) and [`package`](packages.md) |

A page can add its own. If it repeats a name, the one of the page takes the **whole** place of the shared one: here `pay` is orange inside, and it does not have the thick border.

## Pages in other files

The language also accepts `page id "Name" [file: "other.oak"]`. The library does not open files, so it cannot draw a page like that. Put the diagram inside the page.

## Limits and traps

- `format` goes only on the `pages` line, and it is for all the pages. In the line of a page it is an error.
- A shared line after the first `page` is an error: `Shared definitions go before the first page.`
- Two pages with the same id are an error, and so is a page without a diagram.
- `title`, `kicker` and `lead` are of each diagram, so they go inside its page.
- Boxes are not shared. To have the same box on two pages with the same look, share a [template](format4.md#templates).
- An SVG has one page. To save all of them, call `render` once for each id.
