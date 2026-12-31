# Formato 4

El formato 4 es para diagramas que repiten cosas: valores, plantillas, cadenas, estilos basados en otros, paquetes y movimientos con nombre. Tiene todo lo del formato 2 y del formato 3, y agrega formas de escribir cada cosa una sola vez.

Escribe `format 4` al final de la primera línea, o `[format: 4]` en una línea `pages`. Necesita `oak-format` 0.8.0 o más nuevo; [los otros formatos](README.md#qué-formato-escribo) piden menos.

- [Qué resuelve el formato 4](#qué-resuelve-el-formato-4)
- [Constantes](#constantes)
- [Plantillas](#plantillas)
- [Cadenas](#cadenas)
- [Estilos basados en estilos](#estilos-basados-en-estilos)
- [Paquetes en un archivo](#paquetes-en-un-archivo)
- [Movimientos con nombre](#movimientos-con-nombre)
- [Lleva un archivo al formato 4](#lleva-un-archivo-al-formato-4)

## Qué resuelve el formato 4

| El problema | La respuesta |
|---|---|
| una versión o un nombre está en diez títulos, y siempre se olvida uno | [`value`](#constantes) |
| veinte cajas repiten los mismos cuatro campos | [`template`](#plantillas) |
| un camino de seis cajas ocupa cinco líneas | [cadenas, `a -> b -> c`](#cadenas) |
| cuatro estilos son iguales menos en un color | [`style .b [class: a]`](#estilos-basados-en-estilos) |
| tres archivos deben tener el mismo aspecto | [`package`](#paquetes-en-un-archivo) |
| cada pieza aparece y falla con las mismas seis acciones | [`transition` y `effect`](#movimientos-con-nombre) |
| hay que desenfocar una pieza, o iluminarla | [`blur` y `glow`](style-fields.md#desenfoque-y-brillo) |

Las cuatro secciones que siguen tienen el mismo diagrama dos veces: primero sin lo que agrega el formato 4, y después con eso. Los dos dibujan lo mismo.

## Constantes

**Antes.** Para cambiar la versión, cambias tres títulos:

```oak
architecture right format 4
title "Tienda 2.1"

shop "Tienda 2.1" [tech: react]
api "API 2.1" [tech: nestjs]
db "Base Chile" [tech: postgres]

shop -> api : pedido nuevo
api -> db : pedido nuevo
```

**Después.** Cambias una línea:

```oak
architecture right format 4
title "Tienda {{version}}"

value version "2.1"
value region "Chile"

shop "Tienda {{version}}" [tech: react]
api "API {{version}}" [tech: nestjs]
db "Base {{region}}" [tech: postgres]

shop -> api -> db : pedido nuevo
```

![Una tienda y una API con la versión 2.1 en sus títulos, y la base de datos de Chile](../images/es/format4-values.svg)

`value nombre "texto"` le da un nombre a un texto, y `{{nombre}}` lo pone donde quieras.

- Sirve en títulos, subtítulos, nombres de conexiones, zonas, pasos y mensajes, y en el `title`, el `kicker` y el `lead` del diagrama.
- No sirve en ids, cuerpos, íconos, `tech` ni nombres de estilos.
- Un nombre desconocido queda tal como está escrito, con un aviso. Así, un `{{verzion}}` en el dibujo es una letra por corregir.
- Un valor no puede llevar otro adentro. `value completo "Tienda {{version}}"` es un error.

## Plantillas

**Antes.** Cada servicio dice lo mismo otra vez, y uno puede quedarse atrás cuando cambia el aspecto:

```oak
architecture right format 4

web "Web" [tech: react]
orders "Pedidos" [tech: nestjs, stereotype: "equipo Ventas", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]
prices "Precios" [tech: nestjs, stereotype: "equipo Ventas", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]
mail "Correo" [tech: go, stereotype: "equipo Ventas", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]

web -> orders
web -> prices
orders -> mail
```

**Después.** La plantilla lo dice una vez, y cada caja dice solo lo suyo:

```oak
architecture right format 4

template servicio [tech: nestjs, stereotype: "equipo Ventas", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]

web "Web" [tech: react]
orders "Pedidos" [as: servicio]
prices "Precios" [as: servicio]
mail "Correo" [as: servicio, tech: go]

web -> orders
web -> prices
orders -> mail
```

![Una app web y tres servicios celestes del equipo Ventas; el del correo tiene el logo de Go](../images/es/format4-templates.svg)

`template nombre [campos]` guarda campos de una caja, y `[as: nombre]` los usa.

- Acepta cualquier campo que la caja acepte: `tech`, `icon`, `stereotype`, `class`, `w`, `h`, `fill`, `stroke`, `shadow`… No puede tener un id, un lugar ni `locked`.
- Lo que escribe la caja gana: `mail` es un `servicio` con otra tecnología.
- Una caja tiene una sola plantilla. Una plantilla puede basarse en otra: `template trabajador [as: servicio, icon: queue]`.
- El `class` de la plantilla se junta con el de la caja. Más en [quién gana](packages.md#quién-gana).
- También sirve en los participantes de una secuencia: `participant api "API" [as: servicio]`.

Con `format 6`, una plantilla también puede tener lugares para textos, íconos y puertos dentro de la caja: mira [Elementos](elements.md).

**¿Una plantilla o un estilo?** Un `style` es solo un aspecto, y sirve también para conexiones y formas libres. Un `template` es lo que una caja **es**: su tecnología, su ícono, su tamaño, y también su estilo.

## Cadenas

**Antes.** Cada flecha es una línea, y cada id se escribe dos veces:

```oak
flow right format 4

order "Pedido"
check "Revisar el stock"
pack "Empacar"
send "Enviar"
wait "Pedir al proveedor"

order -> check [weight: 2.6]
check -> pack [weight: 2.6]
pack -> send [weight: 2.6]
check -> wait : sin stock
wait -> pack
```

**Después.** Cada camino es una línea, tal como lo cuentas:

```oak
flow right format 4

order "Pedido"
check "Revisar el stock"
pack "Empacar"
send "Enviar"
wait "Pedir al proveedor"

order -> check -> pack -> send [weight: 2.6]
check -> wait : sin stock
wait -> pack
```

![Un pedido pasa con flechas gruesas por revisar, empacar y enviar, y un camino delgado pasa por el proveedor](../images/es/format4-chains.svg)

`a -> b -> c : texto [campos]` hace una conexión por cada flecha. El texto y los campos van a todas. Cuando una flecha necesita otro texto, escríbela en su propia línea.

- Sirve en architecture, flow, state, class y er, con cualquier flecha del tipo: `a <-> b <-> c`.
- Un círculo como `a -> b -> a` está bien.
- En una secuencia cada mensaje es su propia línea, así que ahí una cadena es un error.
- `stringify` junta flechas vecinas en una cadena cuando tienen la misma flecha, el mismo texto y los mismos campos.

## Estilos basados en estilos

**Antes.** Los tres estilos repiten la forma, y solo cambian los colores:

```oak
architecture right format 4

style .bien [radius: 14, shadow: soft, weight: 2.4, fill: "#e4f3e9", stroke: "#2f7d46"]
style .lento [radius: 14, shadow: soft, weight: 2.4, fill: "#fdf0cf", stroke: "#a87200"]
style .caido [radius: 14, shadow: soft, weight: 2.4, fill: "#fbe0e3", stroke: "#b23a48"]

web "Web" [tech: react, class: bien]
api "Pedidos" [tech: nestjs, class: lento]
bank "Banco" [icon: payment, stereotype: "no responde", class: caido]

web -> api
api -> bank
```

**Después.** La forma está en un solo lugar:

```oak
architecture right format 4

style .estado [radius: 14, shadow: soft, weight: 2.4]
style .bien [class: estado, fill: "#e4f3e9", stroke: "#2f7d46"]
style .lento [class: estado, fill: "#fdf0cf", stroke: "#a87200"]
style .caido [class: estado, fill: "#fbe0e3", stroke: "#b23a48"]

web "Web" [tech: react, class: bien]
api "Pedidos" [tech: nestjs, class: lento]
bank "Banco" [icon: payment, stereotype: "no responde", class: caido]

web -> api -> bank
```

![Tres cajas con la misma forma redonda: una verde, una ámbar y una roja](../images/es/format4-styles.svg)

`style .x [class: y]` toma cada campo de `y` que `.x` no escribe por su cuenta. Puede tener hasta cuatro niveles, y un círculo de estilos es un error. Los detalles están en [Estilos basados en otros](styles.md#varios-estilos-y-estilos-basados-en-otros).

## Paquetes en un archivo

**El problema.** Las tres cosas de arriba escriben algo una vez **en un archivo**. Con tres archivos, vuelves a cambiar tres cosas.

Un paquete las pone en un bloque con un nombre y una versión, y el bloque es el mismo en todos los archivos:

```oak
architecture right format 4

package acme/marca 2 [title: "Acme", author: "Acme", license: "MIT"]
  palette teal "#d7eef2" "#0e3b45"
  color marca "#c33c00"
  style .critico [stroke: marca, weight: 3, radius: 12]
  value empresa "Acme"
  template servicio [tech: nestjs, class: critico]

shop "Tienda {{empresa}}" [tech: react]
api "Pedidos" [as: servicio, fill: teal]
db "Datos" [tech: postgres, class: critico]

shop -> api -> db : guarda
```

![Una tienda, una API con fondo turquesa pálido y borde naranja, y una base de datos con borde naranja](../images/es/format4-packages.svg)

- Debajo de la línea van `palette`, `color`, `style`, `motion`, `packet`, `icon`, `value`, `template`, `transition` y `effect`, escritos como en un archivo.
- Usa los nombres directamente. `marca.critico` es el nombre completo, para cuando dos cosas se llaman igual.
- El archivo tiene una copia entera, así que se dibuja sin red. Hasta cinco paquetes, y 256 KB entre todos.

Cómo hacer uno, compartirlo y cambiar su versión está en [Paquetes](packages.md).

## Movimientos con nombre

**El problema.** En una [escena](scenes.md), diez piezas aparecen con el mismo movimiento, y tres piezas fallan de la misma forma. Sin un nombre, cada paso lo dice todo otra vez.

```oak animated
architecture right format 4

transition caer 700ms
  at 0% [y: -40, blur: 8, opacity: 0]
motion temblor 450ms
  at 25% [x: -7]
  at 50% [x: 7]
  at 75% [x: -5]
effect falla target
  play temblor on target
  set target [stroke: red, fill: "#fdecec", glow: 12]

packet pedido "Pedido" [shape: pill, size: 20]
style node [radius: 12, shadow: soft]

web "Web" [tech: react]
api "Pedidos" [tech: nestjs]
bank "Banco" [icon: payment, stereotype: "afuera"]
web -> api -> bank

animate scene
  step : "Aparecen los tres" hold 2500ms
    show web [with: caer]
      show api [with: caer]
      show web -> api [with: draw]
        show bank [with: caer]
        show api -> bank [with: draw]
  step : "Falla el banco, y después el servicio" hold 3500ms
    send pedido web -> api
      send pedido api -> bank
        run falla on bank
          run falla on api
```

![Una app web, un servicio y un banco caen en su lugar, uno por uno; un pedido viaja al banco, que tiembla y se pone rojo con una luz, y después el servicio hace lo mismo](../images/es/format4-movement.svg)

| Línea | A qué le da un nombre | Más en |
|---|---|---|
| `transition caer 700ms` | cómo aparece una pieza con `show`, y cómo desaparece con `hide` | [Transiciones](transitions.md) |
| `transition pages slide` | cómo aparece la [página](pages.md) que sigue | [Transiciones](transitions.md) |
| `effect falla target` | unas acciones que `run` hace en la pieza que digas | [Efectos](effects.md) |
| `blur`, `glow` | no son líneas sino campos, para `set`, `motion` y `transition` | [Desenfoque y brillo](style-fields.md#desenfoque-y-brillo) |

## Lleva un archivo al formato 4

1. Cambia el número de la primera línea a 4. El dibujo no cambia: todo lo que tenías sigue igual.
2. Junta en una cadena las flechas de cada camino.
3. Busca campos que estén en tres cajas o más, y haz una plantilla.
4. Busca textos y colores que estén en varios lugares, y haz un `value` o un `color`.
5. Si otro archivo necesita lo mismo, pon esas líneas en un paquete.

En un formato menor, estas palabras son un error o dan este aviso:

```text
esto necesita el formato 4: escribe format 4 en la primera línea del .oak ([format: 4] en una línea pages), o "format": 4 en la raíz del JSON
```

Un programa con una versión más antigua de la biblioteca no puede leer un archivo con `format 4`. Los otros límites están en [Límites](limits.md).
