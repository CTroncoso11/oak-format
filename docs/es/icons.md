# Íconos y tecnologías

Pon en tus diagramas el ícono de una tecnología, una marca, un servicio de nube o tu propio `.svg`.

```oak
architecture right
iconColor brand
app "App móvil" [icon: mobile]
api [tech: nestjs]
cache [tech: redis]
db "Pedidos" [tech: gcp.cloudsql]
repo "Código" [icon: "si:github"]
repo -> api : despliega
app -> api
api -> cache
api -> db
```

![Cinco cajas con íconos: un teléfono, NestJS, Redis, Cloud SQL y GitHub](../images/es/icons.svg)

## Tecnologías

`tech` da un título y un ícono en una palabra, y en architecture también un texto pequeño. Lo que escribes tú gana: `db "Pedidos" [tech: postgres]` conserva el título “Pedidos”.

Funciona en architecture, flow, sequence y mindmap.

| Grupo | Claves |
|---|---|
| Google Cloud | `gcp.cloudrun`, `gcp.functions`, `gcp.gke`, `gcp.compute`, `gcp.cloudsql`, `gcp.alloydb`, `gcp.spanner`, `gcp.bigtable`, `gcp.firestore`, `gcp.memorystore`, `gcp.bigquery`, `gcp.gcs`, `gcp.pubsub`, `gcp.tasks`, `gcp.scheduler`, `gcp.workflows`, `gcp.dataflow`, `gcp.dataproc`, `gcp.composer`, `gcp.looker`, `gcp.vertexai`, `gcp.apigateway`, `gcp.apigee`, `gcp.lb`, `gcp.cdn`, `gcp.armor`, `gcp.dns`, `gcp.vpc`, `gcp.vpn`, `gcp.interconnect`, `gcp.secretmanager`, `gcp.kms`, `gcp.iam`, `gcp.logging`, `gcp.monitoring`, `gcp.artifactregistry`, `gcp.cloudbuild` |
| AWS | `aws.ec2`, `aws.lambda`, `aws.ecs`, `aws.fargate`, `aws.eks`, `aws.rds`, `aws.aurora`, `aws.dynamodb`, `aws.elasticache`, `aws.s3`, `aws.sqs`, `aws.sns`, `aws.eventbridge`, `aws.kinesis`, `aws.msk`, `aws.stepfunctions`, `aws.redshift`, `aws.athena`, `aws.glue`, `aws.opensearch`, `aws.bedrock`, `aws.apigateway`, `aws.alb`, `aws.cloudfront`, `aws.route53`, `aws.waf`, `aws.vpc`, `aws.directconnect`, `aws.cognito`, `aws.iam`, `aws.secretsmanager`, `aws.kms`, `aws.cloudwatch`, `aws.ecr` |
| Azure | `azure.appservice`, `azure.functions`, `azure.aks`, `azure.vm`, `azure.sql`, `azure.cosmosdb`, `azure.redis`, `azure.blob`, `azure.servicebus`, `azure.eventhubs`, `azure.apim`, `azure.frontdoor`, `azure.keyvault`, `azure.entra`, `azure.monitor` |
| Bases de datos | `postgres`, `mysql`, `mariadb`, `sqlserver`, `oracle`, `sqlite`, `mongodb`, `redis`, `memcached`, `cassandra`, `elasticsearch`, `clickhouse`, `neo4j`, `influxdb`, `timescale`, `cockroachdb`, `snowflake`, `databricks`, `supabase`, `minio` |
| Mensajes y datos | `kafka`, `rabbitmq`, `pulsar`, `nats`, `mqtt`, `spark`, `flink`, `airflow` |
| Aplicaciones | `nestjs`, `nodejs`, `fastify`, `typescript`, `react`, `nextjs`, `vue`, `angular`, `spring`, `java`, `dotnet`, `python`, `fastapi`, `django`, `go`, `php`, `graphql` |
| Infraestructura | `docker`, `kubernetes`, `helm`, `openshift`, `nginx`, `apache`, `tomcat`, `traefik`, `envoy`, `istio`, `kong`, `cloudflare`, `terraform`, `vault`, `keycloak`, `auth0`, `linux`, `ubuntu`, `redhat`, `windows`, `vmware`, `vpn`, `firewall`, `lb` |
| Monitoreo y entrega | `grafana`, `prometheus`, `datadog`, `newrelic`, `sentry`, `opentelemetry`, `jaeger`, `github`, `githubactions`, `gitlab`, `jenkins`, `argocd` |
| Generales | `user`, `browser`, `mobile`, `api`, `service`, `server`, `vm`, `db`, `cache`, `queue`, `topic`, `storage`, `file`, `sftp`, `mail`, `cron`, `erp`, `pos`, `scale`, `device`, `store`, `datacenter`, `dashboard`, `ai` |

Para cambiar el texto pequeño, escribe `stereotype` en una caja de architecture.

En un dibujo en inglés, los títulos de las tecnologías generales dependen del tipo:

- En architecture salen en inglés. Ahí también cambia un título tuyo que sea el nombre en español de una de ellas: `Tienda` se ve `Store`. Uno más largo, como `Tienda central`, queda igual. Pasa lo mismo con `stereotype`: `servicio` se ve `service`. Para dejarlos en español, escribe [`lang es`](language.md#líneas-sobre-todo-el-diagrama) en el diagrama.
- En flow, sequence y mindmap están solo en español: `[tech: db]` escribe “Base de datos”. Ahí escribe tu propio título.

## Íconos

`icon` acepta uno de estos nombres:

| Familia | Cómo se escribe | Ejemplo |
|---|---|---|
| Incluidos | el nombre solo | `[icon: db]` |
| Marcas, de [Simple Icons](https://simpleicons.org) | `si:` y el nombre de la marca | `[icon: "si:github"]` |
| Servicios de una nube, con su ícono oficial | `cloud:`, la nube y el servicio | `[icon: "cloud:gcp-cloudrun"]` |
| Bibliotecas de productos, de los archivos de sus dueños | la biblioteca, `:` y el nombre de la pieza | `[icon: "aws4:lambda"]` |
| Redes y oficina, dibujados para Oak | `network:` y el nombre de la pieza | `[icon: "network:router"]` |
| [Los tuyos](#tus-propios-íconos) | `own:` y el nombre que le diste | `[icon: own:caja]` |

Nombres incluidos: `db`, `server`, `cloud`, `pubsub`, `run`, `cache`, `scale`, `store`, `shield`, `lock`, `key`, `user`, `file`, `clock`, `alert`, `check`, `monitor`, `network`, `sync`, `api`, `history`, `analytics`, `layers`, `filter`, `trash`, `gear`, `queue`, `function`, `bucket`, `container`, `lb`, `cdn`, `gateway`, `firewall`, `browser`, `mobile`, `mail`, `search`, `ai`, `stream`, `registry`, `warehouse`, `vm`, `erp`, `chip`, `bell`, `dashboard`, `scheduler`, `cert`, `cluster`, `payment`, `git`.

Las bibliotecas son `aws4`, `azure`, `gcp`, `ibm`, `salesforce`, `android` y `network`. Los nombres de las bibliotecas `cisco19`, `cisco-safe`, `active-directory` e `ios` de antes siguen sirviendo: Oak dibuja en su lugar un ícono de `network` o de `android`. Para las piezas comunes de una nube, [`tech`](#tecnologías) es más corto: también escribe el título y el texto pequeño.

Un nombre que no existe es un error, con su línea. El mensaje muestra cómo se escribe cada familia.

Los íconos de marcas y productos son de sus dueños, que tienen sus propias condiciones. `dist/THIRD_PARTY.md`, en el paquete, dice dónde leerlas. Algunos logos tienen una licencia que no permite todos los usos, o que choca con la de Oak, así que oak-format no los trae. En su lugar dibuja un ícono de Oak: `[tech: vue]` es uno de esos.

## Tus propios íconos

Escribe [`format 2`](language.md#format-2) en la primera línea, da un nombre al texto de un archivo `.svg` y úsalo con `own:`.

```oak
architecture right format 2

icon caja "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"
icon bandera "<svg viewBox='0 0 24 24'><path d='M5 3v18' fill='none' stroke='currentColor' stroke-width='2'/><path d='M6 4h13l-4 4 4 4H6z' fill='#c33c00'/></svg>"

store "Bodega" [icon: own:caja]
home "Tu casa" [icon: own:bandera]
store -> home
```

![Dos cajas: una bodega con el dibujo de un paquete, y una casa con una bandera naranja](../images/es/icons-own.svg)

- Escribe el ícono completo en **una sola línea**. Adentro usa comillas simples, `'`. Si tiene comillas dobles, escribe cada una como `\"`.
- `currentColor` es el color de los demás íconos de la pieza. Úsalo, y el ícono también se ve en una página oscura. Un color del ícono, como `#c33c00`, queda igual.
- Funciona donde funciona `icon`: una caja de architecture, una pieza de flow, un participante de sequence, una rama de un mapa mental, un control de un wireframe, una [forma libre](shapes-and-comments.md#formas-libres) `icon` y un [paquete](scenes.md#paquetes).

Oak no copia el archivo. Lo lee y dibuja el ícono de nuevo, solo con lo que conoce. Así un ícono no puede ejecutar código ni cargar nada de otro sitio:

| Parte del archivo | Qué pasa |
|---|---|
| `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `g` | queda, con sus colores, sus líneas, su `opacity` y su `transform` |
| `linearGradient`, `radialGradient` | queda |
| `text`, `image`, `use`, un enlace `a` con todo lo que tiene adentro, las máscaras y los filtros | se quita |
| `<script>`, `<style>`, y atributos como `class` y `onload` | se quita |

Si el ícono pierde sus colores, estaban en un `<style>` del archivo. Expórtalo con los colores en cada figura. Los colores de un atributo `style='…'` quedan.

Oak no acepta un ícono que:

- no dice su tamaño: necesita `viewBox`, o `width` y `height`;
- está mal escrito, o tiene un `DOCTYPE` o un bloque `CDATA`;
- no tiene ninguna figura que Oak pueda dibujar;
- es demasiado grande: mira los [límites](limits.md#lo-que-tú-defines).

Entonces el dibujo sigue sin ese ícono, `render` te avisa en [`warnings`](api.md#render) y `validate` da la línea. Un texto de más de 32 KB, o uno que no es un `.svg`, es un error y detiene el dibujo.

## Color de los íconos

`iconColor theme` (por defecto) dibuja todos en el color del diagrama. `iconColor brand` usa los colores de cada marca. Tus propios íconos no cambian.
