# Paquetes, `.oakpack` y quién gana

Un paquete es un grupo de colores, estilos, valores, plantillas, efectos o iconos con un nombre y una versión. Un archivo que lo usa lleva una copia, así que no necesita la red para dibujarse.

- [El archivo `.oakpack`](#el-archivo-oakpack)
- [Quién gana](#quién-gana)

## El archivo `.oakpack`

Un `.oakpack` es el texto de un solo paquete y nada más. Tiene un bloque `package`, con las mismas líneas que un archivo:

```text
package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT", hash: "…"]
  palette teal "#d7eef2" "#0e3b45"
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3]
  value version "2.1"
  template service [tech: nestjs, class: critical]
```

Un `.oakpack` lleva un solo paquete, de hasta 256 KB. Su nombre es `dueño/nombre`, con minúsculas, números y `-`. Su licencia es una de la lista corta: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0` o `all-rights-reserved`. Los iconos pasan por el mismo limpiador que un icono de un archivo. Un nombre malo, una licencia mala, un segundo paquete o cualquier otra línea se rechaza al leerlo.

El `hash` es la huella del contenido. Si una copia en un archivo no coincide con él, el editor dice que alguien cambió la copia a mano y ofrece el original. Un paquete sin líneas, o uno con poco contraste en su paleta, da un aviso y el dibujo sigue.

Para usar un paquete en un archivo, pega su bloque o importa el `.oakpack` en el editor. En el archivo escribe `format 4`:

```oak
architecture right format 4

package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT"]
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3]
  value version "2.1"
  template service [tech: nestjs, class: critical]

web "Web" [tech: react]
api "API {{version}}" [as: service]
web -> api : llama
```

![Una web y una API unidas por una flecha; la API usa la plantilla y el valor del paquete](../images/es/packages-file.svg)

## Quién gana

Cuando dos cosas dan el mismo campo de la misma pieza, se ve la más fuerte. De la más débil a la más fuerte:

1. El tema.
2. Los paquetes, en el orden del archivo: un paquete posterior gana al anterior.
3. Los estilos del archivo.
4. La plantilla de la caja.
5. Lo que escribe la caja misma.

Con el mismo nombre, el archivo gana al paquete. Dos paquetes con el mismo nombre usan el último del archivo, salvo que escribas `brand.critical`: la última parte del nombre del paquete, un punto y el nombre. Funciona para `class`, `as`, `with`, `run`, `play`, colores, los paquetes que viajan (`packet`) e iconos.

Una plantilla da campos como si la caja los hubiera escrito, pero más débil que la caja; su `class` se une con la clase de la caja. Un estilo basado en otro toma lo que no escribe, y la caja sigue ganando a los dos.

```oak
architecture right format 4

value version "2.0"
style .critical [stroke: teal, opacity: 0.5]
template service [fill: "#e0f2fe"]

package acme/brand 1
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3, opacity: 0.8]
  value version "1.0"
  template service [tech: nestjs, class: critical, fill: "#fff1e8"]

api "API {{version}}" [as: service, stroke: "#b23a48"]
db "Base" [tech: postgres, class: critical]
api -> db
```

![Una API con la plantilla del archivo, su propio borde y el valor 2.0, y una base con el estilo del archivo](../images/es/packages-who-wins.svg)

Aquí el archivo gana al paquete en el valor `version`, el estilo `.critical` y la plantilla `service`. La API conserva su propio `stroke`, mientras el relleno viene de la plantilla del archivo. La base usa el estilo del archivo, no el del paquete.
