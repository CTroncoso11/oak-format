# Icons and technologies

Put the icon of a technology, a brand, a cloud service or your own `.svg` in your diagrams.

- [Icons in a diagram](#icons-in-a-diagram)
- [Technologies](#technologies)
- [Icons](#icons)
- [The built-in icons](#the-built-in-icons)
- [Find an icon name](#find-an-icon-name)
- [Your own icons](#your-own-icons)
- [Colour of the icons](#colour-of-the-icons)

## Icons in a diagram

`tech` names a technology. `icon` names a picture.

```oak
architecture right format 4
iconColor brand
app "Mobile app" [icon: mobile]
api [tech: nestjs]
cache [tech: redis]
db "Orders" [tech: gcp.cloudsql]
repo "Code" [icon: "si:github"]
repo -> api : deploys
app -> api
api -> cache
api -> db
```

![Five boxes with icons: a phone, NestJS, Redis, Cloud SQL and GitHub](../images/en/icons.svg)

## Technologies

`tech` gives a title and an icon in one word, and in architecture a small text too. What you write yourself wins: `db "Orders" [tech: postgres]` keeps the title “Orders”.

It works in architecture, flow, sequence and mind map.

| Group | Keys |
|---|---|
| Google Cloud | `gcp`, `gcp.cloudrun`, `gcp.functions`, `gcp.gke`, `gcp.compute`, `gcp.appengine`, `gcp.cloudsql`, `gcp.alloydb`, `gcp.spanner`, `gcp.bigtable`, `gcp.firestore`, `gcp.memorystore`, `gcp.bigquery`, `gcp.gcs`, `gcp.pubsub`, `gcp.tasks`, `gcp.scheduler`, `gcp.workflows`, `gcp.dataflow`, `gcp.dataproc`, `gcp.composer`, `gcp.looker`, `gcp.vertexai`, `gcp.apigateway`, `gcp.apigee`, `gcp.lb`, `gcp.cdn`, `gcp.armor`, `gcp.dns`, `gcp.vpc`, `gcp.vpn`, `gcp.interconnect`, `gcp.secretmanager`, `gcp.kms`, `gcp.iam`, `gcp.logging`, `gcp.monitoring`, `gcp.artifactregistry`, `gcp.cloudbuild` |
| AWS | `aws.ec2`, `aws.lambda`, `aws.ecs`, `aws.fargate`, `aws.eks`, `aws.rds`, `aws.aurora`, `aws.dynamodb`, `aws.elasticache`, `aws.s3`, `aws.sqs`, `aws.sns`, `aws.eventbridge`, `aws.kinesis`, `aws.msk`, `aws.stepfunctions`, `aws.redshift`, `aws.athena`, `aws.glue`, `aws.opensearch`, `aws.bedrock`, `aws.apigateway`, `aws.alb`, `aws.cloudfront`, `aws.route53`, `aws.waf`, `aws.vpc`, `aws.directconnect`, `aws.cognito`, `aws.iam`, `aws.secretsmanager`, `aws.kms`, `aws.cloudwatch`, `aws.ecr` |
| Azure | `azure.appservice`, `azure.functions`, `azure.aks`, `azure.vm`, `azure.sql`, `azure.cosmosdb`, `azure.redis`, `azure.blob`, `azure.servicebus`, `azure.eventhubs`, `azure.apim`, `azure.frontdoor`, `azure.keyvault`, `azure.entra`, `azure.monitor` |
| Databases | `postgres`, `mysql`, `mariadb`, `sqlserver`, `oracle`, `sqlite`, `mongodb`, `redis`, `memcached`, `cassandra`, `elasticsearch`, `clickhouse`, `neo4j`, `influxdb`, `timescale`, `cockroachdb`, `snowflake`, `databricks`, `supabase`, `minio` |
| Messages and data | `kafka`, `rabbitmq`, `pulsar`, `nats`, `mqtt`, `spark`, `flink`, `airflow` |
| Applications | `nestjs`, `nodejs`, `fastify`, `typescript`, `react`, `nextjs`, `vue`, `angular`, `spring`, `java`, `dotnet`, `python`, `fastapi`, `django`, `go`, `php`, `graphql` |
| Infrastructure | `docker`, `kubernetes`, `helm`, `openshift`, `nginx`, `apache`, `tomcat`, `traefik`, `envoy`, `istio`, `kong`, `cloudflare`, `terraform`, `vault`, `keycloak`, `auth0`, `linux`, `ubuntu`, `redhat`, `windows`, `vmware`, `vpn`, `firewall`, `lb` |
| Watching and delivery | `grafana`, `prometheus`, `datadog`, `newrelic`, `sentry`, `opentelemetry`, `jaeger`, `github`, `githubactions`, `gitlab`, `jenkins`, `argocd` |
| General | `user`, `browser`, `mobile`, `api`, `service`, `server`, `vm`, `db`, `cache`, `queue`, `topic`, `storage`, `file`, `sftp`, `mail`, `cron`, `erp`, `pos`, `scale`, `device`, `store`, `datacenter`, `dashboard`, `ai` |

To change the small text, write `stereotype` in an architecture box.

In a drawing in English, the titles of the general technologies depend on the type:

- In architecture they are in English. There, a title of yours that is the Spanish name of one of them changes too: `Tienda` becomes `Store`. A longer one, like `Tienda central`, stays. The same happens with `stereotype`: `servicio` becomes `service`. To keep them in Spanish, write [`lang es`](language.md#lines-about-the-whole-diagram) in the diagram.
- In flow, sequence and mind map they are only in Spanish: `[tech: db]` writes “Base de datos”. Write your own title there.

## Icons

`icon` takes one of these names:

| Family | How to write it | Example |
|---|---|---|
| Built in | the name alone | `[icon: db]` |
| Brands, from [Simple Icons](https://simpleicons.org) | `si:` and the name of the brand | `[icon: "si:github"]` |
| Cloud services, with their official icon | `cloud:`, the cloud and the service | `[icon: "cloud:gcp-cloudrun"]` |
| Libraries of products, from the files of their owners | the library, `:` and the name of the icon | `[icon: "aws4:lambda"]` |
| Network and office, drawn for Oak | `network:` and the name of the icon | `[icon: "network:router"]` |
| [Your own](#your-own-icons) | `own:` and the name that you gave it | `[icon: own:box]` |

Built-in names: `db`, `server`, `cloud`, `pubsub`, `run`, `cache`, `scale`, `store`, `shield`, `lock`, `key`, `user`, `file`, `clock`, `alert`, `check`, `monitor`, `network`, `sync`, `api`, `history`, `analytics`, `layers`, `filter`, `trash`, `gear`, `queue`, `function`, `bucket`, `container`, `lb`, `cdn`, `gateway`, `firewall`, `browser`, `mobile`, `mail`, `search`, `ai`, `stream`, `registry`, `warehouse`, `vm`, `erp`, `chip`, `bell`, `dashboard`, `scheduler`, `cert`, `cluster`, `payment`, `git`.

The libraries are `aws4`, `azure`, `gcp`, `ibm`, `salesforce`, `cisco19`, `android` and `network`. The names of the libraries `cisco-safe`, `active-directory` and `ios` from before are still good: Oak draws an icon of `network` or `android` in their place. For the common services of a cloud, [`tech`](#technologies) is shorter: it also writes the title and the small text.

A name that does not exist is an error, with its line. The message shows how to write each family.

One box of several families:

```oak
architecture right format 4
iconColor brand
app "App" [icon: mobile]
router "Router" [icon: "network:router"]
fn "Function" [icon: "aws4:lambda"]
run "Cloud Run" [icon: "cloud:gcp-cloudrun"]
repo "Code" [icon: "si:github"]
app -> router
router -> fn
router -> run
repo -> run : deploys
```

![Five boxes with a built-in phone, a router, AWS Lambda, Cloud Run and the GitHub mark](../images/en/icons-families.svg)

The icons of brands and products belong to their owners, who have their own terms. `dist/THIRD_PARTY.md` in the package says where to read them. Some logos have a licence that does not allow every use, or that does not fit with the one of Oak, so oak-format does not have them. It draws an icon of Oak in its place: `[tech: vue]` is one of these.

## The built-in icons

All of them, to choose by eye. The name under each one is what you write after `icon:`.

```oak
mindmap format 4
root Built-in icons
  Computing
    server [icon: server]
    vm [icon: vm]
    run [icon: run]
    function [icon: function]
    container [icon: container]
    cluster [icon: cluster]
    chip [icon: chip]
    cloud [icon: cloud]
  Data
    db [icon: db]
    cache [icon: cache]
    queue [icon: queue]
    pubsub [icon: pubsub]
    stream [icon: stream]
    bucket [icon: bucket]
    warehouse [icon: warehouse]
    registry [icon: registry]
    layers [icon: layers]
    file [icon: file]
    history [icon: history]
  Network
    network [icon: network]
    lb [icon: lb]
    cdn [icon: cdn]
    gateway [icon: gateway]
    firewall [icon: firewall]
    api [icon: api]
    sync [icon: sync]
  Safety
    shield [icon: shield]
    lock [icon: lock]
    key [icon: key]
    cert [icon: cert]
    alert [icon: alert]
    check [icon: check]
    bell [icon: bell]
  People and screens
    user [icon: user]
    browser [icon: browser]
    mobile [icon: mobile]
    monitor [icon: monitor]
    dashboard [icon: dashboard]
    mail [icon: mail]
    store [icon: store]
    payment [icon: payment]
    erp [icon: erp]
    scale [icon: scale]
  Tools
    search [icon: search]
    filter [icon: filter]
    trash [icon: trash]
    gear [icon: gear]
    clock [icon: clock]
    scheduler [icon: scheduler]
    analytics [icon: analytics]
    ai [icon: ai]
    git [icon: git]
```

![A mind map with the 52 built-in icons, in groups, each one with its name](../images/en/icons-built-in.svg)

## Find an icon name

| Family | Where the names are |
|---|---|
| Built in | the [picture above](#the-built-in-icons) |
| `si:` | [simpleicons.org](https://simpleicons.org): the name of the brand in small letters, without spaces |
| `cloud:` | the keys of the file `lib/assets/vendor-icons.json` of the package. They are the [`tech`](#technologies) keys of Google Cloud, AWS and Azure with `-` in the place of the dot |
| A library | the file `lib/assets/icons/`, the library, `/index.json` of the package. Each row starts with the name of an icon and its title |

This script prints the icons of a library that have a word in their name:

```js
import { readFileSync } from 'node:fs';

const [library, word] = ['aws4', 'lambda'];
const file = `node_modules/oak-format/lib/assets/icons/${library}/index.json`;
for (const [name, title] of JSON.parse(readFileSync(file, 'utf8')).rows) {
  if (name.includes(word)) console.log(`${library}:${name}`, title);
}
```

## Your own icons

Give a name to the text of an `.svg` file, and use it with `own:`. It needs [`format 2`](language.md#format-2) or higher.

```oak
architecture right format 4

icon box "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"
icon flag "<svg viewBox='0 0 24 24'><path d='M5 3v18' fill='none' stroke='currentColor' stroke-width='2'/><path d='M6 4h13l-4 4 4 4H6z' fill='#c33c00'/></svg>"

store "Warehouse" [icon: own:box]
home "Your home" [icon: own:flag]
store -> home
```

![Two boxes: a warehouse with a drawing of a parcel, and a home with an orange flag](../images/en/icons-own.svg)

- Write the whole icon on **one line**. Inside it use single quotes, `'`. If it has double quotes, write each one as `\"`.
- `currentColor` is the colour of the other icons of the piece. Use it, and the icon is also seen on a dark page. A colour of the icon, like `#c33c00`, stays as it is.
- It works where `icon` works: a box of architecture, a piece of flow, a participant of sequence, a branch of a mind map, a control of a wireframe, a [free shape](shapes-and-comments.md#free-shapes) `icon` and a [packet](scenes.md#packets).

Oak does not copy the file. It reads it and draws the icon again, only with what it knows. So an icon cannot run code or load anything from another site:

| Part of the file | What happens |
|---|---|
| `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `g` | stays, with its colours, its lines, its `opacity` and its `transform` |
| `linearGradient`, `radialGradient` | stays |
| `text`, `image`, `use`, a link `a` with all that is in it, masks and filters | is removed |
| `<script>`, `<style>`, and attributes like `class` and `onload` | is removed |

If the icon loses its colours, they were in a `<style>` of the file. Export it with the colours in each figure. The colours of a `style='…'` attribute stay.

Oak does not take an icon that:

- does not say its size: it needs `viewBox`, or `width` and `height`;
- is badly written, or has a `DOCTYPE` or a `CDATA` block;
- has no figure that Oak can draw;
- is too big: see the [limits](limits.md#limits-of-what-you-define).

Then the drawing goes on without that icon, `render` tells you in [`warnings`](api.md#render) and `validate` gives the line. A text of more than 32 KB, or one that is not an `.svg`, is an error and stops the drawing.

## Colour of the icons

`iconColor theme` (the default) draws all of them in the colour of the diagram. `iconColor brand` uses the colours of each brand. Your own icons do not change.
