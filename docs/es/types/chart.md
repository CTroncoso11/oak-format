# Números (chart)

Unos pocos números, dibujados como un gráfico. Úsalo para comparar, para mostrar las partes de un total o un cambio en el tiempo.

- [Elige un tipo](#elige-un-tipo)
- [Números que escribes](#números-que-escribes)
- [Partes de un total](#partes-de-un-total)
- [Un gráfico desde datos](#un-gráfico-desde-datos)
- [Los tipos de format 3](#los-tipos-de-format-3)
- [Un gráfico junto a un diagrama](#un-gráfico-junto-a-un-diagrama)
- [Trampas](#trampas)

## Elige un tipo

El tipo va en la primera línea: `chart bar`. Aquí están todos, cada uno con datos parecidos.

```oak
flow right format 4

dataset ventas "Ventas"
  columns id number, semana number, canal text, total number
  row 1, 1, Web, 2400
  row 2, 1, App, 1500
  row 3, 2, Web, 2800
  row 4, 2, App, 2100
  row 5, 3, Web, 2600
  row 6, 3, App, 2900
  row 7, 4, Web, 3400
  row 8, 4, App, 3800
dataset pasos "Compra"
  columns id number, paso text, personas number
  row 1, Visita, 900
  row 2, Carro, 460
  row 3, Pago, 290
  row 4, Pagado, 230
dataset notas "Notas"
  columns id number, aspecto text, tienda text, nota number
  row 1, Precio, Norte, 8
  row 2, Precio, Sur, 5
  row 3, Rapidez, Norte, 5
  row 4, Rapidez, Sur, 9
  row 5, Surtido, Norte, 9
  row 6, Surtido, Sur, 6
  row 7, Trato, Norte, 6
  row 8, Trato, Sur, 8
  row 9, Cambios, Norte, 7
  row 10, Cambios, Sur, 8
dataset viajes "Viajes"
  columns id number, km number, minutos number, en text, orders number
  row 1, 1, 9, Bici, 1
  row 2, 2, 13, Bici, 2
  row 3, 3, 21, Bici, 3
  row 4, 4, 27, Bici, 1
  row 5, 5, 31, Bici, 2
  row 6, 2, 16, Furgón, 3
  row 7, 4, 19, Furgón, 1
  row 8, 6, 24, Furgón, 2
  row 9, 8, 29, Furgón, 3
  row 10, 9, 36, Furgón, 1
dataset atrasos "Pedidos atrasados"
  columns id number, dia text, hora text, tarde number
  row 1, Lun, 12 h, 2
  row 2, Mar, 12 h, 4
  row 3, Mié, 12 h, 3
  row 4, Jue, 12 h, 9
  row 5, Lun, 18 h, 5
  row 6, Mar, 18 h, 7
  row 7, Mié, 18 h, 8
  row 8, Jue, 18 h, 14

shape bar chart "bar" [chart: bar, data: ventas, by: semana, sum: total, split: canal, width: 310, height: 220] @ 0,0
shape hbar chart "hbar" [chart: hbar, data: pasos, by: paso, sum: personas, width: 310, height: 220] @ 330,0
shape stacked chart "stacked" [chart: stacked, data: ventas, by: semana, sum: total, split: canal, width: 310, height: 220] @ 660,0
shape line chart "line" [chart: line, data: ventas, by: semana, sum: total, split: canal, width: 310, height: 220] @ 0,240
shape area chart "area" [chart: area, data: ventas, by: semana, sum: total, width: 310, height: 220] @ 330,240
shape combo chart "combo" [chart: combo, data: ventas, by: semana, sum: total, width: 310, height: 220] @ 660,240
shape pie chart "pie" [chart: pie, data: ventas, by: canal, sum: total, width: 310, height: 220] @ 0,480
shape donut chart "donut" [chart: donut, data: viajes, by: en, count, width: 310, height: 220] @ 330,480
shape funnel chart "funnel" [chart: funnel, data: pasos, by: paso, sum: personas, width: 310, height: 220] @ 660,480
shape scatter chart "scatter" [chart: scatter, data: viajes, x: km, y: minutos, color: en, size: orders, width: 310, height: 220] @ 0,720
shape radar chart "radar" [chart: radar, data: notas, by: aspecto, sum: nota, split: tienda, width: 310, height: 220] @ 330,720
shape heatmap chart "heatmap" [chart: heatmap, data: atrasos, x: dia, y: hora, color: tarde, width: 310, height: 220] @ 660,720
```

![Doce gráficos pequeños, uno de cada tipo, con su nombre arriba](../../images/es/type-chart-kinds.svg)

| Tipo | Sirve para |
|---|---|
| `bar` | comparar |
| `hbar` | comparar, con nombres largos |
| `stacked` | las partes de un total, momento a momento |
| `line`, `area` | un cambio en el tiempo |
| `pie`, `donut` | las partes de un total; un círculo por cada serie |
| `combo` | las barras de cada momento, y una línea que las va sumando |
| `scatter` | dos números de cada cosa |
| `radar` | de 3 a 8 notas de unas pocas cosas |
| `funnel` | cuántos quedan después de cada paso |
| `heatmap` | un número por celda |

Los primeros siete funcionan en cualquier archivo. `combo`, `scatter`, `radar`, `funnel` y `heatmap` necesitan `format 3` o superior. La imagen de arriba también, porque usa [formas libres](../shapes-and-comments.md#formas-libres) de tipo `chart`, que muestran su leyenda adentro.

## Números que escribes

```oak
chart bar format 4
unit "k€"
yMin 0
categories Ene, Feb, Mar, Abr
series Ventas 12, 19, 15, 22
series "Costos fijos" 8, 9, 9, 10
series Meta 14, 16, 18, 20 [status: prop]
```

![Barras de ventas, costos fijos y una meta en cuatro meses](../../images/es/type-chart.svg)

| Línea o atributo | Qué hace |
|---|---|
| `categories Ene, Feb` | los nombres del eje |
| `series Ventas 12, 19` | una serie: un nombre y un número por categoría |
| `status: prop` | marca una serie como proyección, con un color más pálido |
| `status: risk` | marca una serie como riesgo |
| `unit "k€"` | se agrega después de cada número |
| `yMin`, `yMax` | fijan la escala del eje |
| `showValues off` | oculta los números |
| `aspect 2` | el ancho dividido por el alto |

- Un nombre con espacios necesita comillas: `series "Costos fijos" 8, 9`.
- En tu página, los nombres de las series o de las partes van en una leyenda bajo el dibujo. [No están en el archivo SVG](../limits.md#lo-que-el-svg-no-tiene), por eso no los ves en las imágenes de un solo gráfico.

## Partes de un total

```oak
chart donut format 4
unit "%"
categories Web, App, Tienda
series Pedidos 55, 30, 15
```

![Una dona con los pedidos de la web, la app y la tienda](../../images/es/type-chart-donut.svg)

## Un gráfico desde datos

Con `format 3` o superior, un gráfico lee una [tabla de datos](../data.md#una-tabla-de-datos). En lugar de `categories` y `series` hay una línea, `data`.

```oak
chart combo format 4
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
| `x`, `y` | las columnas de los dos ejes de un `scatter` o un `heatmap` |
| `color` | la columna que agrupa los puntos de un `scatter`, o que da el número de un `heatmap` |
| `size` | la columna que da el tamaño de cada punto de un `scatter` |
| `max` | el tope de la escala de color de un `heatmap` |

## Los tipos de format 3

Un `scatter` también puede tener sus puntos escritos a mano: `points x, y, grupo`.

```oak
chart scatter format 4
title "Distancia y tiempo"
points 1, 9, Bici
points 2, 13, Bici
points 3, 21, Bici
points 5, 31, Bici [size: 3, label: "Cerro"]
points 4, 19, Furgón
points 6, 24, Furgón
points 9, 36, Furgón
```

![Puntos de dos grupos: el tiempo crece con la distancia, y la bici es más lenta](../../images/es/type-chart-scatter.svg)

```oak
chart funnel format 4
categories Visitas, Carro, Pago, Pagado
series Pedidos 900, 420, 260, 210
```

![Un embudo de cuatro pasos, y cuántos se pierden en cada uno](../../images/es/type-chart-funnel.svg)

```oak
chart heatmap format 4
dataset dia "Un día"
  columns id number, servicio text, hora number, latencia number
  row 1, API, 9, 180
  row 2, API, 13, 720
  row 3, Pagos, 9, 110
  row 4, Pagos, 13, 650
data dia [x: hora, y: servicio, color: latencia, max: 900]
```

![Cuatro celdas, más oscuras donde la latencia es más alta](../../images/es/type-chart-heatmap.svg)

Con `format 3` o superior una torta o una dona tiene 6 partes como máximo: las más chicas se juntan en una.

## Un gráfico junto a un diagrama

Una forma libre de tipo `chart` pone un gráfico en cualquier tipo de diagrama. Sus corchetes llevan el tipo y la consulta: `[chart: bar, data: pedidos, by: hora, sum: total]`. La [primera imagen de esta página](#elige-un-tipo) tiene doce. Mira las [formas libres](../shapes-and-comments.md#tablas-listas-contenedores-y-gráficos).

## Trampas

- `categories` y los números de cada `series` van en el mismo orden.
- Un `funnel` dibuja solo la primera serie.
- Una `line` o un `area` que lee datos necesita categorías con un orden: números o fechas.
- Un `radar` y un `funnel` no aceptan números negativos.
