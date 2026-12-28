# Packages

A package is a group of colours, styles, values, templates, movements and icons with a name and a version. It is how the same look goes to many diagrams, and to other people.

- [Use a package](#use-a-package)
- [Make your own package](#make-your-own-package)
- [The `.oakpack` file](#the-oakpack-file)
- [Versions](#versions)
- [Change one thing in one file](#change-one-thing-in-one-file)
- [Two packages together](#two-packages-together)
- [Share it with the community](#share-it-with-the-community)
- [Who wins](#who-wins)
- [Limits and traps](#limits-and-traps)

## Use a package

Paste its block below the first line of the diagram. It needs `format 4`. Then use its names as if they were of the file:

```oak
architecture right format 4

package acme/brand 1 [title: "Acme", author: "Acme", license: "MIT"]
  palette blue "#e8f1fc" "#17335f"
  color brand "#c65a1e"
  color line "#6b7785"
  value version "2.1"
  style node [fill: blue, stroke: line, radius: 10, shadow: soft]
  style .critical [stroke: brand, weight: 3]
  style edge [color: line, weight: 1.8]
  template service [tech: nestjs, class: critical]

web "Web" [tech: react]
api "Orders {{version}}" [as: service]
bank "Payments {{version}}" [as: service, tech: go]
db "Orders DB" [tech: postgres]

web -> api : calls
api -> bank : charges
api -> db : saves
```

![A web app, two services with an orange border and the version 2.1 in their titles, and a database; all of them pale blue](../images/en/packages-use.svg)

The boxes do not say any colour. `style node` and `style edge` dress everything, `[as: service]` gives the technology and the orange border, and `{{version}}` writes the number.

The file has **its own copy** of the package. So it is drawn the same without a network, today and in five years, and nobody can change your diagram from outside.

## Make your own package

1. Make one diagram that looks as you want. [Looks to copy](looks.md) is a good start.
2. Put its lines `color`, `style`, `value`, `template`… under a `package` line, with two spaces more.
3. Check that the boxes say only names, such as `[class: critical]` or `[as: service]`, and no colours.
4. Look at it with the light theme and with the dark one.

The first line is `package owner/name version [fields]`:

| Part | What it is |
|---|---|
| `owner/name` | who makes it, and what it is. Each part has 2 to 40 small letters, numbers or `-`, and starts with a letter |
| `version` | a whole number, from 1 to 9999 |
| `title`, `author` | texts for people |
| `license` | what others can do with it: [one of six](#share-it-with-the-community) |
| `hash` | the fingerprint of the content. A program writes it, not you |

These lines can go inside, written as in a file:

| Line | What it gives | More in |
|---|---|---|
| `palette teal "#d7eef2" "#0e3b45"` | a name of the palette with a light tone and a dark one. Only a package has it | [A palette with two tones](style-fields.md#a-palette-with-two-tones) |
| `color`, `style` | colours and looks | [Styles](styles.md#your-own-colours-and-styles) |
| `value`, `template` | texts and boxes with a name | [Format 4](format4.md) |
| `icon` | your own drawings | [Icons](icons.md#your-own-icons) |
| `motion`, `packet` | animations and what travels | [Scenes](scenes.md) |
| `transition`, `effect` | how things appear, and groups of actions | [Transitions](transitions.md), [Effects](effects.md) |

A good package is small and is about one thing: a look, a set of icons, the services of a company. Give names that say what a thing **is**, such as `.critical` or `.outside`, and not how it looks, such as `.orange`. In the next version the orange can be blue.

## The `.oakpack` file

A `.oakpack` is the text of one package and nothing else. It has the same lines that you paste in a file:

```text
package acme/brand 1 [title: "Acme", author: "Acme", license: "MIT"]
  palette blue "#e8f1fc" "#17335f"
  color brand "#c65a1e"
  style .critical [stroke: brand, weight: 3]
  template service [tech: nestjs, class: critical]
```

It is a text file, so you can keep it with your code, send it by mail or compare two versions of it. It weighs up to 256 KB.

To put one in a diagram, copy its text below the first line. In the [Oak editor](https://editor.openarchkit.dev/), open the styles, then **Packages**, and choose **From a .oakpack file**. There, **Save as package** makes one with the styles of your diagram: you tick what goes in, and it adds what those things need.

A second package in the file, a line that is not of a package, a bad name or a bad licence is refused, with the line of the problem.

## Versions

A version is a number that goes up. The names are the promise: while they stay, a diagram takes the new version without a change in its boxes.

This diagram has the version 1:

```oak
architecture right format 4

package acme/brand 1 [title: "Acme"]
  color brand "#3b78c9"
  style node [stroke: brand, radius: 0]
  style .critical [fill: "#e8f1fc", weight: 3]
  style edge [color: brand]

web "Web" [tech: react]
api "Orders" [tech: nestjs, class: critical]
db "Orders DB" [tech: postgres]
web -> api -> db
```

![Three boxes with blue borders and straight corners](../images/en/packages-version-1.svg)

And this is the same one with the block of the version 2. The last four lines are the same:

```oak
architecture right format 4

package acme/brand 2 [title: "Acme"]
  color brand "#c65a1e"
  style node [stroke: brand, radius: 14, shadow: soft]
  style .critical [fill: "#fff1e8", weight: 3]
  style .outside [line: dashed]
  style edge [color: brand, weight: 2]

web "Web" [tech: react]
api "Orders" [tech: nestjs, class: critical]
db "Orders DB" [tech: postgres]
web -> api -> db
```

![The same three boxes with orange borders, round corners and a shadow](../images/en/packages-version-2.svg)

- **Nothing changes by itself.** The copy of each diagram stays in its version until you put another block in its place. The editor tells you that there is a new version, and shows what it brings, what it takes away and what it changes before you update.
- In a new version you can change what a name looks like and add names. If you take a name away, the diagrams that use it lose that look, with a warning.
- The `hash` says if somebody changed the copy by hand. Then there is a warning, and the drawing goes on. If you want to change a package by hand, take the `hash` out and give it your own name.

## Change one thing in one file

Do not touch the block. What the file writes wins over the package, so write the difference below it:

```oak
architecture right format 4

package acme/brand 1 [title: "Acme"]
  color brand "#3b78c9"
  style node [stroke: brand, radius: 10]
  style .critical [fill: "#e8f1fc", weight: 3]
  template service [tech: nestjs, class: critical]
  style edge [color: brand]

style .urgent [class: brand.critical, fill: "#fbe0e3", stroke: "#c9485a"]

web "Web" [tech: react]
api "Orders" [as: service]
bank "Payments" [tech: go, class: urgent]
web -> api -> bank
```

![A blue web app, a blue service with a thick border, and a red service with the same thick border](../images/en/packages-change.svg)

`.urgent` is of this file and it is based on `.critical` of the package. If a new version makes the critical border thicker, the urgent one gets it too.

`brand.critical` is the full name: the last part of the name of the package, a dot, and the name. A plain `critical` is enough when nobody else has it.

## Two packages together

One gives the look and another one gives the pieces. A file can carry up to five:

```oak
architecture right format 4

package acme/look 3 [title: "Acme look"]
  color line "#6b7785"
  color mint "#3f8f3a"
  style node [fill: "#ffffff", stroke: line, radius: 14, shadow: soft]
  style .good [fill: "#e4f3e9", stroke: mint, weight: 2.4]
  style edge [color: mint, weight: 2]

package acme/parts 1 [title: "Acme parts"]
  icon truck "<svg viewBox='0 0 24 24'><path d='M2 6h12v10H2zM14 10h4l4 3v3h-8z' fill='none' stroke='currentColor' stroke-width='2' stroke-linejoin='round'/><circle cx='7' cy='17.5' r='2' fill='currentColor'/><circle cx='17' cy='17.5' r='2' fill='currentColor'/></svg>"
  template van [icon: own:truck, stereotype: "delivery"]
  template shop [tech: react, stereotype: "web shop"]

shop "Flowers" [as: shop]
north "North" [as: van, class: good]
south "South" [as: van]
shop -> north : in 20 minutes
shop -> south : tomorrow
```

![A web shop with two arrows to two vans with a drawing of a truck; the one that is near is green](../images/en/packages-two.svg)

- The order of the blocks counts: if both dress all the boxes with `style node`, the fields of the **last** one win.
- If both have a `.good`, write `look.good` or `parts.good` to choose. A plain `good` is the one of the last package.
- The full name works for `class`, `as`, `with`, `run`, `play`, the colours, the packets, the values and the icons: `[icon: own:parts.truck]`.
- Two packages with the same last part, `acme/look` and `other/look`, share the short name `look`, and it reaches the last one that has the name.

## Share it with the community

The Oak editor has a community of packages at [editor.openarchkit.dev/#/p](https://editor.openarchkit.dev/#/p). A guest can look, try a package on a diagram without saving it, and download it. To publish, to keep favourites and to use the levels you need an account.

When you publish, you choose who sees it. You can change it later:

| Level | Who sees it | Use it for |
|---|---|---|
| Private | only you | a package that you are still making |
| My team | the people of one space | the look of a company |
| With a link | anyone who has the address; it is not in the search | a client, a class |
| Community | everybody, also in the search | what is good for others |

Each package has its page, `#/p/owner/name`, and each version has its own: `#/p/owner/name/2`.

- **The name of the owner** is chosen once and it is the first part of all your packages.
- **The number of the version** is given by the editor: the next one. A version that is published never changes. To correct something, publish another one.
- **If you delete a package**, its page and its versions go and its name cannot be used again. The copies that are in diagrams stay there.
- The licence says what others can do:

| `license` | Others can |
|---|---|
| `CC0-1.0` | do anything, without naming you |
| `CC-BY-4.0` | do anything, if they name you |
| `CC-BY-SA-4.0` | the same, if they share their version with this licence too |
| `MIT`, `Apache-2.0` | do anything, if they keep the text of the licence |
| `all-rights-reserved` | use it as it is; the community does not let them make their own version |

This table is a short guide and not legal advice. A package has only data and never code, and its icons pass through the same cleaner as [an icon of a file](icons.md#your-own-icons).

## Who wins

When two things give the same field of the same piece, the strongest one is seen. From weak to strong:

1. The theme, the `kind` and the `status`.
2. `style node`, `style edge` and `style shape`: first the ones of the packages, in the order of the file, and then the ones of the file.
3. The styles of `class`, in the same order: the packages first, and the file last.
4. The template of the box.
5. What the box writes itself.

```oak
architecture right format 4

value version "2.0"
style .critical [stroke: "#1f8a80", line: dashed]
template service [fill: "#e0f2fe"]

package acme/brand 1
  style .critical [stroke: "#c65a1e", weight: 4]
  value version "1.0"
  template service [tech: nestjs, fill: "#fff1e8"]

mine "Orders {{version}}" [as: service, icon: api, stereotype: "all from the file"]
theirs "Payments {{brand.version}}" [as: brand.service, class: brand.critical, stereotype: "the names of the package"]
db "Orders DB" [tech: postgres, class: critical, stroke: "#8a63c9"]
mine -> theirs
mine -> db
```

![A pale blue box with the version 2.0; a pale orange one with a thick border and the version 1.0; and a database with a purple dashed border](../images/en/packages-who-wins.svg)

- `version`, `.critical` and `service` are in the file and in the package. The plain name is always the one of the file, and `brand.` reaches the other one.
- With the same name, one takes the place of the other **whole**: the first box has no NestJS icon, because the `service` of the file does not say it. To add to the one of the package, base yours on it, as [above](#change-one-thing-in-one-file).
- The database takes the dashes from the style of the file, and its own `stroke` wins over the green one.
- The `class` of a template is joined with the `class` of the box. It does not replace it.
- The names inside a package are looked for in the same way. If the `service` of the package said `class: critical`, that box would take the `.critical` of the file. So a file can change one look of a package, and all that the package does with it follows.

## Limits and traps

| Thing | Limit |
|---|---|
| packages in a file | 5 |
| all of them together | 256 KB |
| a `.oakpack` | 256 KB |
| versions of a package in the community | 100 |

- A package without lines gives a warning, and so does a tone of the `palette` where the text has a contrast below 4.5. The drawing goes on.
- A `dataset`, a `body` and the steps of an `animate` do not go in a package: they are of the diagram.
- In a file with [several pages](pages.md), write the packages before the first `page`, and all the pages have them.
- A program can read and write packages too: the block is part of what [`parse`](api.md) gives, in `packages`.
