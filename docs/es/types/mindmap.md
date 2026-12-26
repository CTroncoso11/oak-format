# Mapa mental (mindmap)

Una idea y sus ramas.

```oak
mindmap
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

- `root Texto` es el centro. Hay solo uno.
- Cada línea debajo es una rama. Más indentación es una rama más profunda.
- Los textos no necesitan comillas. También puedes empezar una rama con `- ` o `* `.
- Atributos: `icon`, `tech`, `note`, `status`.
- `layout right` pone todas las ramas a la derecha. Por defecto es `both`.
