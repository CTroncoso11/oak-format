# Screens (wireframe)

A quick sketch of a screen. Use it to agree on what a screen has before someone designs it. It is not a design: the colours and the sizes are fixed.

- [A first screen](#a-first-screen)
- [Forms, navigation and data](#forms-navigation-and-data)
- [A desktop screen](#a-desktop-screen)
- [A dialog](#a-dialog)
- [Controls](#controls)
- [Attributes](#attributes)
- [Traps](#traps)

## A first screen

Each `screen` has its controls indented below it. Several screens go side by side.

```oak
wireframe format 4
device phone
screen "Pay"
  navbar My shop
  title Your order
  list [items: ["Blue shirt|Size M|20 €", "Socks|3 pairs|9 €"]]
  input "1234 5678 9012 3456" [items: ["Card number"]]
  row
    input "MM/YY"
    input CVV
  checkbox Save this card [checked]
  button Pay 29 € [variant: primary, width: fill, note: "Off until the card is valid"]
screen "Done"
  navbar My shop
  alert Your order is on its way
  progress [value: 40]
  button See my orders [variant: secondary, width: fill]
```

![Two phone screens: a payment form and a confirmation](../../images/en/type-wireframe.svg)

`device` is `phone`, `tablet` or `desktop` (the default). You can also set it for one screen: `screen "Pay" [device: phone]`.

## Forms, navigation and data

Almost all the controls, on three phone screens.

```oak
wireframe format 4
device phone

screen "Forms"
  header New order [items: ["Help"]]
  input "Ana Soto" [items: ["Name"]]
  textarea [items: ["Note"]]
  select [items: ["City"]]
  search
  datepicker [items: ["Delivery day"]]
  radio [items: ["Card", "Transfer"], checked]
  checkbox Send me the receipt [checked]
  toggle Gift wrap [checked]
  slider Tip [value: 30]
  button Save [variant: primary, width: fill]
  row
    button Ghost [variant: ghost]
    button Delete [variant: danger]
    button Other [variant: secondary]

screen "Navigation and text"
  navbar Acme
  breadcrumb [items: ["Home", "Orders", "1024"]]
  tabs [items: ["All", "Open", "Done"]]
  title Order 1024
  text The courier picks it up today.
  link Track the parcel
  row
    badge Paid [variant: primary]
    badge Waiting [variant: secondary]
    badge Failed [variant: danger]
  divider
  stepper [items: ["Paid", "Packed", "Sent"], value: 50]
  menu Actions [items: ["Edit", "Duplicate", "Delete"]]
  pagination
  spacer [height: 20]
  footer [items: ["Home", "Orders", "Account"]]

screen "Data and media"
  alert Saved [variant: primary]
  alert The card was refused [variant: danger]
  image [height: 90]
  row
    avatar Ana Soto
    icon [icon: bell]
  video [height: 90]
  map [height: 90]
  chart Sales [items: ["3", "6", "4", "9", "7"]]
  list [items: ["Blue shirt|Size M|20 €", "Socks|3 pairs|9 €"]]
  progress [value: 70]
```

![Three phone screens with form fields and buttons, navigation controls, and alerts, media, a chart and a list](../../images/en/type-wireframe-controls.svg)

## A desktop screen

`row` puts controls side by side, `column` puts them one below the other, `card` and `section` group them.

```oak
wireframe format 4
device desktop

screen "Orders"
  navbar Acme [items: ["Orders", "Stock", "Reports"]]
  row
    sidebar Shop [items: ["Orders", "Customers", "Settings"], width: 200]
    column
      header Orders [items: ["Export", "New order"]]
      row
        card Today
          title 42 orders
          progress [value: 70]
        card Late
          title 3
          badge Check them [variant: danger]
        card Sales
          chart [items: ["3", "6", "4", "9", "7", "11"]]
      section Last orders
        table [items: ["Order|Customer|State|Total", "1024|Ana|[Paid]|46 €", "1025|Beto|[Pending]|13 €", "1026|Caro|[Rejected]|30 €"]]
      footer "© Acme" [items: ["Terms", "Privacy"]]
```

![A desktop screen with a top bar, a side menu, three cards, a table of orders and a footer](../../images/en/type-wireframe-desktop.svg)

## A dialog

A `modal` covers the screen. Its `items` are its buttons; the last one is the main one.

```oak
wireframe format 4
device tablet

screen "Delete"
  navbar Acme [items: ["Orders", "Stock"]]
  title Order 1025
  list [items: ["Socks|3 pairs|9 €", "Blue shirt|Size M|20 €"]]
  modal Delete order 1025? [items: ["Keep it", "Delete"], variant: danger]
    text This cannot be undone.
    spacer [height: 6]
```

![A tablet screen, darkened, with a dialog that asks to delete an order](../../images/en/type-wireframe-modal.svg)

## Controls

| Control | What `items`, the text and `value` do |
|---|---|
| `row`, `column` | areas for other controls, side by side or one below the other |
| `card`, `section` | areas for other controls, with the text as their title |
| `modal` | the text is the title; `items` are the buttons |
| `navbar` | the text is the brand; `items` are the links, and a phone shows a menu button in their place |
| `sidebar` | the text is the title; `items` are the entries, the first one marked |
| `header` | the text is the title; `items` are buttons |
| `footer` | the text; `items` are links, and on a phone they are a bar of tabs |
| `tabs`, `menu` | `items` are the entries, the first one marked |
| `breadcrumb` | `items` are the path, the last one is where you are |
| `stepper` | `items` are the steps; `value` from 0 to 100 says how far you are |
| `pagination` | `items` are the page numbers; it has its own without them |
| `title`, `text`, `link`, `badge`, `alert` | the text |
| `divider`, `spacer` | a line, or empty room of a `height` |
| `button` | the text; `icon` goes before it |
| `input`, `textarea`, `select`, `search`, `datepicker` | the first item is the label above; the text is what is written in the field |
| `checkbox`, `radio`, `toggle` | the text, or several options in `items`; `checked` marks the first one |
| `slider`, `progress` | `value` from 0 to 100 |
| `image`, `video`, `map` | an area of a `height` |
| `avatar`, `icon` | the name next to the picture, or an [icon](../icons.md#icons) |
| `chart` | `items` are numbers: the height of each bar |
| `list` | each item is `"title\|subtitle\|value"` |
| `table` | each item is a row with cells split by `\|`; the first row is the header; `[text]` in a cell is a badge |

A badge in a table has a colour only for these words: `pagado`, `activo`, `completado`, `entregado`, `pendiente`, `en curso`, `rechazado`, `cancelado`, `error`.

## Attributes

| Attribute | Values |
|---|---|
| `items` | a list of texts: `["a", "b"]` |
| `variant` | `default`, `primary`, `secondary`, `danger`, `ghost` |
| `width` | a number or `fill` |
| `height` | a number |
| `checked` | for `checkbox`, `radio` and `toggle` |
| `value` | 0 to 100 |
| `icon` | an [icon](../icons.md#icons) |
| `note` | a sticky note next to the control |

## Traps

- Without a text, `navbar`, `header` and `footer` write a sample word in Spanish. Give them your own text.
- A control goes inside a `screen`.

```oak invalid
wireframe format 4
button Go
```

```text
2:1 Controls go inside a screen: write screen "Name" with the controls indented below.
```
