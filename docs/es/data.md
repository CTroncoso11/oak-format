# Datos en un diagrama

Tablas de datos, y piezas que los muestran: tablas vivas, gráficos, medidores, colores por valor y cuánto tarda cada llamada.

Todo lo de aquí necesita `format 3` al final de la primera línea. También trae todo lo de [`format 2`](language.md#format-2).

- [Una tabla de datos](#una-tabla-de-datos)
- [Una tabla viva en una caja](#una-tabla-viva-en-una-caja)
- [Un gráfico junto al diagrama](#un-gráfico-junto-al-diagrama)
- [Medidores](#medidores)
- [Un mapa de calor](#un-mapa-de-calor)
- [Endpoints](#endpoints)
- [Tiempos y trazas](#tiempos-y-trazas)
- [Acciones que cambian los datos](#acciones-que-cambian-los-datos)
- [Qué muestra una imagen quieta](#qué-muestra-una-imagen-quieta)

## Una tabla de datos

`dataset` le da un nombre a una tabla. Debajo van sus columnas, con su tipo, y una línea por fila.

```oak
chart bar format 3
title "Ventas por producto"
unit " USD"
dataset pedidos "Pedidos"
  columns id number, producto text, total number, pagado bool
  row 1001, Zapatillas, 46, true
  row 1002, "Polera, azul", 13, true
  row 1003, Zapatillas, 46, none
data pedidos [by: producto, sum: total]
```

![Dos barras: 92 de las zapatillas y 13 de la polera azul](../images/es/data-dataset.svg)

- Los tipos son `text`, `number` y `bool`. Una columna sin tipo es `text`.
- `none` es una celda vacía. Un texto con una coma necesita comillas.
- La primera columna es la clave de la fila. No puede quedar vacía ni repetirse.

Una línea `data pedidos […]` en un [gráfico](types/chart.md#un-gráfico-desde-datos) o en un [sankey](types/sankey.md) lee la tabla. No escribes los números otra vez.

## Una tabla viva en una caja

```oak animated
architecture right format 3
dataset pedidos "Pedidos"
  columns id number, producto text, total number, estado text
  row 1001, Zapatillas, 46, pagado
  row 1002, Polera, 13, pendiente

packet pedido "Pedido" [shape: pill, size: 20]
api "API" [tech: nestjs]
base "Pedidos" [tech: postgres, table: pedidos, show: [id, producto, estado], rows: 4]
api -> base

animate scene
  step : "Un pedido nuevo es una fila nueva" hold 2s
    send pedido api -> base
      insert pedidos 1003, Mochila, 30, pendiente
  step : "El banco dice que sí" hold 2s
    update pedidos 1002 [estado: pagado]
```

![Una caja de base de datos que muestra sus filas; entra una fila nueva y otra cambia de estado](../images/es/data-table.svg)

`table` dice qué tabla. `show` elige las columnas; sin él, las cuatro primeras. `rows` es cuántas se ven, de 1 a 20. Si hay más, ves las últimas y un texto chico dice cuántas faltan.

## Un gráfico junto al diagrama

Una forma libre puede ser un gráfico. Sigue las filas mientras corre la escena.

```oak
architecture right format 3
dataset pedidos "Pedidos"
  columns id number, producto text, total number, estado text
  row 1001, Zapatillas, 46, pagado
  row 1002, Polera, 13, pagado
  row 1003, Mochila, 30, rechazado
api "API" [tech: nestjs]
base "Pedidos" [tech: postgres]
api -> base
shape ventas chart "Ventas" [chart: stacked, data: pedidos, by: producto, sum: total, split: estado, width: 420, height: 260] @ 0,120
```

![Dos cajas y, debajo, un gráfico de las ventas por producto](../images/es/data-chart-shape.svg)

Los campos después de `data` son los de la [consulta](types/chart.md#un-gráfico-desde-datos).

## Medidores

```oak animated
architecture right format 3
api "API" [meter: cpu, meterAs: dial, value: 40, warn: 70, crit: 85, max: 100, unit: "%"]
base "Pedidos" [meter: cpu, meterAs: bar, value: 62, warn: 70, crit: 85, max: 100, unit: "%"]
api -> base

animate scene
  step : "Entra más gente" hold 2s
    set api [cpu: 80, over: 2s]
    set base [cpu: 92, over: 2s]
```

![Dos cajas con un dial y una barra que suben hasta decir que algo anda mal](../images/es/data-meters.svg)

`meter` es el nombre de lo que mides, y `set api [cpu: 80]` lo mueve. `meterAs` es `bar`, `dial`, `line` o `number`. Desde `warn` y desde `crit` cambian el color y una palabra.

## Un mapa de calor

`heat` pinta las cajas con un número de una tabla. Funciona en architecture y en flow.

```oak
architecture right format 3
dataset dia "Un día"
  columns id number, servicio text, hora number, latencia number
  row 1, api, 9, 180
  row 2, pagos, 9, 110
  row 3, api, 18, 720
  row 4, pagos, 18, 650
api "API"
pagos "Pagos"
api -> pagos
heat latencia [data: dia, on: servicio, time: hora, max: 900]
```

![Dos cajas pintadas según su latencia, con sus números y una leyenda de colores](../images/es/data-heat.svg)

`on` es la columna con el id de la caja. Con `time`, tu página muestra un deslizador bajo el dibujo, y una persona lo mueve de un momento a otro. El dibujo empieza en el último.

## Endpoints

```oak
architecture right format 3
cliente "Cliente" [tech: mobile]
api "API de pedidos" [tech: nestjs]
  endpoint listar GET /pedidos [status: 200]
  endpoint crear POST /pedidos [status: 201, note: "Crea un pedido y lo cobra"]
base "Pedidos" [tech: postgres]
cliente -> api.crear
api.listar -> base
```

![Una caja de API con dos filas, GET y POST, cada una con su propia flecha](../images/es/data-endpoints.svg)

`endpoint id MÉTODO ruta`, indentado bajo su caja. Los métodos son `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, `WS`, `GRPC` y `EVENT`. El nombre `api.crear` sirve en una conexión, en `send`, en `play` y en `set`. Con [`body`](interaction.md#cuerpos-lo-que-lleva-un-mensaje), un toque en la fila lo abre.

## Tiempos y trazas

```oak
architecture right format 3
cliente "Cliente"
api "API"
catalogo "Catálogo"
carro "Carro"
cliente -> api [latency: 40ms]
api -> catalogo [latency: 120ms]
api -> carro [latency: 60ms]

trace "GET /inicio" [limit: 250ms]
  cliente -> api
    api -> catalogo
    api -> carro
```

![Cuatro cajas con el tiempo de cada llamada, y debajo barras que suman 160 ms](../images/es/data-trace.svg)

`latency` escribe el tiempo en la conexión. `trace` suma los tiempos y los dibuja como barras. Las llamadas con la misma indentación corren juntas; una más indentada empieza cuando la llama la línea de arriba. Las que deciden el total llevan una marca. Con `limit`, una línea muestra lo máximo que aceptas.

## Acciones que cambian los datos

Van en los pasos de una [escena](scenes.md#las-acciones-de-un-paso), como `send` y `play`. También van bajo [`on tap`](interaction.md#toca-una-pieza) y en un [escenario](interaction.md#escenarios).

| Acción | Qué hace |
|---|---|
| `insert pedidos 1004, Gorro, 20, pagado` | agrega una fila |
| `update pedidos 1002 [estado: pagado]` | cambia celdas de la fila con esa clave |
| `delete pedidos 1002` | quita la fila |
| `select pedidos [estado: pagado]` | marca las filas que son así y atenúa las demás |
| `set api [cpu: 80, over: 2s]` | mueve un medidor |
| `count ventas 0 -> 1000 [before: "$"]` | cuenta en el título de una caja o en un texto libre; `with` es `up`, `wheel` o `jump` |
| `write api "Pagado" [with: type]` | cambia el texto chico de una caja, o su título con `on: title`; `with` es `fade`, `type` o `flip` |
| `camera api [zoom: 1.6]` | se acerca a una pieza; `camera all` vuelve, `camera follow pedido` va con un paquete y `cut` cambia de una vez |
| `data pedido "POST /cobros" [id: 7]` | cambia el título y los [campos](interaction.md#paquetes-con-campos) de un paquete |
| `value stock 2` | cambia un [dato del escenario](interaction.md#datos-que-viven-en-el-dibujo) y su etiqueta |

## Qué muestra una imagen quieta

`render` sin `animated`, y `paint`, muestran los datos como están al principio. Un mapa de calor muestra su último momento. Una traza sale completa.
