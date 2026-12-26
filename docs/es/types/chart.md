# Gráfico (chart)

Unos pocos números, dibujados.

```oak
chart bar
unit "k€"
yMin 0
categories Ene, Feb, Mar, Abr
series Ventas 12, 19, 15, 22
series "Costos fijos" 8, 9, 9, 10
series Meta 14, 16, 18, 20 [status: prop]
```

![Barras de ventas, costos fijos y una meta en cuatro meses](../../images/es/type-chart.svg)

El tipo de gráfico va en la primera línea:

| Tipo | Sirve para |
|---|---|
| `bar` | comparar |
| `hbar` | comparar, con nombres largos |
| `stacked` | las partes de un total |
| `line`, `area` | un cambio en el tiempo |
| `pie`, `donut` | las partes de un solo total; usan solo la primera serie |

```oak
chart donut
unit "%"
categories Web, App, Tienda
series Pedidos 55, 30, 15
```

![Una dona con los pedidos de la web, la app y la tienda](../../images/es/type-chart-donut.svg)

- En tu página, los nombres de las series o de las partes van en una leyenda bajo el dibujo. [No están en el archivo SVG](../limits.md#lo-que-el-svg-no-tiene), por eso no los ves en estas imágenes.
- `categories` y los números de cada `series` van en el mismo orden.
- Un nombre con espacios necesita comillas: `series "Costos fijos" 8, 9`.
- `status: prop` marca una serie como proyección.
- `unit` se agrega después de cada número. `yMin` y `yMax` fijan la escala. `showValues off` oculta los números.

## Un gráfico desde datos

Con `format 3`, un gráfico lee una [tabla de datos](../data.md#una-tabla-de-datos). En lugar de `categories` y `series` hay una línea, `data`.

```oak
chart combo format 3
title "Ventas por hora"
unit "$"
dataset pedidos "Pedidos"
  columns id number, hora number, total number
  row 1001, 9, 46
  row 1002, 9, 13
  row 1003, 10, 30
  row 1004, 11, 25
data pedidos [by: hora, sum: total, sort: name]
```

![Barras con las ventas de tres horas, y encima una línea que las va sumando](../../images/es/type-chart-combo.svg)

| Campo | Qué dice |
|---|---|
| `by` | la columna de las categorías |
| `sum`, `avg` o `count` | qué se mide; solo uno de ellos |
| `split` | la columna que forma las series |
| `sort` | `value` o `name` |
| `top` | cuántas se ven; las demás se juntan en una |

## Los tipos de format 3

| Tipo | Sirve para |
|---|---|
| `combo` | las barras de cada momento, y una línea que las va sumando |
| `scatter` | dos números de cada cosa: `points 9, 46, pagado [size: 3]`, o `data` con `x`, `y`, `color` y `size` |
| `radar` | de 3 a 8 notas de unas pocas cosas |
| `funnel` | cuántos quedan después de cada paso |
| `heatmap` | un número por celda: `data` con `x`, `y` y `color` |

```oak
chart funnel format 3
categories Visitas, Carro, Pago, Pagado
series Pedidos 900, 420, 260, 210
```

![Un embudo de cuatro pasos, y cuántos se pierden en cada uno](../../images/es/type-chart-funnel.svg)

```oak
chart heatmap format 3
dataset dia "Un día"
  columns id number, servicio text, hora number, latencia number
  row 1, API, 9, 180
  row 2, API, 13, 720
  row 3, Pagos, 9, 110
  row 4, Pagos, 13, 650
data dia [x: hora, y: servicio, color: latencia, max: 900]
```

![Cuatro celdas, más oscuras donde la latencia es más alta](../../images/es/type-chart-heatmap.svg)

Con `format 3` una torta o una dona tiene 6 partes como máximo: las más chicas se juntan en una.
