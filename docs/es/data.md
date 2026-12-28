# Datos

Tablas de datos, y piezas que las muestran: tablas vivas, gráficos, medidores, colores por valor y cuánto tarda cada llamada.

Todo lo de aquí necesita [`format 3`](language.md#format-3) o superior. En un archivo nuevo, escribe `format 4` al final de la primera línea.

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
chart bar format 4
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
architecture right format 4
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

![Una caja de base de datos que muestra sus filas; aparece una fila nueva y otra cambia de estado](../images/es/data-table.svg)

`table` dice qué tabla. `show` elige las columnas; sin él, las cuatro primeras. `rows` es cuántas se ven, de 1 a 20. Si hay más, ves las últimas y un texto chico dice cuántas faltan.

## Un gráfico junto al diagrama

Una forma libre puede ser un gráfico. Sigue las filas mientras corre la escena.

```oak
architecture right format 4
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

Un medidor muestra cuánto tiene una medida, y si eso está bien.

```oak animated
architecture right format 4

dial "Cocina" [meter: pedidos, meterAs: dial, value: 12, warn: 30, crit: 45, max: 50]
bar "Horno" [meter: calor, meterAs: bar, value: 90, warn: 220, crit: 260, max: 300, unit: "°C"]
line "Repartidores" [meter: ocupados, meterAs: line, value: 20, warn: 70, crit: 90, max: 100, unit: "%"]
num "Espera" [meter: minutos, meterAs: number, value: 8, warn: 20, crit: 30, max: 60, unit: " min"]
dial -> bar
bar -> line
line -> num

animate scene
  step : "Empieza el almuerzo" hold 1500ms
    set dial [pedidos: 34, over: 1200ms]
    set bar [calor: 230, over: 1200ms]
    set line [ocupados: 55, over: 600ms]
    set num [minutos: 14, over: 1200ms]
  step : "Todo a la vez" hold 2500ms
    set dial [pedidos: 48, over: 1200ms]
    set bar [calor: 265, over: 1200ms]
    set line [ocupados: 93, over: 600ms]
    set num [minutos: 34, over: 1200ms]
```

![Un dial, una barra, una línea y un número que suben juntos hasta que cada uno dice que algo anda mal](../images/es/data-meters.svg)

| Campo | Qué dice | Sin él |
|---|---|---|
| `meter` | el nombre de lo que mides; `set api [cpu: 80]` mueve el medidor `cpu` | obligatorio |
| `meterAs` | `bar`, `dial`, `line` o `number` | `bar` |
| `value` | el valor al empezar | ninguno |
| `warn`, `crit` | desde estos valores cambian el color y una palabra | sin estados |
| `max` | el final de la escala | un número redondo sobre los límites; 100 para `%` |
| `unit` | el texto después del número: `"%"`, `" min"` | nada |

- Si lo malo es lo bajo, escribe `crit` por debajo de `warn`: `warn: 20, crit: 5`.
- Una `line` guarda los últimos valores, así que necesita algunos cambios para tener forma.

## Un mapa de calor

`heat` pinta las cajas con un número de una tabla. Funciona en architecture y en flow.

```oak
architecture right format 4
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
architecture right format 4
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
architecture right format 4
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

Van en los pasos de una [escena](scenes.md#las-acciones-de-un-paso), como `send` y `play`. También van bajo [`on tap`](interaction.md#toca-una-pieza) y en un [escenario](interaction.md#escenarios-varias-historias). La tabla y el gráfico cambian juntos.

```oak animated
architecture right format 4

dataset pedidos "Pedidos"
  columns id number, producto text, total number, estado text
  row 1001, Zapatillas, 46, pagado
  row 1002, Polera, 13, pendiente
  row 1003, Bolso, 30, rechazado
  row 1004, Gorro, 20, pagado

api "API de pedidos" [tech: nestjs]
db "Pedidos" [tech: postgres, table: pedidos, show: [id, producto, total, estado], rows: 6]
api -> db
shape sales chart "Ventas" [chart: bar, data: pedidos, by: producto, sum: total, width: 460, height: 230] @ 0,260

animate scene
  step : "select marca algunas filas" hold 2s
    select pedidos [estado: pagado]
  step : "delete quita una" hold 2s
    delete pedidos 1003
  step : "insert agrega una y update la cambia" hold 3s
    insert pedidos 1005, Bufanda, 25, pendiente
      update pedidos 1005 [estado: pagado, total: 40, delay: 600ms]
```

![Se marcan algunas filas de una tabla, una desaparece y aparece una nueva que después cambia; las barras del gráfico la siguen](../images/es/data-actions.svg)

| Acción | Qué hace |
|---|---|
| `insert pedidos 1004, Gorro, 20, pagado` | agrega una fila |
| `update pedidos 1002 [estado: pagado]` | cambia celdas de la fila con esa clave |
| `delete pedidos 1002` | quita la fila |
| `select pedidos [estado: pagado]` | marca las filas que son así y atenúa las demás |
| `set api [cpu: 80, over: 2s]` | mueve un medidor |
| `count ventas 0 -> 1000 [before: "$"]` | [cuenta](scenes.md#cuenta-un-número) en el título de una caja o en el texto de una forma libre; `with` es `up`, `wheel` o `jump` |
| `write api "Pagado" [with: type]` | [cambia](scenes.md#escribe-un-texto) el texto chico de una caja, o su título con `on: title`; `with` es `fade`, `type` o `flip` |
| `camera api [zoom: 1.6]` | [se acerca](scenes.md#mueve-la-vista) a una pieza; `camera all` vuelve, `camera follow pedido` va con un paquete y `cut` cambia de una vez |
| `data pedido "POST /cobros" [id: 7]` | cambia el título y los [campos](interaction.md#paquetes-con-campos) de un paquete |
| `value stock 2` | cambia un [dato del escenario](interaction.md#datos-que-viven-en-el-dibujo) y su etiqueta |

- `insert`, `update`, `delete`, `select` y `value` tardan 400 ms, y `data` tarda 250 ms. `over` cambia eso, y `delay` las hace esperar.
- Los cambios de las filas se quedan hasta el fin de la vuelta. `select` termina con su paso.
- Una fila con una clave que ya está, o una clave que no existe, da un aviso y no cambia nada.

## Qué muestra una imagen quieta

`render` sin `animated`, y `paint`, muestran los datos como están al principio. Un mapa de calor muestra su último momento. Una traza sale completa.
