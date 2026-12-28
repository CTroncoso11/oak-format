# Ramas (gitgraph)

Ramas, commits y uniones. Úsalo para explicar cómo trabaja un equipo con Git, o qué pasó con una versión.

- [Un primer grafo de Git](#un-primer-grafo-de-git)
- [Líneas de un grafo](#líneas-de-un-grafo)
- [Tipos de commit](#tipos-de-commit)
- [De arriba abajo](#de-arriba-abajo)
- [Trampas](#trampas)

## Un primer grafo de Git

```oak
gitgraph format 4
commit Primera versión [tag: v1.0]
branch old
checkout main
branch login
commit Página de acceso
commit Recordarme [highlight]
checkout main
commit Arreglar los precios [id: fix]
merge login [tag: v1.1]
checkout old
cherry-pick fix
commit Deshacer el banner [reverse]
```

![Una rama principal, una rama de acceso que se une y una rama antigua con un cherry-pick](../../images/es/type-gitgraph.svg)

## Líneas de un grafo

| Línea | Qué hace |
|---|---|
| `commit Mensaje` | un commit en la rama actual; el mensaje es opcional |
| `branch nombre` | crea una rama y se mueve a ella |
| `checkout nombre` | se mueve a una rama; `switch` también sirve |
| `merge nombre` | trae una rama a la actual |
| `cherry-pick id` | copia un commit |
| `mainBranch "trunk"` | cambia el nombre de la primera rama, que es `main` |

## Tipos de commit

Cada commit puede tener un `id`, un `tag` y un `kind`.

```oak
gitgraph format 4
mainBranch "trunk"
commit Inicio [id: a1, tag: v1.0]
commit Normal [kind: normal]
commit Destacado [kind: highlight]
commit Revertido [kind: reverse]
branch release
commit Arreglo [id: f1]
checkout trunk
branch feature
commit Página nueva
checkout trunk
merge feature [id: m1, tag: v1.1]
cherry-pick f1 [tag: urgente]
```

![Los tres tipos de commit, una etiqueta, una unión y un cherry-pick en una rama llamada trunk](../../images/es/type-gitgraph-kinds.svg)

| Atributo | Dónde | Qué ves |
|---|---|---|
| `id` | `commit`, `merge` | el id bajo el commit; `cherry-pick` lo usa |
| `tag` | `commit`, `merge`, `cherry-pick` | una etiqueta sobre el commit |
| `kind: normal` | `commit` | un punto redondo (por defecto) |
| `kind: highlight` | `commit` | un cuadrado |
| `kind: reverse` | `commit` | un círculo con una cruz, para un commit que deshace otro |

Una palabra sola también sirve: `commit Deshacer [reverse]`.

## De arriba abajo

`gitgraph down` dibuja la historia de arriba abajo.

```oak
gitgraph down format 4
commit Primero [tag: v1.0]
branch login
commit Página de acceso
commit
checkout main
commit Precios
merge login [tag: v1.1]
```

![Una historia vertical con dos ramas y un commit sin mensaje](../../images/es/type-gitgraph-down.svg)

Un commit sin mensaje muestra un código corto en su lugar.

## Trampas

- `checkout` necesita una rama que existe, y `cherry-pick` un `id` que existe.
- Una rama no se puede unir consigo misma.

```oak invalid
gitgraph format 4
commit Primero
branch login
merge login
```

```text
4:7 gitgraph: no se puede hacer merge de "login" en sí misma.
```
