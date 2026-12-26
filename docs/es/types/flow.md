# Flujo (flow)

Pasos, decisiones y quién los hace.

```oak
flow right
aspect 2.2

lane shop "Tienda"
  start
  order "Tomar el pedido" [sub: "web o teléfono"]
  stock? "¿Hay stock?"
  end cancelled
lane store "Bodega"
  pack "Embalar" [icon: container]
  ship "Enviar" [status: prop]
  end sent

start -> order
order -> stock
stock -> pack : sí
stock -> cancelled : no
pack -> ship
ship -> sent
```

![Un flujo de pedido con dos carriles: la tienda y la bodega](../../images/es/type-flow.svg)

## Piezas

| Línea | Qué es |
|---|---|
| `id "Texto"` | una acción |
| `id? "Texto"` | una decisión; el id no lleva el `?` |
| `start`, `end` | el primer punto y el último; puedes agregar un id: `end sent` |
| `decision id "Texto"` | una decisión |
| `fork id` | una barra que separa o une el camino |
| `note id "Texto"` | una nota |
| `lane id "Título"` | un carril; sus piezas van indentadas debajo |

Un carril no puede tener otro carril dentro. Las piezas fuera de los carriles van en una franja sin título.

La etiqueta de una conexión que sale de una decisión se dibuja como condición: `sí` se ve `[sí]`.

Hay más tipos para diagramas de flujo clásicos, flujo de datos y BPMN: `document`, `database`, `data`, `delay`, `predefined`, `bpmn-task`, `bpmn-gateway`, `bpmn-event` y más. Funcionan igual:

```oak
flow right
data input "Archivo de pedidos"
predefined clean "Limpiar las filas"
database store "Pedidos"
document report "Informe diario"
input -> clean
clean -> store
store -> report
```

![Una forma de datos, un proceso predefinido, una base de datos y un documento](../../images/es/type-flow-kinds.svg)

Si escribes un tipo que no existe, el error lista los válidos: `x "Texto" [kind: …]`.

## Atributos de una pieza

`sub` (línea pequeña), `tech`, `icon`, `status`, y los campos de [estilo](../styles.md).

## Atributos de una conexión

`kind`, `route`, `line`, `weight`, `color`, `motion`, `speed`: mira [Estilos](../styles.md#conexiones). `via`, `exit`, `enter`, `labelAt`: mira [Disposición](../layout.md#rutas-a-mano).
