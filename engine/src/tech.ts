/** What a technology is for: it keeps data, it carries messages, or neither. It never changes with a text of the catalogue. */
export type TechKind = 'store' | 'queue' | 'other';

export interface Tech {
  key: string;
  title: string;
  stereotype: string;
  icon: string;
  category: string;
  kind: TechKind;
}

type Row = [key: string, title: string, stereotype: string, icon: string];

const GROUPS: Record<string, Row[]> = {
  'Google Cloud': [
    ['gcp', 'Google Cloud', 'nube', 'si:googlecloud'],
    ['gcp.cloudrun', 'Cloud Run', 'GCP · contenedores serverless', 'cloud:gcp-cloudrun'],
    ['gcp.functions', 'Cloud Functions', 'GCP · funciones', 'cloud:gcp-functions'],
    ['gcp.gke', 'GKE', 'GCP · Kubernetes', 'cloud:gcp-gke'],
    ['gcp.compute', 'Compute Engine', 'GCP · VM', 'cloud:gcp-compute'],
    ['gcp.appengine', 'App Engine', 'GCP · PaaS', 'cloud:gcp-appengine'],
    ['gcp.cloudsql', 'Cloud SQL', 'GCP · base de datos', 'cloud:gcp-cloudsql'],
    ['gcp.alloydb', 'AlloyDB', 'GCP · PostgreSQL', 'cloud:gcp-alloydb'],
    ['gcp.spanner', 'Spanner', 'GCP · base de datos global', 'cloud:gcp-spanner'],
    ['gcp.bigtable', 'Bigtable', 'GCP · NoSQL', 'cloud:gcp-bigtable'],
    ['gcp.firestore', 'Firestore', 'GCP · documentos', 'cloud:gcp-firestore'],
    ['gcp.memorystore', 'Memorystore', 'GCP · Redis gestionado', 'cloud:gcp-memorystore'],
    ['gcp.bigquery', 'BigQuery', 'GCP · data warehouse', 'cloud:gcp-bigquery'],
    ['gcp.gcs', 'Cloud Storage', 'GCP · objetos', 'cloud:gcp-gcs'],
    ['gcp.pubsub', 'Pub/Sub', 'GCP · mensajería', 'cloud:gcp-pubsub'],
    ['gcp.tasks', 'Cloud Tasks', 'GCP · cola de tareas', 'cloud:gcp-tasks'],
    ['gcp.scheduler', 'Cloud Scheduler', 'GCP · cron', 'cloud:gcp-scheduler'],
    ['gcp.workflows', 'Workflows', 'GCP · orquestación', 'cloud:gcp-workflows'],
    ['gcp.dataflow', 'Dataflow', 'GCP · procesamiento', 'cloud:gcp-dataflow'],
    ['gcp.dataproc', 'Dataproc', 'GCP · Spark / Hadoop', 'cloud:gcp-dataproc'],
    ['gcp.composer', 'Cloud Composer', 'GCP · Airflow', 'cloud:gcp-composer'],
    ['gcp.looker', 'Looker', 'GCP · BI', 'cloud:gcp-looker'],
    ['gcp.vertexai', 'Vertex AI', 'GCP · IA', 'cloud:gcp-vertexai'],
    ['gcp.apigateway', 'API Gateway', 'GCP · API', 'cloud:gcp-apigateway'],
    ['gcp.apigee', 'Apigee', 'GCP · gestión de APIs', 'cloud:gcp-apigee'],
    ['gcp.lb', 'Cloud Load Balancing', 'GCP · balanceador', 'cloud:gcp-lb'],
    ['gcp.cdn', 'Cloud CDN', 'GCP · CDN', 'cloud:gcp-cdn'],
    ['gcp.armor', 'Cloud Armor', 'GCP · WAF', 'cloud:gcp-armor'],
    ['gcp.dns', 'Cloud DNS', 'GCP · DNS', 'cloud:gcp-dns'],
    ['gcp.vpc', 'VPC', 'GCP · red privada', 'cloud:gcp-vpc'],
    ['gcp.vpn', 'Cloud VPN', 'GCP · VPN', 'cloud:gcp-vpn'],
    ['gcp.interconnect', 'Cloud Interconnect', 'GCP · enlace dedicado', 'cloud:gcp-interconnect'],
    ['gcp.secretmanager', 'Secret Manager', 'GCP · secretos', 'cloud:gcp-secretmanager'],
    ['gcp.kms', 'Cloud KMS', 'GCP · llaves', 'cloud:gcp-kms'],
    ['gcp.iam', 'IAM', 'GCP · identidad', 'cloud:gcp-iam'],
    ['gcp.logging', 'Cloud Logging', 'GCP · logs', 'cloud:gcp-logging'],
    ['gcp.monitoring', 'Cloud Monitoring', 'GCP · métricas', 'cloud:gcp-monitoring'],
    ['gcp.artifactregistry', 'Artifact Registry', 'GCP · imágenes', 'cloud:gcp-artifactregistry'],
    ['gcp.cloudbuild', 'Cloud Build', 'GCP · CI/CD', 'cloud:gcp-cloudbuild'],
  ],
  AWS: [
    ['aws.ec2', 'EC2', 'AWS · VM', 'cloud:aws-ec2'],
    ['aws.lambda', 'Lambda', 'AWS · funciones', 'cloud:aws-lambda'],
    ['aws.ecs', 'ECS', 'AWS · contenedores', 'cloud:aws-ecs'],
    ['aws.fargate', 'Fargate', 'AWS · contenedores serverless', 'cloud:aws-fargate'],
    ['aws.eks', 'EKS', 'AWS · Kubernetes', 'cloud:aws-eks'],
    ['aws.rds', 'RDS', 'AWS · base de datos', 'cloud:aws-rds'],
    ['aws.aurora', 'Aurora', 'AWS · base de datos', 'cloud:aws-aurora'],
    ['aws.dynamodb', 'DynamoDB', 'AWS · NoSQL', 'cloud:aws-dynamodb'],
    ['aws.elasticache', 'ElastiCache', 'AWS · Redis / Memcached', 'cloud:aws-elasticache'],
    ['aws.s3', 'S3', 'AWS · objetos', 'cloud:aws-s3'],
    ['aws.sqs', 'SQS', 'AWS · cola', 'cloud:aws-sqs'],
    ['aws.sns', 'SNS', 'AWS · notificaciones', 'cloud:aws-sns'],
    ['aws.eventbridge', 'EventBridge', 'AWS · bus de eventos', 'cloud:aws-eventbridge'],
    ['aws.kinesis', 'Kinesis', 'AWS · streaming', 'cloud:aws-kinesis'],
    ['aws.msk', 'MSK', 'AWS · Kafka gestionado', 'cloud:aws-msk'],
    ['aws.stepfunctions', 'Step Functions', 'AWS · orquestación', 'cloud:aws-stepfunctions'],
    ['aws.redshift', 'Redshift', 'AWS · data warehouse', 'cloud:aws-redshift'],
    ['aws.athena', 'Athena', 'AWS · consultas SQL', 'cloud:aws-athena'],
    ['aws.glue', 'Glue', 'AWS · ETL', 'cloud:aws-glue'],
    ['aws.opensearch', 'OpenSearch', 'AWS · búsqueda', 'cloud:aws-opensearch'],
    ['aws.bedrock', 'Bedrock', 'AWS · IA', 'cloud:aws-bedrock'],
    ['aws.apigateway', 'API Gateway', 'AWS · API', 'cloud:aws-apigateway'],
    ['aws.alb', 'Application Load Balancer', 'AWS · balanceador', 'cloud:aws-alb'],
    ['aws.cloudfront', 'CloudFront', 'AWS · CDN', 'cloud:aws-cloudfront'],
    ['aws.route53', 'Route 53', 'AWS · DNS', 'cloud:aws-route53'],
    ['aws.waf', 'WAF', 'AWS · firewall', 'cloud:aws-waf'],
    ['aws.vpc', 'VPC', 'AWS · red privada', 'cloud:aws-vpc'],
    ['aws.directconnect', 'Direct Connect', 'AWS · enlace dedicado', 'cloud:aws-directconnect'],
    ['aws.cognito', 'Cognito', 'AWS · identidad', 'cloud:aws-cognito'],
    ['aws.iam', 'IAM', 'AWS · identidad', 'cloud:aws-iam'],
    ['aws.secretsmanager', 'Secrets Manager', 'AWS · secretos', 'cloud:aws-secretsmanager'],
    ['aws.kms', 'KMS', 'AWS · llaves', 'cloud:aws-kms'],
    ['aws.cloudwatch', 'CloudWatch', 'AWS · logs y métricas', 'cloud:aws-cloudwatch'],
    ['aws.ecr', 'ECR', 'AWS · imágenes', 'cloud:aws-ecr'],
  ],
  Azure: [
    ['azure.appservice', 'App Service', 'Azure · PaaS', 'cloud:azure-appservice'],
    ['azure.functions', 'Azure Functions', 'Azure · funciones', 'cloud:azure-functions'],
    ['azure.aks', 'AKS', 'Azure · Kubernetes', 'cloud:azure-aks'],
    ['azure.vm', 'Virtual Machines', 'Azure · VM', 'cloud:azure-vm'],
    ['azure.sql', 'Azure SQL', 'Azure · base de datos', 'cloud:azure-sql'],
    ['azure.cosmosdb', 'Cosmos DB', 'Azure · NoSQL', 'cloud:azure-cosmosdb'],
    ['azure.redis', 'Azure Cache for Redis', 'Azure · cache', 'cloud:azure-redis'],
    ['azure.blob', 'Blob Storage', 'Azure · objetos', 'cloud:azure-blob'],
    ['azure.servicebus', 'Service Bus', 'Azure · mensajería', 'cloud:azure-servicebus'],
    ['azure.eventhubs', 'Event Hubs', 'Azure · streaming', 'cloud:azure-eventhubs'],
    ['azure.apim', 'API Management', 'Azure · API', 'cloud:azure-apim'],
    ['azure.frontdoor', 'Front Door', 'Azure · CDN / WAF', 'cloud:azure-frontdoor'],
    ['azure.keyvault', 'Key Vault', 'Azure · secretos', 'cloud:azure-keyvault'],
    ['azure.entra', 'Entra ID', 'Azure · identidad', 'cloud:azure-entra'],
    ['azure.monitor', 'Azure Monitor', 'Azure · métricas', 'cloud:azure-monitor'],
  ],
  'Bases de datos': [
    ['postgres', 'PostgreSQL', 'base de datos', 'si:postgresql'],
    ['mysql', 'MySQL', 'base de datos', 'si:mysql'],
    ['mariadb', 'MariaDB', 'base de datos', 'si:mariadb'],
    ['sqlserver', 'SQL Server', 'base de datos', 'cloud:azure-sqlserver'],
    ['oracle', 'Oracle Database', 'base de datos', 'db'],
    ['sqlite', 'SQLite', 'base de datos embebida', 'si:sqlite'],
    ['mongodb', 'MongoDB', 'documentos', 'si:mongodb'],
    ['redis', 'Redis', 'cache', 'si:redis'],
    ['memcached', 'Memcached', 'cache', 'cloud:memcached'],
    ['cassandra', 'Cassandra', 'NoSQL', 'si:apachecassandra'],
    ['elasticsearch', 'Elasticsearch', 'búsqueda', 'si:elasticsearch'],
    ['clickhouse', 'ClickHouse', 'analítica', 'si:clickhouse'],
    ['neo4j', 'Neo4j', 'grafos', 'si:neo4j'],
    ['influxdb', 'InfluxDB', 'series de tiempo', 'si:influxdb'],
    ['timescale', 'TimescaleDB', 'series de tiempo', 'si:timescale'],
    ['cockroachdb', 'CockroachDB', 'SQL distribuido', 'si:cockroachlabs'],
    ['snowflake', 'Snowflake', 'data warehouse', 'si:snowflake'],
    ['databricks', 'Databricks', 'lakehouse', 'si:databricks'],
    ['supabase', 'Supabase', 'backend', 'si:supabase'],
    ['minio', 'MinIO', 'objetos S3', 'si:minio'],
  ],
  Mensajería: [
    ['kafka', 'Kafka', 'streaming', 'si:apachekafka'],
    ['rabbitmq', 'RabbitMQ', 'mensajería', 'si:rabbitmq'],
    ['pulsar', 'Pulsar', 'streaming', 'si:apachepulsar'],
    ['nats', 'NATS', 'mensajería', 'si:natsdotio'],
    ['mqtt', 'MQTT', 'IoT', 'si:mqtt'],
    ['spark', 'Spark', 'procesamiento', 'si:apachespark'],
    ['flink', 'Flink', 'streaming', 'si:apacheflink'],
    ['airflow', 'Airflow', 'orquestación', 'si:apacheairflow'],
  ],
  'Aplicación': [
    ['nestjs', 'NestJS', 'servicio', 'si:nestjs'],
    ['nodejs', 'Node.js', 'runtime', 'si:nodedotjs'],
    ['fastify', 'Fastify', 'HTTP', 'si:fastify'],
    ['typescript', 'TypeScript', 'lenguaje', 'si:typescript'],
    ['react', 'React', 'frontend', 'si:react'],
    ['nextjs', 'Next.js', 'frontend', 'si:nextdotjs'],
    ['vue', 'Vue', 'frontend', 'browser'],
    ['angular', 'Angular', 'frontend', 'si:angular'],
    ['spring', 'Spring Boot', 'servicio', 'si:springboot'],
    ['java', 'Java', 'runtime', 'si:openjdk'],
    ['dotnet', '.NET', 'runtime', 'si:dotnet'],
    ['python', 'Python', 'runtime', 'si:python'],
    ['fastapi', 'FastAPI', 'servicio', 'si:fastapi'],
    ['django', 'Django', 'servicio', 'si:django'],
    ['go', 'Go', 'runtime', 'si:go'],
    ['php', 'PHP', 'runtime', 'si:php'],
    ['graphql', 'GraphQL', 'API', 'si:graphql'],
  ],
  Infraestructura: [
    ['docker', 'Docker', 'contenedor', 'si:docker'],
    ['kubernetes', 'Kubernetes', 'orquestador', 'si:kubernetes'],
    ['helm', 'Helm', 'despliegue', 'si:helm'],
    ['openshift', 'OpenShift', 'plataforma', 'si:redhatopenshift'],
    ['nginx', 'NGINX', 'proxy', 'si:nginx'],
    ['apache', 'Apache HTTP', 'servidor web', 'si:apache'],
    ['tomcat', 'Tomcat', 'servidor de aplicaciones', 'si:apachetomcat'],
    ['traefik', 'Traefik', 'proxy', 'si:traefikproxy'],
    ['envoy', 'Envoy', 'proxy', 'si:envoyproxy'],
    ['istio', 'Istio', 'service mesh', 'si:istio'],
    ['kong', 'Kong', 'API gateway', 'si:kong'],
    ['cloudflare', 'Cloudflare', 'CDN / WAF', 'si:cloudflare'],
    ['terraform', 'Terraform', 'IaC', 'si:terraform'],
    ['vault', 'Vault', 'secretos', 'si:vault'],
    ['keycloak', 'Keycloak', 'identidad', 'si:keycloak'],
    ['auth0', 'Auth0', 'identidad', 'si:auth0'],
    ['linux', 'Linux', 'SO', 'si:linux'],
    ['ubuntu', 'Ubuntu', 'SO', 'si:ubuntu'],
    ['redhat', 'Red Hat', 'SO', 'si:redhat'],
    ['windows', 'Windows Server', 'SO', 'monitor'],
    ['vmware', 'VMware', 'virtualización', 'si:vmware'],
    ['vpn', 'VPN', 'red', 'lock'],
    ['firewall', 'Firewall', 'red', 'firewall'],
    ['lb', 'Balanceador', 'red', 'lb'],
  ],
  'Observabilidad y CI/CD': [
    ['grafana', 'Grafana', 'dashboards', 'si:grafana'],
    ['prometheus', 'Prometheus', 'métricas', 'si:prometheus'],
    ['datadog', 'Datadog', 'observabilidad', 'si:datadog'],
    ['newrelic', 'New Relic', 'observabilidad', 'si:newrelic'],
    ['sentry', 'Sentry', 'errores', 'si:sentry'],
    ['opentelemetry', 'OpenTelemetry', 'trazas', 'si:opentelemetry'],
    ['jaeger', 'Jaeger', 'trazas', 'si:jaeger'],
    ['github', 'GitHub', 'repositorio', 'si:github'],
    ['githubactions', 'GitHub Actions', 'CI/CD', 'si:githubactions'],
    ['gitlab', 'GitLab', 'repositorio / CI', 'si:gitlab'],
    ['jenkins', 'Jenkins', 'CI/CD', 'si:jenkins'],
    ['argocd', 'Argo CD', 'GitOps', 'si:argo'],
  ],
  'Genéricos': [
    ['user', 'Usuario', 'persona', 'user'],
    ['browser', 'Navegador', 'web', 'browser'],
    ['mobile', 'App móvil', 'móvil', 'mobile'],
    ['api', 'API', 'servicio', 'api'],
    ['service', 'Servicio', 'servicio', 'gear'],
    ['server', 'Servidor', 'servidor', 'server'],
    ['vm', 'Máquina virtual', 'VM', 'vm'],
    ['db', 'Base de datos', 'base de datos', 'db'],
    ['cache', 'Cache', 'cache', 'cache'],
    ['queue', 'Cola', 'mensajería', 'queue'],
    ['topic', 'Tópico', 'mensajería', 'pubsub'],
    ['storage', 'Almacenamiento', 'objetos', 'bucket'],
    ['file', 'Archivo', 'archivo', 'file'],
    ['sftp', 'SFTP', 'transferencia', 'file'],
    ['mail', 'Correo', 'notificación', 'mail'],
    ['cron', 'Tarea programada', 'cron', 'scheduler'],
    ['erp', 'ERP', 'sistema externo', 'erp'],
    ['pos', 'POS / Caja', 'dispositivo', 'payment'],
    ['scale', 'Balanza', 'dispositivo', 'scale'],
    ['device', 'Dispositivo', 'dispositivo', 'chip'],
    ['store', 'Tienda', 'sitio', 'store'],
    ['datacenter', 'Datacenter', 'sitio', 'server'],
    ['dashboard', 'Dashboard', 'BI', 'dashboard'],
    ['ai', 'Modelo de IA', 'IA', 'ai'],
  ],
};

