# Disposición

El motor ubica todo. Estas son las formas de ayudarlo, de la menor a la mayor. Empieza sin ninguna y agrega una solo cuando no te guste el resultado.

- [Dirección y proporción](#dirección-y-proporción)
- [El orden de las líneas](#el-orden-de-las-líneas)
- [Posiciones fijas](#posiciones-fijas)
- [La forma de una línea](#la-forma-de-una-línea)
- [Rutas a mano](#rutas-a-mano)
- [Trampas](#trampas)

## Dirección y proporción

`right` o `down` en la primera línea gira todo el dibujo. `aspect` es el ancho dividido por el alto que quieres: corta una fila larga en varias.

```oak
flow right format 4
aspect 1.8
a "Carro"
b "Dirección"
c "Pago"
d "Revisión"
e "Armado"
f "Envío"
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Seis pasos en más de una fila](../images/es/layout-aspect.svg)

`aspect` funciona en flow, state, er y class, y en architecture sin zonas.

## El orden de las líneas

El orden en que escribes las piezas y las conexiones cuenta. Aquí `sí` se escribe primero, por eso va a la izquierda. Lo que escribes primero va a la izquierda o arriba, salvo que eso cruce más líneas. Si dos flechas se cruzan, cambia el orden de las líneas.

```oak
flow down format 4
start order "Pedido"
pay "Cobrar la tarjeta"
decision ok "¿Pagado?"
pack "Armarlo" [icon: container]
sorry "Avisar al cliente" [icon: mail]
end done "Listo"
order -> pay
pay -> ok
ok -> pack : sí
ok -> sorry : no
pack -> done
sorry -> done
```

![Un flujo de arriba abajo con una decisión que se divide en dos caminos y vuelve a unirse](../images/es/layout-order.svg)

## Posiciones fijas

`@ x,y` al final de una línea fija la esquina superior izquierda de una pieza. Una unidad es un píxel al 100 %. Las demás piezas las sigue ubicando el motor.

```oak
architecture right format 4
web "Web" @ 0,0
api "API" @ 280,0 locked
db "Base de datos" @ 280,160
web -> api
api -> db
```

![Tres cajas en los lugares que da el texto](../images/es/layout-positions.svg)

- Funciona en flow, architecture, er, class y state. Los demás tipos ubican todo solos.
- `locked` le dice a un editor que no mueva la pieza. No cambia el dibujo.

También puedes poner todas las posiciones juntas al final:

```oak
architecture right format 4
web "Web"
api "API"
web -> api

positions
  web 0, 0
  api 320, 80
```

![Dos cajas ubicadas por el bloque de posiciones](../images/es/layout-positions-block.svg)

## La forma de una línea

`route` dice cómo va una conexión de un lado al otro.

```oak
architecture right format 4
a "Tienda" [tech: react] @ 0,0
b "ortho" @ 340,70
a -> b : ortho [route: ortho]
c "Tienda" [tech: react] @ 0,190
d "curved" @ 340,260
c -> d : curved [route: curved]
e "Tienda" [tech: react] @ 0,380
f "straight" @ 340,450
e -> f : straight [route: straight]
```

![Tres conexiones: una con esquinas rectas, una curva y una derecha](../images/es/layout-route-kinds.svg)

| `route` | La línea |
|---|---|
| `ortho` | va con esquinas rectas |
| `curved` | es una curva suave |
| `straight` | va directo de un extremo al otro |

## Rutas a mano

`exit` y `enter` eligen los lados. `via` da los puntos por donde pasa la línea.

```oak
architecture right format 4
orders "Pedidos" [tech: nestjs] @ 0,100
pay "Pagos" [tech: nestjs] @ 340,100
orders -> pay : arriba [exit: top, enter: top]
orders -> pay : derecha a izquierda [exit: right, enter: left]
orders -> pay : abajo, cerca del inicio [exit: bottom, enter: bottom, labelAt: 0.25]
```

![Tres conexiones entre dos cajas: una pasa por encima, una cruza derecho y una va por debajo](../images/es/layout-sides.svg)

```oak
architecture right format 4
a "Pedidos" @ 0,0
b "Pagos" @ 320,140
a -> b : por arriba [exit: right, enter: top]
a -> b : por abajo [via: [75 160], exit: bottom, enter: left, labelAt: 0.7]
```

![Dos conexiones entre Pedidos y Pagos: una va por arriba y la otra por abajo](../images/es/layout-routes.svg)

| Campo | Valores |
|---|---|
| `via` | los puntos por donde pasa la línea: `[x y, x y]`, 64 como máximo |
| `exit` | el lado por donde sale: `top`, `right`, `bottom`, `left` |
| `enter` | el lado por donde llega |
| `labelAt` | dónde va la etiqueta en la línea, de `0` (inicio) a `1` (fin) |

Funcionan en flow, architecture, state, er y class.

## Trampas

- Escribe la clave: `exit: right`, no `right` solo.
- Usa `via` junto con posiciones fijas. Si el motor mueve las piezas, los puntos se quedan donde están.
- Un punto lejos de las piezas no queda cortado: el dibujo crece hasta que cabe. Entonces las piezas se ven chicas, así que deja los puntos cerca.
