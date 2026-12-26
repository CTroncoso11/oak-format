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
