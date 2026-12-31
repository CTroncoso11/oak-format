# La revisión visual

Oak mira un dibujo terminado y dice lo que una persona vería mal: un texto encima de otro, una flecha que atraviesa una caja, letras que nadie puede leer. Usa reglas fijas y medidas, sin IA: el mismo archivo da siempre la misma respuesta.

- [Lo que Oak hace solo](#lo-que-oak-hace-solo)
- [Pide la revisión](#pide-la-revisión)
- [Qué mira](#qué-mira)
- [Qué tan estricta es](#qué-tan-estricta-es)
- [Arréglalo](#arréglalo)
- [Lo que no hace](#lo-que-no-hace)

## Lo que Oak hace solo

En flow, architecture, state, er y class, cada flecha sin un lugar propio se mira antes de mostrar el dibujo. Si choca con una caja, un texto u otra flecha, recibe otro camino, otro lugar en su caja u otro lugar para su texto. Un cambio se queda solo cuando deja menos cosas mal.

- Lo que pones a mano (`via`, `exit`, `enter`, `labelAt`, posiciones) nunca se mueve. La revisión te avisa cuando causa un problema.
- Cuando no hay espacio libre, el dibujo se queda con lo menos malo, y la revisión te dice dónde.

## Pide la revisión

```js
import { lint } from 'oak-format/engine/visual-lint/lint.js';

const report = await lint(text, { profile: 'standard', themes: ['light', 'dark'] });
if (!report.ok) for (const { severity, message, source } of report.findings) console.log(severity, source?.line, message);
```

| Campo del informe | Qué dice |
|---|---|
| `status` | `pass`; `fail`, cuando algo lo detiene; `incomplete`, cuando algo no se midió |
| `score` | de 0 a 100, para comparar dos versiones del mismo diagrama. `null` cuando algo no se midió |
| `findings` | lo que está mal: `rule`, `severity`, `message`, `subject` (las piezas), `source` (la línea), `evidence` (el lugar en el dibujo) |
| `pending` | lo que no se midió, y por qué |

Desde una terminal, `oak lint` de [open-arch-kit](https://openarchkit.dev) hace lo mismo.

## Qué mira

| Familia | Reglas |
|---|---|
| Piezas | una encima de otra, fuera de su zona, muy cerca del borde del dibujo |
| Flechas | a través de una caja, cruzadas, una sobre otra, con vueltas de más, a lo largo del borde de una zona, dos en el mismo punto |
| Textos | encima de algo, lejos de su flecha, muy pequeños, cortados, fuera de su caja |
| Colores | contraste de letras y líneas, en el tema claro y en el oscuro |
| Composición | piezas casi alineadas, espacios desiguales, muy lleno, muy vacío. Es un consejo: nunca detiene un dibujo |
| Movimiento | paquetes que se tapan o chocan, textos que se van muy pronto, destellos |

## Qué tan estricta es

| `profile` | Úsalo para | Qué detiene el dibujo |
|---|---|---|
| `draft` | un boceto | solo un dibujo roto |
| `standard` | todos los días; es el que viene puesto | lo que es `critical` |
| `presentation` | una pantalla grande | `critical` y `high`, con letras más grandes |
| `strict` | un equipo que lo quiere todo | `critical` y `high` |

`rules` elige algunas reglas por su id. `exceptions` acepta un problema con una razón y, si quieres, un último día (`until`).

## Arréglalo

```js
import { applyPatch, fixDiagram } from 'oak-format/engine/visual-lint/fixes.js';

const { patch, changed, left } = await fixDiagram(text, { preserveManualRoutes: true });
const better = patch ? applyPatch(text, patch) : text;
```

- `fixDiagram` solo propone: prueba cada cambio en una copia, la dibuja y la mira otra vez. Nunca acepta un cambio que trae un problema serio nuevo.
- Cambia solo las líneas de las piezas con fallos. Tus comentarios y el resto del texto se quedan.
- Una flecha puesta a mano cambia solo con `preserveManualRoutes: false`. Sin eso, `left` dice `manual`.
- Si una persona espera, `limitMs` dice cuánto puede durar la búsqueda: se detiene con el mejor arreglo que encontró, y `left` dice `time` en lo que no alcanzó a ver. Sin él, la búsqueda termina sola y el mismo texto da siempre el mismo arreglo.
- `first` recibe el informe que dio `lint` del mismo texto con las mismas opciones, para que `fixDiagram` no lo haga otra vez.
- `applyPatch` lanza `StalePatchError` cuando el texto cambió después de la propuesta.

## Lo que no hace

- No sabe si el diagrama es verdad, solo si se puede leer.
- El ancho de las letras es una estimación fuera de un navegador. Lo que depende de eso dice `estimated` en `evidence.confidence`.
- No ve dentro de una imagen ni de un icono.
