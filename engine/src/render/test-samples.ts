import type { DiagramSpecInput, DiagramType } from '../types.js';

const flowSample: DiagramSpecInput = {
  type: 'flow',
  title: 'Nuevo flujo',
  direction: 'right',
  nodes: [
    { id: 'inicio', kind: 'start' },
    { id: 'recibir', label: 'Recibir solicitud' },
    { id: 'valida', kind: 'decision', label: '¿Válida?' },
    { id: 'procesar', label: 'Procesar', tech: 'nestjs' },
    { id: 'rechazar', label: 'Rechazar', status: 'risk' },
    { id: 'fin', kind: 'end' },
  ],
  edges: [
    { from: 'inicio', to: 'recibir' },
    { from: 'recibir', to: 'valida' },
    { from: 'valida', to: 'procesar', label: 'sí' },
    { from: 'valida', to: 'rechazar', label: 'no' },
    { from: 'procesar', to: 'fin' },
    { from: 'rechazar', to: 'fin' },
  ],
};

const architectureSample: DiagramSpecInput = {
  type: 'architecture',
  title: 'Nueva arquitectura',
  direction: 'right',
  nodes: [{ id: 'web', tech: 'browser', lines: ['usuarios'] }],
  zones: [
    {
      id: 'gcp',
      title: 'GCP · proyecto',
      kind: 'gcp',
      nodes: [
        { id: 'api', tech: 'gcp.cloudrun', lines: ['API NestJS'] },
        { id: 'db', tech: 'gcp.cloudsql', box3d: true },
        { id: 'bus', tech: 'gcp.pubsub', variant: 'ext' },
      ],
    },
  ],
  edges: [
    { from: 'web', to: 'api', label: 'HTTPS', kind: 'sync' },
    { from: 'api', to: 'db', label: 'SQL' },
    { from: 'api', to: 'bus', label: 'eventos', kind: 'async' },
  ],
};

const ganttSample: DiagramSpecInput = {
  type: 'gantt',
  title: 'Nuevo plan',
  workdays: true,
  sections: [
    {
      title: 'Diseño',
      tasks: [
        { id: 'analisis', name: 'Análisis', start: '2027-01-04', duration: '1w', status: 'active' },
        { id: 'diseno', name: 'Diseño aprobado', after: 'analisis', milestone: true },
      ],
    },
    {
      title: 'Construcción',
      tasks: [{ id: 'build', name: 'Implementación', after: 'diseno', duration: '2w' }],
    },
  ],
};

const sequenceSample: DiagramSpecInput = {
  type: 'sequence',
  title: 'Nueva secuencia',
  autonumber: true,
  participants: [
    { id: 'cliente', label: 'Cliente', kind: 'actor' },
    { id: 'api', tech: 'nestjs', label: 'API' },
    { id: 'db', tech: 'postgres', kind: 'database' },
  ],
  steps: [
    { from: 'cliente', to: 'api', label: 'POST /pedidos', activate: true },
    { from: 'api', to: 'db', label: 'INSERT pedido' },
    {
      block: 'alt',
      label: 'pedido válido',
      steps: [{ from: 'api', to: 'cliente', label: '201 Created', kind: 'reply', deactivate: true }],
      else: [{ label: 'inválido', steps: [{ from: 'api', to: 'cliente', label: '422', kind: 'reply', deactivate: true }] }],
    },
  ],
};

const erSample: DiagramSpecInput = {
  type: 'er',
  title: 'Nuevo modelo de datos',
  entities: [
    { id: 'cliente', columns: [{ name: 'id', type: 'uuid', key: 'pk' }, { name: 'nombre', type: 'text' }] },
    { id: 'pedido', columns: [{ name: 'id', type: 'uuid', key: 'pk' }, { name: 'cliente_id', type: 'uuid', key: 'fk' }, { name: 'total', type: 'numeric' }] },
  ],
  relations: [{ from: 'cliente', to: 'pedido', label: 'realiza', fromCard: 'one', toCard: 'zero-many' }],
};

const classSample: DiagramSpecInput = {
  type: 'class',
  title: 'Nuevo modelo de clases',
  classes: [
    { id: 'Repositorio', stereotype: 'interface', methods: ['+guardar(p: Pedido): void'] },
    { id: 'PedidoRepo', attributes: ['-db: Pool'], methods: ['+guardar(p: Pedido): void'] },
    { id: 'Pedido', attributes: ['+id: string', '+total: number'] },
  ],
  relations: [
    { from: 'PedidoRepo', to: 'Repositorio', kind: 'implementation' },
    { from: 'PedidoRepo', to: 'Pedido', kind: 'dependency', label: 'usa' },
  ],
};