const STORES: ReadonlySet<string> = new Set([
  'gcp.cloudsql', 'gcp.alloydb', 'gcp.spanner', 'gcp.bigtable', 'gcp.firestore', 'gcp.bigquery', 'gcp.gcs', 'aws.rds', 'aws.aurora', 'aws.dynamodb',
  'aws.elasticache', 'aws.s3', 'aws.redshift', 'aws.athena', 'aws.opensearch', 'azure.sql', 'azure.cosmosdb', 'azure.redis', 'azure.blob', 'postgres',
  'mysql', 'mariadb', 'sqlserver', 'oracle', 'sqlite', 'mongodb', 'redis', 'memcached', 'cassandra', 'elasticsearch', 'clickhouse', 'neo4j',
  'influxdb', 'timescale', 'cockroachdb', 'snowflake', 'databricks', 'supabase', 'minio', 'db', 'cache', 'storage',
]);
const QUEUES: ReadonlySet<string> = new Set([
  'gcp.pubsub', 'gcp.tasks', 'aws.sqs', 'aws.sns', 'aws.eventbridge', 'aws.kinesis', 'azure.servicebus', 'azure.eventhubs', 'kafka', 'rabbitmq',
  'pulsar', 'nats', 'mqtt', 'spark', 'flink', 'airflow', 'queue', 'topic', 'mail',
]);

