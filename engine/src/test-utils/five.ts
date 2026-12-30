/** A small file of each type, whose body goes after the styles. */
export const FIVE_FILES: Readonly<Record<string, string>> = {
  flow: 'lane l "Carril"\n  a "Uno" [icon: user, class: hot]\n  b "Dos"\na -> b : va',
  architecture: 'zone z "Nube"\n  a "API" [tech: nestjs, class: hot]\n  b "Base" [tech: postgres]\na -> b : lee',
  state: 'state p "Pago"\n  state a "Espera" [class: hot]\n  state b "Listo"\n  a -> b : cobra',
  er: 'entity a "Cliente" [class: hot]\n  id int [pk]\nentity b "Pedido"\n  id int [pk]\na -> b : hace [fromCard: one, toCard: zero-many]',
  class: 'namespace v "Ventas"\n  class A [class: hot]\n    +id: string\n  class B\nA --> B : de',
  sequence: 'participant a "Web" [icon: cloud, class: hot]\ndatabase b "Base"\na -> b : pide\nnote over a : guarda\nopt vacío\n  b --> a : nada\nend\ndivider fin',
  mindmap: 'root Producto\n  Diseño [class: hot]\n    Colores\n  Código',
  gantt: 'marker Salida [date: 2026-01-20]\nsection Uno\n  a "Bocetos" [start: 2026-01-05, duration: 1w, class: hot]\n  b "Revisión" [after: a, duration: 1w]',
  gitgraph: 'commit inicio\nbranch dev\ncommit arreglo [tag: v1, class: hot]\ncheckout main\nmerge dev',
  chart: 'categories: [ene, feb]\nseries Ventas 10, 24 [class: hot]\nseries Costos 8, 12',
  wireframe: 'screen Entrar\n  input Correo [class: hot]\n  button Entrar',
  sankey: 'a "Visitas" [class: hot]\nb "Compras"\na -> b : 30',
  topic: 'partitions 2\nevent ana "crear" [class: hot]\nevent luis "pagar"\ngroup cobros "Cobros"',
};

export const headOf = (type: string): string => (type === 'topic' ? 'topic pedidos "Pedidos" format 5' : `${type} format 5`);
export const fiveFile = (type: string, styles = ''): string => `${headOf(type)}\n${styles}\n${FIVE_FILES[type] ?? ''}\n`;
