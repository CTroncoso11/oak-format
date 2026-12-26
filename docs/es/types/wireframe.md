# Boceto de pantalla (wireframe)

Un boceto rápido de una pantalla.

```oak
wireframe
device phone
screen "Pagar"
  navbar Mi tienda
  title Tu pedido
  list [items: ["Camisa azul|Talla M|20 €", "Calcetines|3 pares|9 €"]]
  input "1234 5678 9012 3456" [items: ["Número de tarjeta"]]
  row
    input "MM/AA"
    input CVV
  checkbox Guardar esta tarjeta [checked]
  button Pagar 29 € [variant: primary, width: fill, note: "Apagado hasta que la tarjeta sea válida"]
screen "Listo"
  navbar Mi tienda
  alert Tu pedido va en camino
  progress [value: 40]
  button Ver mis pedidos [variant: secondary, width: fill]
```

![Dos pantallas de teléfono: un formulario de pago y una confirmación](../../images/es/type-wireframe.svg)

`device` es `phone`, `tablet` o `desktop` (por defecto). También se puede dar a una sola pantalla: `screen "Pagar" [device: phone]`.

## Controles

| Grupo | Controles |
|---|---|
| Cajas con controles dentro | `row`, `column`, `card`, `section` |
| Navegación | `navbar`, `sidebar`, `header`, `footer`, `tabs`, `breadcrumb`, `menu`, `pagination`, `stepper` |
| Texto | `title`, `text`, `link`, `badge`, `alert`, `divider`, `spacer` |
| Formularios | `button`, `input`, `textarea`, `select`, `search`, `checkbox`, `radio`, `toggle`, `slider`, `datepicker` |
| Medios | `image`, `avatar`, `icon`, `video`, `map`, `chart` |
| Datos | `list`, `table`, `progress`, `modal` |

## Atributos

- `items`: las opciones, filas o pestañas. En un campo (`input`, `select`…) el primer ítem es la etiqueta de arriba.
- En una `list`, escribe `"título|subtítulo|valor"`. En una `table`, separa las celdas con `|`; la primera fila es la cabecera.
- `variant`: `default`, `primary`, `secondary`, `danger`, `ghost`.
- `width`: un número o `fill`. `height`: un número.
- `checked`: para `checkbox`, `radio` y `toggle`.
- `value`: 0 a 100, para `slider`, `progress` y `stepper`.
- `icon`: un [ícono](../icons.md#íconos). `note`: una nota adhesiva al lado del control.
