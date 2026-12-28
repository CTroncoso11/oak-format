# Cantidades repartidas (sankey)

Cómo se reparte una cantidad de una etapa a la siguiente. Mientras más ancha la banda, más grande la cantidad. Úsalo para dinero, visitas, pedidos o energía que se divide y se junta.

- [Un primer sankey](#un-primer-sankey)
- [Etapas y cantidades](#etapas-y-cantidades)
- [Colores y dirección](#colores-y-dirección)
- [Desde datos](#desde-datos)
- [Anima el flujo](#anima-el-flujo)
- [Trampas](#trampas)

## Un primer sankey

```oak
sankey right format 4
title "Por dónde pasan los pedidos"
unit "$"
web "Web"
app "App"
tarjeta "Tarjeta"
transferencia "Transferencia"
pagado "Pagado" [color: green]
rechazado "Rechazado" [color: red]
web -> tarjeta : 420
web -> transferencia : 180
app -> tarjeta : 260
tarjeta -> pagado : 610
tarjeta -> rechazado : 70
transferencia -> pagado : 140
transferencia -> rechazado : 40
```

![Bandas que van de la web y la app a la tarjeta y la transferencia, y de ahí a pagado y rechazado](../../images/es/type-sankey.svg)

## Etapas y cantidades

| Línea | Qué es |
|---|---|
| `sankey right format 4` | la primera línea; `right` o `down`. Necesita `format 3` o superior |
| `id "Título" [color: green]` | una etapa |
| `a -> b : 420` | una cantidad de una etapa a otra; mayor que 0 |
| `unit "$"` | se escribe con cada número |

Cada etapa muestra su cantidad y su parte del total.

## Colores y dirección

`color` acepta `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"`. `down` dibuja el flujo de arriba abajo.

```oak
sankey down format 4
unit "k€"
sales "Ventas" [color: blue]
web "Web" [color: "#7b4fc9"]
shop "Tienda"
cost "Costos" [color: red]
profit "Ganancia" [color: green]
web -> sales : 60
shop -> sales : 40
sales -> cost : 70
sales -> profit : 30
```

![Bandas de la web y la tienda hacia abajo hasta las ventas, y de ahí a costos y ganancia](../../images/es/type-sankey-down.svg)

## Desde datos

Una [tabla de datos](../data.md#una-tabla-de-datos) puede dar las bandas. `steps` tiene la columna de cada etapa, y las columnas pasan a ser títulos.

```oak
sankey right format 4
dataset pedidos "Pedidos"
  columns id number, ciudad text, pago text, estado text, total number
  row 1001, Santiago, Tarjeta, pagado, 46
  row 1002, Temuco, Transferencia, rechazado, 13
  row 1003, Temuco, Tarjeta, pagado, 30
data pedidos [steps: [ciudad, pago, estado], sum: total, color: estado]
```

![Bandas de dos ciudades a dos formas de pago, y de ahí a pagado y rechazado](../../images/es/type-sankey-data.svg)

| Campo | Qué dice |
|---|---|
| `steps` | las columnas de las etapas, dos o más |
| `sum`, `avg` o `count` | qué se mide; solo uno de ellos |
| `color` | la columna que da el color de las bandas |

Con `data`, no escribes etapas ni conexiones a mano.

## Anima el flujo

```oak animated
sankey right format 4
unit "$"
web "Web"
tarjeta "Tarjeta"
pagado "Pagado" [color: green]
rechazado "Rechazado" [color: red]
web -> tarjeta : 610
tarjeta -> pagado : 540
tarjeta -> rechazado : 70

animate build 6s
```

![Las etapas y las bandas aparecen de izquierda a derecha](../../images/es/type-sankey-play.svg)

## Trampas

- La primera línea necesita `format 3` o superior.
- Las bandas no pueden dar la vuelta.

```oak invalid
sankey right format 4
a "Web"
b "Tarjeta"
a -> b : 3
b -> a : 1
```

```text
5:1 El flujo no puede volver atrás: a -> b -> a.
```
