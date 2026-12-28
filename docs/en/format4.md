# Format 4: values, templates, chains and packages

Write `format 4` at the end of the first line, or `[format: 4]` on a `pages` line. It has all of format 2 and format 3, and adds a few ways to write less and share a look.

- [Constants](#constants)
- [Templates](#templates)
- [Chains](#chains)
- [Styles based on styles](#styles-based-on-styles)
- [Packages in a file](#packages-in-a-file)

## Constants

```oak
architecture right format 4
title "Shop {{version}}"
value version "2.1"
value region "Chile"

shop "Shop {{version}}" [tech: react]
api "API {{region}}" [tech: nestjs]
db "Orders" [tech: postgres]

shop -> api -> db : new order
```

![A shop, an API and a database joined in a row; the titles show the values 2.1 and Chile](../images/en/format4-values.svg)

`value name "text"` gives a name to a piece of text. Write `{{name}}` where you want it. It works in titles, subtitles, labels of connections, zones, steps and messages, and in the root `title`, `kicker` and `lead`. It never works in ids, bodies, icons, `tech` or names.

An unknown name stays as it is written and gives a notice. A value cannot hold another `{{...}}`; write the final text in the value.

## Templates

```oak
architecture right format 4

template service [tech: nestjs, class: critical]
template database [tech: postgres, class: critical]
style .critical [stroke: red, weight: 2.4]
style .quiet [line: dashed, opacity: 0.5]

web "Web" [tech: react]
api "Orders" [as: service]
db "Orders DB" [as: database]
reports "Reports" [as: service, class: quiet]

web -> api
api -> db
api -> reports
```

![A web app, two services with a red border and a database; the reports service has a dashed border](../images/en/format4-templates.svg)

`template name [fields]` stores fields of a box: its text, `tech`, `icon`, `class`, `w`, `h`, `fill`, `stroke`, `shadow` and the rest. It cannot have its own id or place. Use it in a box with `[as: name]`. A box has one template. A template can be based on another template with `as` in its fields.

The template gives its fields as if the box had written them, but weaker than the box: what the box writes wins. Its `class` is joined with the class of the box. More in [who wins](packages.md#who-wins).

## Chains

```oak
flow right format 4

start
check "Check the stock"
decision enough "Enough?"
end sold
end waiting

start -> check -> enough : next [kind: sync]
enough -> sold : yes [color: green]
enough -> waiting : no [color: red]
sold -> waiting : later
```

![A flow with a chain of two arrows that share the text next, and two answers from a decision](../images/en/format4-chains.svg)

`a -> b -> c : text [fields]` writes one connection for each arrow. The text and the fields go to all of them. In the data there is still one connection for each arrow, so two people can edit them apart; the line is joined again when the file is written as long as the neighbours share the arrow, the text and the fields.

Chains work in architecture, flow, state, class and er. In a sequence each message is its own line, so a chain is an error there. A cycle such as `a -> b -> a` is fine.

## Styles based on styles

```oak
architecture right format 4

style .base [fill: "#f7f9fc", stroke: blue, radius: 12, shadow: soft]
style .danger [class: base, stroke: red, weight: 3]
style .warning [class: danger, fill: "#fff1e8"]

api "API" [tech: nestjs, class: base]
payments "Payments" [tech: nestjs, class: warning]
db "Orders" [tech: postgres, class: base]

api -> payments
payments -> db : pays
```

![A base box, a warning box with a red border and a warm fill, and another base box](../images/en/format4-styles.svg)

`style .x [class: y]` bases a style on another one. It takes every field of `y` that it does not write itself. A chain can have up to four levels. A circle of styles, where each one waits for the next, is an error that names the styles.

## Packages in a file

```oak
architecture right format 4

package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT"]
  palette teal "#d7eef2" "#0e3b45"
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3, radius: 12]
  value company "Acme"
  template service [tech: nestjs, class: critical]

shop "{{company}} shop" [tech: react]
api "Orders" [as: service, fill: teal]
db "Orders DB" [tech: postgres, class: critical]

shop -> api -> db : saves
```

![A shop, an API with a pale teal fill and an orange border, and a database with an orange border](../images/en/format4-packages.svg)

A `package owner/name version [title, author, license, hash]` block carries a whole copy of a package. The lines under it use the same readers as a file: `palette`, `color`, `style`, `motion`, `packet`, `icon`, `value`, `template`, `transition` and `effect`.

A file can carry up to five packages, and 256 KB of them together. Use their names directly, or `brand.critical` to reach something of one package when another one has the same name: the last part of the package name, a dot, and the name. That works for `class`, `as`, `with`, `run`, `play`, colors, packets and icons.

The copy is whole, not only what the file uses, so its fingerprint can be checked and the rest can be chosen without the network. A copy with no lines gives a notice, and so does a copy changed by hand. See [packages and who wins](packages.md).
