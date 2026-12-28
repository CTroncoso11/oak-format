# Packages, `.oakpack` and who wins

A package is a group of colours, styles, values, templates, effects or icons with a name and a version. A file that uses it carries a copy, so it needs no network to be drawn.

- [The `.oakpack` file](#the-oakpack-file)
- [Who wins](#who-wins)

## The `.oakpack` file

A `.oakpack` is the text of one package and nothing else. It has one `package` block, with the same lines as a file:

```text
package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT", hash: "…"]
  palette teal "#d7eef2" "#0e3b45"
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3]
  value version "2.1"
  template service [tech: nestjs, class: critical]
```

A `.oakpack` holds one package, up to 256 KB. Its name is `owner/name`, with small letters, numbers and `-`. Its licence is one of the short list: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0` or `all-rights-reserved`. The icons go through the same cleaner as an icon of a file. A bad name, a bad licence, a second package or any other line is refused when it is read.

The `hash` is the fingerprint of the content. If a copy in a file does not match it, the editor says that somebody changed the copy by hand and offers the original. A package without lines, or one with low contrast in its palette, gives a notice and the drawing goes on.

To use a package in a file, paste its block or import the `.oakpack` in the editor. In the file, write `format 4`:

```oak
architecture right format 4

package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT"]
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3]
  value version "2.1"
  template service [tech: nestjs, class: critical]

web "Web" [tech: react]
api "API {{version}}" [as: service]
web -> api : calls
```

![A web app and an API joined by an arrow; the API uses the template and the value of the package](../images/en/packages-file.svg)

## Who wins

When two things give the same field of the same piece, the strongest is seen. From weak to strong:

1. The theme.
2. The packages, in the order of the file: a later package wins over the one before.
3. The styles of the file.
4. The template of the box.
5. What the box writes itself.

With the same name, the file wins over a package. Two packages with the same name use the last one in the file, unless you write `brand.critical`: the last part of the package name, a dot and the name. It works for `class`, `as`, `with`, `run`, `play`, colors, packets and icons.

A template gives fields as if the box had written them, but weaker than the box; its `class` is joined with the class of the box. A style that is based on another one takes what it does not write, and the box still wins over both.

```oak
architecture right format 4

value version "2.0"
style .critical [stroke: teal, opacity: 0.5]
template service [fill: "#e0f2fe"]

package acme/brand 1
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3, opacity: 0.8]
  value version "1.0"
  template service [tech: nestjs, class: critical, fill: "#fff1e8"]

api "API {{version}}" [as: service, stroke: "#b23a48"]
db "DB" [tech: postgres, class: critical]
api -> db
```

![An API in the file template with its own border and the value 2.0, and a database with the file style](../images/en/packages-who-wins.svg)

Here the file wins over the package for the value `version`, the style `.critical` and the template `service`. The API keeps its own `stroke`, while the fill comes from the template of the file. The database uses the style of the file, not the one of the package.
