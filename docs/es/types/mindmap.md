# Ideas (mindmap)

Una idea y sus ramas. Úsalo para ordenar ideas, como las partes de un producto, las opciones de una decisión o los temas de una reunión.

- [Un primer mapa mental](#un-primer-mapa-mental)
- [Líneas y ramas](#líneas-y-ramas)
- [Qué puede tener una rama](#qué-puede-tener-una-rama)
- [Todas las ramas a un lado](#todas-las-ramas-a-un-lado)
- [Trampas](#trampas)

## Un primer mapa mental

```oak
mindmap format 4
root Tienda en línea [icon: store]
  Vender
    Catálogo
    Ofertas [status: prop]
  Entregar [icon: container]
    Camiones propios
    Socios [note: "2 días o menos"]
  Crecer
    SEO
    Amigos
```

![Un mapa mental de una tienda en línea con tres ramas](../../images/es/type-mindmap.svg)

## Líneas y ramas

- `root Texto` es el centro. Hay solo uno.
- Cada línea debajo es una rama. Más indentación es una rama más profunda.
- Los textos no necesitan comillas. También puedes empezar una rama con `- ` o `* `.
- Cada rama principal recibe su propio color.
- `layout both` (por defecto) pone ramas a los dos lados. `layout right` las pone todas a la derecha.

## Qué puede tener una rama

| Atributo | Qué hace |
|---|---|
| `icon` | un [ícono](../icons.md#íconos) antes del texto |
| `tech` | el título y el ícono de una [tecnología](../icons.md#tecnologías); entonces el texto se puede omitir: `[tech: redis]` |
| `note` | un texto pequeño dentro de la caja |
| `status` | `exist`, `prop`, `risk` u `open` |
| `w`, `h` | un ancho y un alto fijos de la caja |

## Todas las ramas a un lado

```oak
mindmap format 4
layout right
root Tienda en línea [icon: store]
  Estado [icon: check]
    Ya existe [status: exist]
    Una propuesta [status: prop]
    Un riesgo [status: risk]
    Una duda abierta [status: open]
  Tecnologías
    [tech: postgres]
    [tech: redis]
    Tarjetas [icon: payment]
  Tamaño y notas
    Devoluciones [note: "30 días, gratis en la tienda"]
    Una caja ancha [w: 260, h: 60]
```

![Un mapa mental con todas sus ramas a la derecha: los cuatro estados, dos tecnologías, una nota y una caja ancha](../../images/es/type-mindmap-right.svg)

## Trampas

- Una segunda línea sin indentación es una segunda raíz, y eso es un error.

```oak invalid
mindmap format 4
root Tienda
Entregar
```

```text
3:1 Solo hay una raíz: indenta esta línea bajo «root» para que sea una rama.
```
