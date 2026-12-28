# Toques y escenarios

Un diagrama que responde: una persona toca una pieza, elige un caso o abre lo que lleva un mensaje.

Todo lo de aquí necesita `format 3` o superior. En un archivo nuevo, escribe `format 4` al final de la primera línea. Funciona en `mount`, `run`, `<oak-diagram>` y `OakDiagram`, con mouse, con el dedo o con el teclado.

- [Toca una pieza](#toca-una-pieza)
- [Escenarios: varias historias](#escenarios-varias-historias)
- [Datos que viven en el dibujo](#datos-que-viven-en-el-dibujo)
- [Cuerpos: lo que lleva un mensaje](#cuerpos-lo-que-lleva-un-mensaje)
- [Paquetes con campos](#paquetes-con-campos)
- [Valores privados](#valores-privados)
- [Sabe lo que hace una persona en tu código](#sabe-lo-que-hace-una-persona-en-tu-código)
- [Qué descarga la página](#qué-descarga-la-página)

## Toca una pieza

```oak
architecture right format 4
packet pedido "Pedido" [shape: pill, size: 20]
api "API" [tech: nestjs]
base "Pedidos" [tech: postgres]
api -> base

on tap api [hint: hand]
  send pedido api -> base
    set base [fill: "#e4f3e9", stroke: green]
```

`on tap api` y, debajo, las [acciones](scenes.md#las-acciones-de-un-paso) que corren cuando una persona toca esa pieza. Una por pieza.

- `hint` es la señal que dice «tócame»: `ring` (la de siempre), `hand` o `none`.
- Con el teclado: Tab llega a la pieza, y Enter o Espacio la toca.
- Un toque también puede abrir otra página: mira [Pasa de una página a otra](pages.md#pasa-de-una-página-a-otra).
- Si algo se está reproduciendo, el toque espera a que termine y corre una vez.

## Escenarios: varias historias

El mismo dibujo, con varias historias. Cada una puede decir cómo debería terminar.

```oak
architecture right format 4
packet post "POST /pedidos" [shape: pill, size: 20]
packet bien "201" [color: green]
packet caida "503" [color: red]
cliente "Cliente"
api "API"
base "Pedidos"
cliente -> api
api -> base

scenario normal "Compra normal" [expect: 201]
  data stock: 3, base: normal
  step : "El cliente compra"
    send post cliente -> api
      send bien api -> cliente

scenario corte "Base caída" [expect: 503]
  data stock: 3, base: caida
  step : "La API lo dice" hold 2s
    send post cliente -> api
      send caida api -> cliente
```

Bajo el dibujo hay un botón por escenario, y uno que los corre todos seguidos. En una pantalla angosta son una lista.

- `data` dice qué valores tiene el caso. Se leen en una nota bajo el dibujo, y también [en el dibujo](#datos-que-viven-en-el-dibujo) si dices dónde.
- `expect` es lo que el último paquete debe decirle a quien preguntó primero. Al final lees «como se esperaba» o que no, con un signo y no solo con un color.

## Datos que viven en el dibujo

Di dónde se ve un dato, y cámbialo mientras corre el caso.

```oak
architecture right format 4
packet pedido "POST /pedidos" [shape: pill, size: 20]
packet bien "201" [color: green]
cliente "Cliente"
api "API"
base "Inventario"
cliente -> api
api -> base

scenario normal "Compra normal" [expect: 201]
  data stock: 3, reservas: 1 [on: base]
  data total: 46 [travels: true]
  data moneda: CLP
  step : "El cliente compra"
    send pedido cliente -> api
      value total 54
      send pedido api -> base
        value stock 2
          send bien api -> cliente
```

- `[on: base]` pone el dato en una etiqueta sobre el borde de abajo de esa caja: «stock 3». Está ahí desde el primer instante.
- `[travels: true]` lo pone sobre cada paquete que lleva un `send`, con el valor de ese momento.
- Un dato se ve en un solo lugar. Los de una misma línea comparten el suyo, y un escenario puede tener varias líneas `data`. Sin lugar, el dato queda solo en la nota.
- `value stock 2` es una acción: el dato cambia y su etiqueta pasa de verde a naranja. Tarda 400 ms, o lo que digas con `over`.
- Un `value` bajo [`on tap`](#toca-una-pieza) cambia los datos del caso que se acaba de ver.
- Un dato con nombre [privado](#valores-privados), como `token`, se dibuja `•••`.

## Cuerpos: lo que lleva un mensaje

```oak
architecture right format 4
cliente "Cliente"
api "API"
cliente -> api : POST /pedidos [body: pedido]

body pedido json [type: "application/json", title: "Pedido nuevo"] """
{
  "id": 1042,
  "lineas": [
    { "producto": "Zapatillas", "total": 46 },
    { "producto": "Polera", "total": 13 }
  ],
  "tarjeta": "4111 1111"
}
"""
```

![Un cliente y una API, y en la flecha una marca chica que dice json](../images/es/interaction-body.svg)

`body id formato """`, después el texto tal como es, y `"""` solo en la última línea. Adentro no hay comentarios ni nada que escapar.

- Los formatos son `json`, `xml`, `yaml`, `csv`, `form`, `multipart`, `sql`, `graphql` y `text`.
- `[body: pedido]` va en una conexión, en un mensaje de una [secuencia](types/sequence.md), en un [endpoint](data.md#endpoints) o en un paquete.
- La flecha tiene una marca chica. Un toque en ella abre una ventana con el texto en colores. Cuando el formato los tiene, hay también un árbol y una tabla.
- Si el texto está mal escrito, la ventana dice en qué línea y muestra el texto.

## Paquetes con campos

Un paquete puede mostrar lo que lleva, y una acción puede cambiarlo en el camino.

```oak animated
architecture right format 4

packet pedido "POST /pedidos" [open: arrive]
  producto: "Zapatillas"
  total: 46
  token: "tok_9f2" [private]

client "Tienda web" [tech: react]
api "API de pedidos" [tech: nestjs]
bank "Banco" [icon: payment]
client -> api : pedido
api -> bank : cobro

animate scene
  step : "El pedido se abre al llegar" hold 2s
    send pedido client -> api
  step : "data cambia su título y sus campos" hold 3s
    data pedido "POST /cobros" [total: 52, id: 1042, token: none]
      send pedido api -> bank
```

![Un pedido viaja a la API y se abre como una tarjeta chica; después cambian su título y sus campos y sigue hasta el banco](../images/es/interaction-fields.svg)

| Escribo | Qué hace |
|---|---|
| `total: 46`, bajo `packet` | un campo del paquete |
| `[private]`, en un campo | el valor se dibuja `•••` |
| `[open: arrive]`, en el paquete | la tarjeta se abre al final del camino |
| `[open: always]`, u `open` solo | la tarjeta queda abierta |
| `[headers]`, en el paquete | cuando el título empieza con un método, como `POST /pedidos`, la tarjeta muestra además `Content-Type`, y `Authorization` tapado cuando un campo es un token |
| `[body: pedido]`, en el paquete | lleva un [cuerpo](#cuerpos-lo-que-lleva-un-mensaje) |
| `data pedido "POST /cobros" [total: 52]`, en un paso | cambia el título y los campos desde ahí; `none` quita un campo |

- Un paquete tiene hasta 12 campos.
- `data` cambia los paquetes que salen después. Indenta el `send` debajo.

## Valores privados

- Un campo con `[private]` se dibuja `•••`. Su valor nunca está en el SVG.
- En la ventana de un cuerpo, los valores que se llaman `token`, `clave`, `contraseña`, `password`, `pass`, `secret`, `tarjeta`, `card`, `correo`, `mail`, `rut` o `cvv` son `•••`. Otros nombres no se tapan. Su texto no está en la página hasta que una persona aprieta «Mostrar datos privados». «Copiar» copia lo que se ve.
- El texto `.oak` tiene todo lo que escribiste. Si tu página recibe ese texto, una persona puede leerlo. Por eso usa datos inventados.

## Sabe lo que hace una persona en tu código

```ts
import { mount } from 'oak-format';

export function watch(place: HTMLElement, text: string): void {
  const viewer = mount(place, text, {
    onTap: (id) => console.log(`tocó ${id}`),
    onScenario: ({ id, isAsExpected }) => console.log(id, isAsExpected),
    onBody: ({ name }) => console.log(`abrió ${name}`),
  });
  viewer.playScenario('normal');
}
```

`playScenario()` sin id los corre todos. El [componente de React](api.md#react) toma las mismas tres funciones, y [`<oak-diagram>`](api.md#el-elemento-oak-diagram) tiene los eventos `oak-tap`, `oak-scenario` y `oak-body`.

Para quien le pide a su computador menos movimiento, nada se mueve solo. Lo que pide con un toque o un escenario se muestra paso a paso, sin movimiento.

## Qué descarga la página

Dos archivos chicos, y solo cuando un diagrama los necesita: `play.js` para los toques, los escenarios y el deslizador de un [mapa de calor](data.md#un-mapa-de-calor), y `body.js` para los cuerpos. Su tamaño está en [Tamaño y velocidad](limits.md#tamaño-y-velocidad). Con `interactive: false` nunca se cargan.
