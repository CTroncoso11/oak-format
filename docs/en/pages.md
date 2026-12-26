# Several pages

One file can hold many diagrams, one on each page.

```oak
pages "Online shop"

page map "Map"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  web -> api

page plan "Plan"
  chart hbar
  unit "%"
  categories Web, API
  series Done 80, 55
```

![The first page: the map of the shop](../images/en/pages-first.svg)

1. The first line is `pages "Title"`. The title is optional.
2. Each `page id "Name"` has a whole diagram indented below, with its own type line.

## Choose the page

You draw one page at a time. Without a page, you get the first one.

```ts
import { render } from 'oak-format';

export async function drawPlan(text: string): Promise<string> {
  const { svg } = await render(text, { page: 'plan' });
  return svg;
}
```

## Styles for all the pages

With `[format: 2]` on the first line, the [colours and styles](styles.md#your-own-colours-and-styles) that you write before the first `page` are for every page. So are your [animations](scenes.md#your-own-animations), your [packets](scenes.md#packets) and your [icons](icons.md#your-own-icons).

```oak
pages "Online shop" [format: 2]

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

A page can add its own. If it repeats a name, the one of the page takes the place of the shared one: here `pay` is orange inside, without the thick border. `format` goes only on the `pages` line.

## Pages in other files

The language also accepts `page id "Name" [file: "other.oak"]`. The library does not open files, so it cannot draw a page like that. Put the diagram inside the page.
