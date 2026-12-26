# Wireframe

A quick sketch of a screen.

```oak
wireframe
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

## Controls

| Group | Controls |
|---|---|
| Boxes with controls inside | `row`, `column`, `card`, `section` |
| Navigation | `navbar`, `sidebar`, `header`, `footer`, `tabs`, `breadcrumb`, `menu`, `pagination`, `stepper` |
| Text | `title`, `text`, `link`, `badge`, `alert`, `divider`, `spacer` |
| Forms | `button`, `input`, `textarea`, `select`, `search`, `checkbox`, `radio`, `toggle`, `slider`, `datepicker` |
| Media | `image`, `avatar`, `icon`, `video`, `map`, `chart` |
| Data | `list`, `table`, `progress`, `modal` |

## Attributes

- `items`: the options, rows or tabs. In a field (`input`, `select`…) the first item is the label above it.
- In a `list`, write `"title|subtitle|value"`. In a `table`, separate the cells with `|`; the first row is the header.
- `variant`: `default`, `primary`, `secondary`, `danger`, `ghost`.
- `width`: a number or `fill`. `height`: a number.
- `checked`: for `checkbox`, `radio` and `toggle`.
- `value`: 0 to 100, for `slider`, `progress` and `stepper`.
- `icon`: an [icon](../icons.md#icons). `note`: a sticky note next to the control.
