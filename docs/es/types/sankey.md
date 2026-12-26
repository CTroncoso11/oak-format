# Sankey

Cómo se reparte una cantidad de una etapa a la siguiente. Mientras más ancha la banda, más grande la cantidad.

```oak
sankey right format 3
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

- La primera línea siempre lleva `format 3`.
- `id "Título" [color: green]` es una etapa. `a -> b : 420` es una cantidad, y debe ser mayor que 0.
- Las bandas no pueden dar la vuelta.
- `unit` se escribe con cada número.

## Desde datos

Una [tabla de datos](../data.md#una-tabla-de-datos) puede dar las bandas. `steps` tiene la columna de cada etapa.

```oak
sankey right format 3
dataset pedidos "Pedidos"
  columns id number, ciudad text, pago text, estado text, total number
  row 1001, Santiago, Tarjeta, pagado, 46
  row 1002, Temuco, Transferencia, rechazado, 13
  row 1003, Temuco, Tarjeta, pagado, 30
data pedidos [steps: [ciudad, pago, estado], sum: total, color: estado]
```

![Bandas de dos ciudades a dos formas de pago, y de ahí a pagado y rechazado](../../images/es/type-sankey-data.svg)

`sum`, `avg` o `count` dicen qué se mide. `color` es la columna que da el color. Ahí no escribes conexiones a mano.
