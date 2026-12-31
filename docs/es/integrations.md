# Integraciones

[English](../en/integrations.md)

Usa Oak en los programas que ya tienes: tus notas, tu editor de código, tu wiki o tu agente de IA. El mismo texto da el mismo dibujo en todos.

| Dónde | Qué haces ahí | Estado |
|---|---|---|
| [Obsidian](#obsidian) | escribes y ves diagramas en tus notas | Listo |
| [VS Code](#vs-code) | escribes `.oak` y ves el dibujo al lado | Listo |
| [Notion](#notion) | muestras un diagrama del editor en una página | Listo |
| [Confluence, Jira, Slack y Teams](#confluence-jira-slack-y-teams) | pegas un link o una imagen | Listo |
| [GitHub](#github) | muestras el dibujo en un README | Listo |
| [Agentes de IA](#agentes-de-ia) | le pides el diagrama a Claude, Codex u otro | Listo |
| [Tu web o tu código](#tu-web-o-tu-código) | dibujas `.oak` en una página, en React o en Node | Listo |

## Obsidian

El plugin **Oak Diagrams** dibuja los bloques `oak` de tus notas y los archivos `.oak`, en computador y en teléfono.

1. Abre [Oak Diagrams en la tienda de Obsidian](https://community.obsidian.md/plugins/oak-diagrams) e instálalo.
2. Actívalo en los ajustes de Obsidian.
3. Escribe un bloque en una nota:

````markdown
```oak
flow right
pedido "Pedido"
pagado "Pagado"
pedido -> pagado
```
````

Si tu diagrama está en el [editor](https://editor.openarchkit.dev), ábrelo y ve a **Compartir → Conectores → Obsidian**. Se abre una nota nueva con una copia.

Código: [oak-obsidian](https://github.com/CTroncoso11/oak-obsidian).

## VS Code

La extensión **Oak Diagrams** muestra el dibujo al lado del texto mientras escribes. También sugiere palabras, marca los errores, exporta a SVG y PNG, y dibuja los bloques `oak` de tus archivos Markdown.

1. Abre [Oak Diagrams en la tienda de VS Code](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams) e instálala. También la encuentras si buscas «Oak Diagrams» en la vista de extensiones.
2. Abre un archivo `.oak`, o corre **Oak: New Diagram** desde la paleta de comandos.
3. Toca el botón de arriba a la derecha para ver el dibujo al lado.

Sin la tienda, descarga `oak-diagrams.vsix` de la [última versión](https://github.com/CTroncoso11/oak-vscode/releases/latest) y corre `code --install-extension oak-diagrams.vsix`.

Código: [oak-vscode](https://github.com/CTroncoso11/oak-vscode).

## Notion

Muestra en una página un diagrama que tienes en el editor. Se ve con zoom y movimiento, y al recargar la página aparecen tus cambios.

1. Abre tu diagrama en el [editor](https://editor.openarchkit.dev), con tu cuenta de Google.
2. Ve a **Compartir → Conectores → Notion** y copia el link.
3. En tu página de Notion, escribe `/embed` y pega el link.

Cualquiera que tenga el link puede ver el diagrama. Lo puedes revocar cuando quieras.

Notion no dibuja los bloques `oak` por sí solo: el diagrama vive en el editor.

## Confluence, Jira, Slack y Teams

En el editor, ve a **Compartir → Conectores** y elige el sitio.

| Sitio | Qué pegas | Cómo se ve |
|---|---|---|
| Confluence | el link, después de escribir `/iframe` | con zoom y movimiento |
| Jira | el link o la imagen en el ticket | un link, o una imagen quieta |
| Slack | el link o la imagen en un canal | un link, o una imagen quieta |
| Teams | el link o la imagen en un chat | un link, o una imagen quieta |

Tu empresa puede tener bloqueadas las páginas de fuera en Confluence. Si el diagrama no se ve, pega el link en el texto.

## GitHub

GitHub no dibuja los bloques `oak`, pero sí muestra un SVG.

1. En el editor, ve a **Compartir → Conectores → GitHub** y descarga el SVG.
2. Súbelo a tu repositorio.
3. Pega en tu README la línea que te da el editor.

Para que el SVG se haga solo con cada cambio, mira [las recetas](recipes.md).

## Agentes de IA

Este comando conecta tu agente con tus diagramas del editor. Necesitas Node 22 o más nuevo:

```sh
npx -y open-arch-kit@latest connect
```

Encuentra Claude Code, Codex y Cursor en tu computador y los conecta. Otros agentes que usan MCP también sirven. MCP es la forma en que un agente usa programas de fuera.

Código: [open-arch-kit](https://github.com/CTroncoso11/open-arch-kit).

## Tu web o tu código

El paquete `oak-format` lee `.oak` y lo dibuja:

```sh
npm install oak-format
```

- [Primeros pasos](getting-started.md): una página con un solo script, React o Node.
- [Recetas](recipes.md): sitios Markdown, CI y un plugin de un solo archivo.
- [Referencia de la API](api.md): cada función y sus opciones.

Código: [oak-format](https://github.com/CTroncoso11/oak-format).

## Los repositorios

| Repositorio | Qué tiene |
|---|---|
| [open-arch-kit](https://github.com/CTroncoso11/open-arch-kit) | el editor, la línea de comandos y el servidor MCP |
| [oak-format](https://github.com/CTroncoso11/oak-format) | el lenguaje `.oak` y el motor que lo dibuja |
| [oak-obsidian](https://github.com/CTroncoso11/oak-obsidian) | el plugin de Obsidian |
| [oak-vscode](https://github.com/CTroncoso11/oak-vscode) | la extensión de VS Code |

¿Te falta una integración? [Pídela aquí](https://github.com/CTroncoso11/oak-format/issues).
