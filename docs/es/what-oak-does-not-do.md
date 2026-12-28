# Lo que Oak no hace

¿Oak lo puede hacer? Búscalo aquí: cada cosa tiene su respuesta y una forma de llegar al mismo resultado.

«No por sí solo» quiere decir que el [editor de Oak](https://editor.openarchkit.dev) o tu propio programa hace una parte del trabajo.

- [Colores, letras e imágenes](#colores-letras-e-imágenes)
- [Enlaces, toques y código](#enlaces-toques-y-código)
- [Datos, archivos y exportaciones](#datos-archivos-y-exportaciones)
- [Lugares a mano](#lugares-a-mano)

## Colores, letras e imágenes

| ¿Oak puede…? | Respuesta | Qué hacer |
|---|---|---|
| usar un fondo oscuro | Sí | El tema oscuro no va en el texto: lo eliges al dibujar. Mira [Tema y fondo](styles.md#tema-y-fondo). |
| mostrar el logo de una empresa | Sí | Escribe `[icon: "si:github"]`, e `iconColor brand` para verlo con sus colores. Si el logo no está en el [catálogo](icons.md#íconos), trae su `.svg`, como en la fila que sigue. |
| mostrar un ícono mío | Sí | Pon el texto de un archivo `.svg` en una línea `icon caja "…"`, y úsalo con `[icon: own:caja]`. Mira [Tus propios íconos](icons.md#tus-propios-íconos). |
| mostrar una foto, o una imagen de otro sitio | No | Pon la foto en tu página, al lado del diagrama. Un ícono tuyo solo acepta figuras dibujadas. |
| usar la fuente de mi marca | No | Elige una de las [cuatro fuentes](style-fields.md#texto): `sans`, `serif`, `mono` y `hand`. |
| aceptar CSS en el archivo | No | Usa los [campos de estilo](style-fields.md). |
| pintar una zona como yo quiera | No | Elige el [`kind` de la zona](style-fields.md#zonas), que trae sus colores. O ponle `[kind: boundary]` a la zona, y detrás una [forma libre](shapes-and-comments.md#formas-libres) con `fill` y `z: -1`. |

## Enlaces, toques y código

| ¿Oak puede…? | Respuesta | Qué hacer |
|---|---|---|
| abrir otra página del archivo cuando alguien toca una pieza | No por sí solo | Escribe [`on tap`](interaction.md#toca-una-pieza) en el archivo, y llama a `showPage` en tu programa: mira [Pasa de una página a otra](pages.md#pasa-de-una-página-a-otra). |
| poner en una pieza un enlace a un sitio | No por sí solo | Escribe [`on tap`](interaction.md#toca-una-pieza) en el archivo, y abre el sitio desde `onTap` en [tu programa](api.md#mount). |
| mostrar un tooltip cuando el mouse pasa por una pieza | No | Escribe el texto en la pieza, con `stereotype`, `sub` o `lines`. Si es largo, ponle un [`body`](interaction.md#cuerpos-lo-que-lleva-un-mensaje) a una conexión: se abre con un toque. |
| correr JavaScript que esté en el archivo | No | Usa [`on tap`](interaction.md#toca-una-pieza) con acciones, u `onTap` en [tu programa](api.md#mount). |
| dejar que la gente edite el diagrama en mi página | No | El visor solo muestra. La gente puede escribir en el [editor](https://editor.openarchkit.dev), o en un campo de tu página que [dibuja mientras escribe](recipes.md#dibujar-mientras-una-persona-escribe). |

## Datos, archivos y exportaciones

| ¿Oak puede…? | Respuesta | Qué hacer |
|---|---|---|
| mostrar datos en vivo de un servidor | No por sí solo | Tu programa le pregunta al servidor, escribe las filas en el [`dataset`](data.md#una-tabla-de-datos) y llama a [`update`](api.md#mount) con el texto nuevo. |
| hacer un PNG, un PDF, un GIF o un video | No por sí solo | El [editor](https://editor.openarchkit.dev) los exporta. En tu página, [`paint`](api.md#paint) dibuja en un canvas, y el canvas hace un PNG. Lo que Oak hace es un SVG: mira [Guardar un SVG](recipes.md#guardar-un-svg). |
| leer Mermaid | No por sí solo | El [editor](https://editor.openarchkit.dev) lo importa y te da el texto `.oak`. |
| leer PlantUML o draw.io | No | Escribe el diagrama en `.oak`. Si tu programa tiene los datos, haz un objeto y conviértelo en texto con [`stringify`](recipes.md#hacer-un-diagrama-con-tus-propios-datos). |
| leer otro archivo, como una `page` en su propio archivo | No | Escribe la página en el mismo archivo, y comparte el aspecto con un [paquete](packages.md). |

## Lugares a mano

| ¿Oak puede…? | Respuesta | Qué hacer |
|---|---|---|
| poner una caja donde yo quiera | Sí | En flow, architecture y los otros tipos con cajas, escribe [`@ x,y`](layout.md#posiciones-fijas). |
| ubicar cosas a mano en una secuencia, un gantt, un gráfico o un mapa mental | No | Cambia el [orden de las líneas](layout.md#el-orden-de-las-líneas). Una [forma libre](shapes-and-comments.md#formas-libres) va en cualquier parte, en todos los tipos. |

Cuántas piezas, filas o paquetes caben en un diagrama está en los [límites](limits.md#límites-de-oak).
