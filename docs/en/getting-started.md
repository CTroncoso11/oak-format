# Getting started

Put your first diagram on a page: with a script tag, with npm, in React or in Node.

- [Try it without installing](#try-it-without-installing)
- [Install the library](#install-the-library)
- [A web page, without tools](#a-web-page-without-tools)
- [The oak-diagram element](#the-oak-diagram-element)
- [With npm and a bundler](#with-npm-and-a-bundler)
- [React](#react)
- [Node](#node)
- [Choose the way to use it](#choose-the-way-to-use-it)

## Try it without installing

Open the [Oak editor](https://editor.openarchkit.dev). You can enter as a guest, without an account. Paste the text of any example of this guide, and change it: the drawing follows what you write. Then come back here to put it on your page.

## Install the library

```sh
npm install oak-format
```

- **For a project with npm**, that is all.
- **For a page without tools**, copy the whole folder `node_modules/oak-format/dist` to your site. Here we call it `oak`.

`dist` has many files, but a page does not load them all. It takes the engine when there is a diagram, and an icon file when a diagram uses that icon. Keep the files together: they look for each other by name.

## A web page, without tools

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <pre class="oak">
flow right format 4
order "Take the order"
pay "Charge the card"
order -> pay
  </pre>
  <script src="oak/oak-format.js"></script>
</html>
```

![Two boxes, Take the order and Charge the card, joined by an arrow](../images/en/start-page.svg)

In your page you also see a legend below the drawing. Here it says “Action”. To hide it, add the line `legend off`.

The script changes each `<pre class="oak">` into a diagram. It also takes `<pre><code class="language-oak">`, which is what Markdown tools write.

Three things to know:

1. **Use a web server.** The page does not work if you open it as a file. For a test, run `npx serve` in its folder. In a Vite project, put the folder `oak` inside `public`, or import the package as shown [below](#with-npm-and-a-bundler).
2. **`<html lang="en">` matters.** It gives the language of the buttons and of the errors. Without it they are in Spanish.
3. **Options go in the block**, with `data-` before the name: `<pre class="oak" data-theme="dark">`. The [API](api.md#options) has the list.

A person can drag the diagram, zoom with two fingers or with Ctrl (⌘ on a Mac) and the wheel, and use the buttons. With the keyboard: arrows, `+`, `-` and `0`.

If something in the text can [move](animation.md), the diagram also has a play button. To make it move from the start, write `<pre class="oak" data-animated>`.

The script also makes the variable `oak`, with all the functions. To decide yourself when to draw, add `data-manual`:

```html
<div id="here"></div>
<script src="oak/oak-format.js" data-manual></script>
<script>
  oak.mount(document.querySelector('#here'), `flow right format 4
a "Order"
b "Paid"
a -> b`);
</script>
```

## The oak-diagram element

The same script gives you the element `<oak-diagram>`. Write the text inside:

```html
<oak-diagram theme="dark">
flow right format 4
a "Order"
b "Paid"
a -> b
</oak-diagram>
```

Or keep it in a file:

```html
<oak-diagram src="diagrams/order.oak"></oak-diagram>
```

It draws again when the text, the `src` or an option changes. Here the options go without `data-`.

In HTML, write `<` as `&lt;` and `&` as `&amp;`. For example, `A &lt;|-- B` in a class diagram.

## With npm and a bundler

`mount` puts a diagram in an element of your page, with zoom and buttons:

```ts
import { mount } from 'oak-format';

const place = document.querySelector<HTMLElement>('#diagram');
if (place) {
  mount(place, `flow right format 4
a "Order"
b "Paid"
a -> b`);
}
```

- To change all the blocks of the page, like the script does, call `run()`.
- The import also defines `<oak-diagram>`.
- The diagram takes the width of its element. If the element has a height, it takes that too. If not, it is as tall as the drawing.

With Vite, webpack or Next.js there is nothing to set up. The engine and the icons stay in their own files, and a page loads them only when a diagram needs them.

## React

```tsx
import { OakDiagram } from 'oak-format/react';

const text = `flow right format 4
a "Order"
b "Paid"
a -> b`;

export function OrderPage() {
  return <OakDiagram text={text} lang="en" style={{ height: 240 }} />;
}
```

If you give it a new `text`, it changes the drawing in its place and the zoom stays. The props are the [options](api.md#options), plus `text`, `className` and `style`. It needs React 18 or later.

If you render on a server, the server writes an empty `<div>` and the browser draws the diagram. In Next.js, use it in a file that starts with `'use client'`.

## Node

In Node there is no page, so these work: `render`, `validate`, `parse` and `stringify`.

```js
import { writeFile } from 'node:fs/promises';
import { render } from 'oak-format';

const { svg } = await render(`flow right format 4
a "Order"
b "Paid"
a -> b`, { lang: 'en', background: 'solid' });

await writeFile('order.svg', svg);
```

Write `lang: 'en'` in Node: without a page, the default is Spanish. You need Node 20.16 or later, or 22.3 or later. `mount`, `run`, `paint` and `<oak-diagram>` need a browser.

## Choose the way to use it

| You want | Use |
|---|---|
| diagrams in a page, with no code | the script |
| diagrams in the articles of a site | the script, or `render` [when you build it](recipes.md#show-every-oak-block-of-a-markdown-site) |
| a diagram in React | `OakDiagram` |
| a diagram that your code changes | `mount` |
| a file for a document or an email | `render` |
| a picture on a `<canvas>` | `paint` |
| to know if a text is right | `validate` |

Next: [the .oak language](language.md). To see all that you can do, read [Everything you can do](everything.md).
