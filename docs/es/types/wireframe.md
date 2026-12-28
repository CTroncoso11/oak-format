# Pantallas (wireframe)

Un boceto rápido de una pantalla. Úsalo para acordar qué tiene una pantalla antes de que alguien la diseñe. No es un diseño: los colores y los tamaños son fijos.

- [Una primera pantalla](#una-primera-pantalla)
- [Formularios, navegación y datos](#formularios-navegación-y-datos)
- [Una pantalla de escritorio](#una-pantalla-de-escritorio)
- [Un diálogo](#un-diálogo)
- [Controles](#controles)
- [Atributos](#atributos)
- [Trampas](#trampas)

## Una primera pantalla

Cada `screen` tiene sus controles indentados debajo. Varias pantallas van una al lado de otra.

```oak
wireframe format 4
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

## Formularios, navegación y datos

Casi todos los controles, en tres pantallas de teléfono.

```oak
wireframe format 4
device phone

screen "Formularios"
  header Pedido nuevo [items: ["Ayuda"]]
  input "Ana Soto" [items: ["Nombre"]]
  textarea [items: ["Nota"]]
  select [items: ["Ciudad"]]
  search
  datepicker [items: ["Día de entrega"]]
  radio [items: ["Tarjeta", "Transferencia"], checked]
  checkbox Enviarme la boleta [checked]
  toggle Envolver para regalo [checked]
  slider Propina [value: 30]
  button Guardar [variant: primary, width: fill]
  row
    button Fantasma [variant: ghost]
    button Borrar [variant: danger]
    button Otro [variant: secondary]

screen "Navegación y texto"
  navbar Acme
  breadcrumb [items: ["Inicio", "Pedidos", "1024"]]
  tabs [items: ["Todos", "Abiertos", "Listos"]]
  title Pedido 1024
  text El repartidor lo retira hoy.
  link Seguir el paquete
  row
    badge Pagado [variant: primary]
    badge En espera [variant: secondary]
    badge Falló [variant: danger]
  divider
  stepper [items: ["Pagado", "Armado", "Enviado"], value: 50]
  menu Acciones [items: ["Editar", "Duplicar", "Borrar"]]
  pagination
  spacer [height: 20]
  footer [items: ["Inicio", "Pedidos", "Cuenta"]]

screen "Datos y medios"
  alert Guardado [variant: primary]
  alert La tarjeta fue rechazada [variant: danger]
  image [height: 90]
  row
    avatar Ana Soto
    icon [icon: bell]
  video [height: 90]
  map [height: 90]
  chart Ventas [items: ["3", "6", "4", "9", "7"]]
  list [items: ["Camisa azul|Talla M|20 €", "Calcetines|3 pares|9 €"]]
  progress [value: 70]
```

![Tres pantallas de teléfono con campos de formulario y botones, controles de navegación, y alertas, medios, un gráfico y una lista](../../images/es/type-wireframe-controls.svg)

## Una pantalla de escritorio

`row` pone controles uno al lado de otro, `column` uno debajo de otro, `card` y `section` los agrupan.

```oak
wireframe format 4
device desktop

screen "Pedidos"
  navbar Acme [items: ["Pedidos", "Stock", "Informes"]]
  row
    sidebar Tienda [items: ["Pedidos", "Clientes", "Ajustes"], width: 200]
    column
      header Pedidos [items: ["Exportar", "Pedido nuevo"]]
      row
        card Hoy
          title 42 pedidos
          progress [value: 70]
        card Atrasados
          title 3
          badge Revisarlos [variant: danger]
        card Ventas
          chart [items: ["3", "6", "4", "9", "7", "11"]]
      section Últimos pedidos
        table [items: ["Pedido|Cliente|Estado|Total", "1024|Ana|[Pagado]|46 €", "1025|Beto|[Pendiente]|13 €", "1026|Caro|[Rechazado]|30 €"]]
      footer "© Acme" [items: ["Términos", "Privacidad"]]
```

![Una pantalla de escritorio con barra superior, menú lateral, tres tarjetas, una tabla de pedidos y un pie](../../images/es/type-wireframe-desktop.svg)

## Un diálogo

Un `modal` tapa la pantalla. Sus `items` son sus botones; el último es el principal.

```oak
wireframe format 4
device tablet

screen "Borrar"
  navbar Acme [items: ["Pedidos", "Stock"]]
  title Pedido 1025
  list [items: ["Calcetines|3 pares|9 €", "Camisa azul|Talla M|20 €"]]
  modal ¿Borrar el pedido 1025? [items: ["Conservar", "Borrar"], variant: danger]
    text Esto no se puede deshacer.
    spacer [height: 6]
```

![Una pantalla de tablet, oscurecida, con un diálogo que pregunta si borrar un pedido](../../images/es/type-wireframe-modal.svg)

## Controles

| Control | Qué hacen `items`, el texto y `value` |
|---|---|
| `row`, `column` | áreas para otros controles, lado a lado o uno debajo de otro |
| `card`, `section` | áreas para otros controles, con el texto como título |
| `modal` | el texto es el título; `items` son los botones |
| `navbar` | el texto es la marca; `items` son los enlaces, y un teléfono muestra un botón de menú en su lugar |
| `sidebar` | el texto es el título; `items` son las entradas, la primera marcada |
| `header` | el texto es el título; `items` son botones |
| `footer` | el texto; `items` son enlaces, y en un teléfono son una barra de pestañas |
| `tabs`, `menu` | `items` son las entradas, la primera marcada |
| `breadcrumb` | `items` son el camino, el último es donde estás |
| `stepper` | `items` son los pasos; `value` de 0 a 100 dice cuánto avanzaste |
| `pagination` | `items` son los números de página; sin ellos tiene los suyos |
| `title`, `text`, `link`, `badge`, `alert` | el texto |
| `divider`, `spacer` | una línea, o un espacio vacío de un `height` |
| `button` | el texto; `icon` va antes |
| `input`, `textarea`, `select`, `search`, `datepicker` | el primer ítem es la etiqueta de arriba; el texto es lo escrito en el campo |
| `checkbox`, `radio`, `toggle` | el texto, o varias opciones en `items`; `checked` marca la primera |
| `slider`, `progress` | `value` de 0 a 100 |
| `image`, `video`, `map` | un área de un `height` |
| `avatar`, `icon` | el nombre junto a la imagen, o un [ícono](../icons.md#íconos) |
| `chart` | `items` son números: el alto de cada barra |
| `list` | cada ítem es `"título\|subtítulo\|valor"` |
| `table` | cada ítem es una fila con celdas separadas por `\|`; la primera es el encabezado; `[texto]` en una celda es una insignia |

Una insignia en una tabla tiene color solo con estas palabras: `pagado`, `activo`, `completado`, `entregado`, `pendiente`, `en curso`, `rechazado`, `cancelado`, `error`.

## Atributos

| Atributo | Valores |
|---|---|
| `items` | una lista de textos: `["a", "b"]` |
| `variant` | `default`, `primary`, `secondary`, `danger`, `ghost` |
| `width` | un número o `fill` |
| `height` | un número |
| `checked` | para `checkbox`, `radio` y `toggle` |
| `value` | 0 a 100 |
| `icon` | un [ícono](../icons.md#íconos) |
| `note` | una nota adhesiva al lado del control |

## Trampas

- Sin texto, `navbar`, `header` y `footer` escriben una palabra de muestra. Dales tu propio texto.
- Un control va dentro de una `screen`.

```oak invalid
wireframe format 4
button Ir
```

```text
2:1 Los controles van dentro de una pantalla: escribe screen "Nombre" y los controles indentados debajo.
```
