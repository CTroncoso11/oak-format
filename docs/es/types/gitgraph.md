# Grafo de Git (gitgraph)

Ramas, commits y uniones.

```oak
gitgraph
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

| Línea | Qué hace |
|---|---|
| `commit Mensaje` | un commit en la rama actual |
| `branch nombre` | crea una rama y se mueve a ella |
| `checkout nombre` | se mueve a una rama; `switch` también sirve |
| `merge nombre` | trae una rama a la actual |
| `cherry-pick id` | copia un commit |

- Atributos de un commit: `id`, `tag` y `kind` (`normal`, `highlight`, `reverse`).
- `merge` acepta `id` y `tag`. `cherry-pick` acepta `tag`.
- La primera rama es `main`. Para cambiarla, escribe `mainBranch "trunk"`.
- `gitgraph down` lo dibuja de arriba abajo.