const kindOf = (key: string): TechKind => (STORES.has(key) ? 'store' : QUEUES.has(key) ? 'queue' : 'other');

export const TECH: ReadonlyMap<string, Tech> = new Map(
  Object.entries(GROUPS).flatMap(([category, rows]) =>
    rows.map(([key, title, stereotype, icon]): [string, Tech] => [key, { key, title, stereotype, icon, category, kind: kindOf(key) }]),
  ),
);

/** What a node says: its own words first, then those of its technology. */
export function withTech<T extends { title?: string | undefined; stereotype?: string | undefined; icon?: string | undefined }>(own: T, tech: string | undefined): { title: string; stereotype: string | undefined; icon: string | undefined } {
  const t = tech === undefined ? undefined : TECH.get(tech);
  return { title: own.title ?? t?.title ?? '', stereotype: own.stereotype ?? t?.stereotype, icon: own.icon ?? t?.icon };
}

export const isTech = (key: string): boolean => TECH.has(key);

export function techCatalogText(filter?: string): string {
  const q = filter?.toLowerCase();
  const lines: string[] = [];
  for (const [category, rows] of Object.entries(GROUPS)) {
    const shown = rows.filter(([key, title, st]) => !q || `${key} ${title} ${st} ${category}`.toLowerCase().includes(q));
    if (shown.length === 0) continue;
    lines.push(`## ${category}`);
    for (const [key, title, st, icon] of shown) lines.push(`${key.padEnd(22)} ${title} — ${st}  [${icon}]`);
  }
  return lines.join('\n');
}