const stateSample: DiagramSpecInput = {
  type: 'state',
  title: 'Nueva máquina de estados',
  states: [
    { id: 'inicio', kind: 'start' },
    { id: 'pendiente', label: 'Pendiente' },
    { id: 'pagado', label: 'Pagado', entry: 'emitir boleta' },
    { id: 'cancelado', label: 'Cancelado' },
    { id: 'fin', kind: 'end' },
  ],
  transitions: [
    { from: 'inicio', to: 'pendiente' },
    { from: 'pendiente', to: 'pagado', label: 'pago ok' },
    { from: 'pendiente', to: 'cancelado', label: 'timeout' },
    { from: 'pagado', to: 'fin' },
    { from: 'cancelado', to: 'fin' },
  ],
};

const mindmapSample: DiagramSpecInput = {
  type: 'mindmap',
  title: 'Nuevo mapa mental',
  root: {
    label: 'Proyecto',
    children: [
      { label: 'Objetivos', children: [{ label: 'Reducir tiempos' }, { label: 'Mejorar calidad' }] },
      { label: 'Equipo', children: [{ label: 'Backend' }, { label: 'Frontend' }] },
      { label: 'Riesgos', status: 'risk', children: [{ label: 'Plazos' }] },
    ],
  },
};

const gitgraphSample: DiagramSpecInput = {
  type: 'gitgraph',
  title: 'Nuevo flujo de ramas',
  actions: [
    { do: 'commit', message: 'inicio' },
    { do: 'branch', name: 'develop' },
    { do: 'commit', message: 'feature A' },
    { do: 'checkout', name: 'main' },
    { do: 'merge', name: 'develop', tag: 'v1.0' },
  ],
};

const chartSample: DiagramSpecInput = {
  type: 'chart',
  title: 'Nuevo gráfico',
  kind: 'bar',
  categories: ['Ene', 'Feb', 'Mar', 'Abr'],
  series: [
    { name: 'Real', values: [120, 135, 150, 170] },
    { name: 'Meta', values: [130, 140, 150, 160], status: 'prop' },
  ],
};

const wireframeSample: DiagramSpecInput = {
  type: 'wireframe',
  title: 'Nuevo wireframe',
  device: 'phone',
  screens: [
    {
      title: 'Inicio de sesión',
      elements: [
        { kind: 'title', text: 'Ingresar' },
        { kind: 'input', text: 'Correo' },
        { kind: 'input', text: 'Contraseña' },
        { kind: 'button', text: 'Entrar', variant: 'primary', width: 'fill' },
        { kind: 'link', text: '¿Olvidaste tu contraseña?' },
      ],
    },
  ],
};

const sankeySample: DiagramSpecInput = {
  type: 'sankey',
  format: 3,
  title: 'Nuevo sankey',
  nodes: [{ id: 'web', title: 'Sitio web' }, { id: 'pagado', title: 'Pagado', color: 'green' }],
  links: [
    { from: 'web', to: 'tarjeta', value: 70 },
    { from: 'web', to: 'efectivo', value: 30 },
    { from: 'tarjeta', to: 'pagado', value: 70 },
  ],
};

const topicSample: DiagramSpecInput = {
  type: 'topic',
  format: 3,
  id: 'pedidos',
  title: 'Nuevo tema',
  partitions: 2,
  keyName: 'cliente',
  events: [{ key: 'Ana', label: 'creado' }, { key: 'Beto', label: 'creado' }, { label: 'revisado' }],
  groups: [{ id: 'correo', title: 'Correo' }],
};

export const SAMPLES: Record<DiagramType, DiagramSpecInput> = {
  flow: flowSample,
  architecture: architectureSample,
  gantt: ganttSample,
  sequence: sequenceSample,
  er: erSample,
  class: classSample,
  state: stateSample,
  mindmap: mindmapSample,
  gitgraph: gitgraphSample,
  chart: chartSample,
  wireframe: wireframeSample,
  sankey: sankeySample,
  topic: topicSample,
};

/** A box with rows inside, which are not boxes of their own. */
export const ROWS_SAMPLE: DiagramSpecInput = { type: 'architecture', format: 3, nodes: [{ id: 'b', title: 'B', endpoints: [{ id: 'crear', method: 'POST', path: '/x' }] }], edges: [] };
