import { describe, expect, it } from 'vitest';
import { dslTexts } from './i18n/dsl.js';
import { PLAN_SPAN_MAX } from './model/limits.js';
import { issuePaths, MINIMAL_SPECS } from './test-utils.js';
import {
  ArchSpecSchema,
  DIAGRAM_TYPES,
  DiagramSpecSchema,
  FlowSpecSchema,
  GanttSpecSchema,
  MindmapSpecSchema,
  SequenceSpecSchema,
  StateSpecSchema,
  TECH,
  WireframeSpecSchema,
  type DiagramType,
} from './types.js';

function issuesOf(input: unknown): { path: string; message: string }[] {
  const r = DiagramSpecSchema.safeParse(input);
  if (r.success) throw new Error('se esperaba que la validación fallara');
  return r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

const DEFAULTS: { [K in DiagramType]: Record<string, unknown> } = {
  flow: { nodes: [{ id: 'a', kind: 'action', label: '' }] },
  architecture: { nodes: [], zones: [] },
  gantt: { scale: 'auto', workdays: false, sections: [{ tasks: [{ milestone: false, status: 'planned' }] }] },
  sequence: { autonumber: false, participants: [{ id: 'a', kind: 'participant', label: 'a' }] },
  er: { relations: [], entities: [{ id: 'e', columns: [] }] },
  class: { relations: [], classes: [{ id: 'C', attributes: [], methods: [] }] },
  state: { transitions: [], states: [{ id: 's', kind: 'state', states: [] }] },
  mindmap: { layout: 'both', root: { label: 'R', children: [] } },
  gitgraph: { mainBranch: 'main', actions: [{ do: 'commit', kind: 'normal' }] },
  chart: { kind: 'bar', showValues: true },
  wireframe: { device: 'desktop' },
  sankey: { nodes: [], links: [] },
  topic: { partitions: 1, events: [], groups: [] },
};

describe('DiagramSpecSchema', () => {
  it('DIAGRAM_TYPES lists exactly the members of the discriminated union', () => {
    expect(DiagramSpecSchema.options.map((o) => o.shape.type.value).sort()).toEqual([...DIAGRAM_TYPES].sort());
    expect(Object.keys(MINIMAL_SPECS).sort()).toEqual([...DIAGRAM_TYPES].sort());
  });

  it.each(DIAGRAM_TYPES)('parses a minimal %s spec and applies defaults', (type) => {
    const parsed = DiagramSpecSchema.parse(MINIMAL_SPECS[type]);
    expect(parsed).toMatchObject({ type, iconColor: 'theme', legend: true, ...DEFAULTS[type] });
  });

  it('rejects an unknown type on the discriminator', () => {
    expect(issuesOf({ type: 'pie' })).toEqual([expect.objectContaining({ path: 'type' })]);
  });

  it('accepts an empty node list for flow', () => {
    expect(DiagramSpecSchema.safeParse({ type: 'flow', nodes: [], edges: [] }).success).toBe(true);
  });
});

describe('ids, tech and icons', () => {
  it.each(['a b', 'ñandú', 'x/y', ''])('rejects the id %j with the id message', (id) => {
    const issues = issuesOf({ ...MINIMAL_SPECS.flow, nodes: [{ id }] });
    expect(issues[0]?.path).toBe('nodes.0.id');
  });

  it('explains the allowed id characters', () => {
    expect(issuesOf({ ...MINIMAL_SPECS.flow, nodes: [{ id: 'a b' }] })[0]?.message).toBe('id: solo letras, números, _ . -');
  });

  it.each(['a', 'A_1', 'svc.api-v2'])('accepts the id %j', (id) => {
    expect(FlowSpecSchema.safeParse({ ...MINIMAL_SPECS.flow, nodes: [{ id }] }).success).toBe(true);
  });

  it('rejects an unknown tech key and names it', () => {
    const issues = issuesOf({ type: 'architecture', nodes: [{ id: 'x', tech: 'nope' }], edges: [] });
    expect(issues).toContainEqual({ path: 'nodes.0.tech', message: expect.stringContaining('tecnología desconocida: "nope"') });
  });

  it('says the near name of an icon and of a technology', () => {
    const issues = issuesOf({ ...MINIMAL_SPECS.flow, nodes: [{ id: 'a', icon: 'servr' }, { id: 'b', tech: 'postgress' }] });
    expect(issues.map(({ message }) => message)).toEqual([expect.stringMatching(/«server»\?$/), expect.stringMatching(/«postgres»\?$/)]);
  });

  it.each(['nope', 'si:no-such-brand-xyz', 'cloud:no-such-vendor'])('rejects the unknown icon %j', (icon) => {
    const issues = issuesOf({ ...MINIMAL_SPECS.flow, nodes: [{ id: 'a', icon }] });
    expect(issues[0]?.path).toBe('nodes.0.icon');
    expect(issues[0]?.message).toContain(`ícono desconocido: "${icon}"`);
  });

  it('fills label and icon from tech on flow nodes, explicit values win', () => {
    const spec = FlowSpecSchema.parse({
      type: 'flow',
      nodes: [{ id: 'a', tech: 'postgres' }, { id: 'b', tech: 'postgres', label: 'Mi DB', icon: 'db' }],
      edges: [{ from: 'a', to: 'b' }],
    });
    expect(spec.nodes[0]).toEqual({ id: 'a', kind: 'action', label: 'PostgreSQL', icon: 'si:postgresql' });
    expect(spec.nodes[1]).toMatchObject({ label: 'Mi DB', icon: 'db' });
    expect(spec.nodes[0]).not.toHaveProperty('tech');
    expect(spec.edges[0]?.kind).toBe('flow');
  });

  it('does not reject duplicated node ids (left to the renderers)', () => {
    expect(FlowSpecSchema.safeParse({ type: 'flow', nodes: [{ id: 'a' }, { id: 'a' }], edges: [] }).success).toBe(true);
  });
});

describe('architecture', () => {
  it('requires title or tech on a node', () => {
    expect(issuesOf({ type: 'architecture', nodes: [{ id: 'x' }], edges: [] })).toEqual([{ path: 'nodes.0', message: 'nodo: falta title o tech' }]);
  });

  it('takes title, stereotype and icon from tech', () => {
    const spec = ArchSpecSchema.parse({ type: 'architecture', nodes: [{ id: 'api', tech: 'gcp.cloudrun' }], edges: [] });
    expect(spec.nodes[0]).toMatchObject({ title: 'Cloud Run', stereotype: TECH.get('gcp.cloudrun')?.stereotype, icon: 'cloud:gcp-cloudrun', variant: 'default', box3d: false, lines: [] });
  });

  it('parses nested zones with defaults and reports deep paths', () => {
    const spec = ArchSpecSchema.parse({ type: 'architecture', zones: [{ id: 'z', title: 'Z', zones: [{ id: 'y', title: 'Y', nodes: [{ id: 'n', title: 'N' }] }] }], edges: [] });
    expect(spec.zones[0]).toMatchObject({ kind: 'plain', nodes: [], zones: [{ id: 'y', kind: 'plain', zones: [], nodes: [{ id: 'n', title: 'N' }] }] });
    const issues = issuesOf({ type: 'architecture', zones: [{ id: 'z', title: 'Z', zones: [{ id: 'y', title: 'Y', nodes: [{ id: 'n', tech: 'nope' }] }] }], edges: [] });
    expect(issues[0]?.path).toBe('zones.0.zones.0.nodes.0.tech');
  });
});

describe('gantt', () => {
  const task = (t: Record<string, unknown>): unknown => ({ type: 'gantt', sections: [{ title: 'S', tasks: [{ id: 't', name: 'T', ...t }] }] });

  it('requires start or after and duration or end', () => {
    expect(issuesOf(task({})).map((i) => i.message)).toEqual(['tarea: falta start o after', 'tarea: falta duration o end (o milestone: true)']);
  });

  it('accepts a milestone without duration and an "after" list', () => {
    const spec = GanttSpecSchema.parse(task({ after: ['a', 'b'], milestone: true }));
    expect(spec.sections[0]?.tasks[0]).toMatchObject({ after: ['a', 'b'], milestone: true });
  });

  it.each([
    [{ start: '2027-1-4', duration: '5d' }, 'fecha: YYYY-MM-DD'],
    [{ start: '2027-01-04', duration: '5h' }, 'duración: 5d o 2w'],
    [{ start: '2027-01-04', end: '04/01/2027' }, 'fecha: YYYY-MM-DD'],
  ])('rejects malformed dates or durations %j', (t, message) => {
    expect(issuesOf(task(t)).map((i) => i.message)).toContain(message);
  });

  it('rejects progress above 100 and an empty "after" list', () => {
    expect(issuesOf(task({ start: '2027-01-04', duration: '1w', progress: 120 }))[0]?.path).toBe('sections.0.tasks.0.progress');
    expect(issuesOf(task({ after: [], duration: '1w' }))[0]?.path).toBe('sections.0.tasks.0.after');
  });
});

describe('sequence', () => {
  it('parses blocks nested inside blocks with else branches and defaults', () => {
    const spec = SequenceSpecSchema.parse({
      type: 'sequence',
      participants: [{ id: 'a' }, { id: 'db', tech: 'postgres' }],
      steps: [
        { block: 'loop', label: 'cada pedido', steps: [{ block: 'alt', steps: [{ from: 'a', to: 'db' }], else: [{ steps: [{ divider: 'x' }] }] }] },
        { note: 'hola', over: ['a'] },
      ],
    });
    expect(spec.participants[1]).toMatchObject({ label: 'PostgreSQL', icon: 'si:postgresql', kind: 'participant' });
    expect(spec.steps[0]).toMatchObject({ block: 'loop', else: [], steps: [{ block: 'alt', steps: [{ kind: 'sync' }], else: [{ steps: [{ divider: 'x' }] }] }] });
    expect(spec.steps[1]).toEqual({ note: 'hola', over: ['a'], side: 'over' });
  });

  it('reports an invalid message three blocks deep at its exact path', () => {
    const issues = issuesOf({
      type: 'sequence',
      participants: [{ id: 'a' }],
      steps: [{ block: 'loop', steps: [{ block: 'alt', steps: [{ from: 'a b', to: 'a' }] }] }],
    });
    expect(issues).toEqual([{ path: 'steps.0.steps.0.steps.0.from', message: 'id: solo letras, números, _ . -' }]);
  });

  it('limits a note to one or two participants', () => {
    expect(SequenceSpecSchema.safeParse({ type: 'sequence', participants: [{ id: 'a' }], steps: [{ note: 'n', over: ['a', 'a', 'a'] }] }).success).toBe(false);
  });
});

describe('state', () => {
  it('parses nested composite states with defaults', () => {
    const spec = StateSpecSchema.parse({ type: 'state', states: [{ id: 'on', states: [{ id: 'idle', states: [{ id: 'deep' }] }] }] });
    expect(spec.states[0]).toEqual({ id: 'on', kind: 'state', states: [{ id: 'idle', kind: 'state', states: [{ id: 'deep', kind: 'state', states: [] }] }] });
  });

  it('reports a bad id in a nested state', () => {
    expect(issuesOf({ type: 'state', states: [{ id: 's', states: [{ id: 'bad id' }] }] })[0]?.path).toBe('states.0.states.0.id');
  });
});

describe('mindmap', () => {
  it('turns tech into label and icon at every depth and drops the tech key', () => {
    const spec = MindmapSpecSchema.parse({ type: 'mindmap', root: { tech: 'nestjs', children: [{ tech: 'postgres', label: 'Datos' }, { tech: 'postgres', icon: 'db' }] } });
    expect(spec.root.label).toBe(TECH.get('nestjs')?.title);
    expect(spec.root.icon).toBe(TECH.get('nestjs')?.icon);
    expect(spec.root.children[0]).toMatchObject({ label: 'Datos', icon: 'si:postgresql' });
    expect(spec.root.children[1]).toMatchObject({ label: 'PostgreSQL', icon: 'db' });
    expect(spec.root).not.toHaveProperty('tech');
  });

  it('uses an empty label when neither label nor tech is given', () => {
    expect(MindmapSpecSchema.parse({ type: 'mindmap', root: {} }).root.label).toBe('');
  });

  it('rejects an unknown tech in a child', () => {
    expect(issuesOf({ type: 'mindmap', root: { label: 'R', children: [{ tech: 'nope' }] } })[0]?.path).toBe('root.children.0.tech');
  });
});

describe('node sizes and new kinds', () => {
  it('keeps w/h on flow, architecture, class, state, ER and mind map nodes', () => {
    const flow = FlowSpecSchema.parse({ type: 'flow', nodes: [{ id: 'a', w: 120, h: 50 }], edges: [] });
    expect(flow.nodes[0]).toMatchObject({ w: 120, h: 50 });
    const arch = ArchSpecSchema.parse({ type: 'architecture', nodes: [{ id: 'a', title: 'A', w: 200, h: 110 }], edges: [] });
    expect(arch.nodes[0]).toMatchObject({ w: 200, h: 110 });
    const cls = DiagramSpecSchema.parse({ type: 'class', classes: [{ id: 'C', w: 180, h: 90 }], relations: [] });
    if (cls.type !== 'class') throw new Error('class esperado');
    expect(cls.classes[0]).toMatchObject({ w: 180, h: 90 });
    const state = DiagramSpecSchema.parse({ type: 'state', states: [{ id: 's', w: 144, h: 48 }], transitions: [] });
    if (state.type !== 'state') throw new Error('state esperado');
    expect(state.states[0]).toMatchObject({ w: 144, h: 48 });
    const er = DiagramSpecSchema.parse({ type: 'er', entities: [{ id: 'e', w: 184, h: 96 }], relations: [] });
    if (er.type !== 'er') throw new Error('er esperado');
    expect(er.entities[0]).toMatchObject({ w: 184, h: 96 });
    const mind = MindmapSpecSchema.parse({ type: 'mindmap', root: { label: 'R', w: 220, h: 80, children: [{ tech: 'postgres', w: 120, h: 44 }] } });
    expect(mind.root).toMatchObject({ label: 'R', w: 220, h: 80 });
    expect(mind.root.children[0]).toMatchObject({ w: 120, h: 44 });
    expect(mind.root.children[0]).not.toHaveProperty('tech');
  });

  it('rejects sizes outside 1..4000 and accepts the new kind values', () => {
    expect(issuesOf({ type: 'flow', nodes: [{ id: 'a', w: 4001 }], edges: [] })).toEqual([{ path: 'nodes.0.w', message: 'w va hasta 4000' }]);
    expect(issuesOf({ type: 'flow', nodes: [{ id: 'a', h: 0 }], edges: [] })[0]?.path).toBe('nodes.0.h');
    expect(issuesOf({ type: 'flow', nodes: [{ id: 'a', w: 4001 }], edges: [] })).toHaveLength(1);
    expect(FlowSpecSchema.safeParse({ type: 'flow', nodes: [{ id: 'a', kind: 'terminator' }], edges: [] }).success).toBe(true);
    expect(ArchSpecSchema.safeParse({ type: 'architecture', nodes: [{ id: 'a', title: 'A', kind: 'person' }], zones: [{ id: 'b', title: 'B', kind: 'boundary' }], edges: [] }).success).toBe(true);
    expect(DiagramSpecSchema.safeParse({ type: 'class', classes: [{ id: 'C', kind: 'object' }], relations: [] }).success).toBe(true);
    expect(issuesOf({ type: 'class', classes: [{ id: 'C', kind: 'pawn' }], relations: [] })[0]?.path).toBe('classes.0.kind');
    expect(issuesOf({ type: 'flow', nodes: [{ id: 'a', kind: 'bogus' }], edges: [] })[0]?.path).toBe('nodes.0.kind');
    expect(issuesOf({ type: 'architecture', nodes: [{ id: 'a', title: 'A', kind: 'bogus' }], edges: [] })[0]?.path).toBe('nodes.0.kind');
  });
});

describe('gitgraph', () => {
  it('rejects an unknown action on the "do" discriminator', () => {
    expect(issuesOf({ type: 'gitgraph', actions: [{ do: 'rebase' }] })[0]?.path).toBe('actions.0.do');
  });

  it('requires the fields of the chosen action', () => {
    expect(issuesOf({ type: 'gitgraph', actions: [{ do: 'cherry-pick' }] })[0]?.path).toBe('actions.0.id');
    expect(issuesOf({ type: 'gitgraph', actions: [{ do: 'branch' }] })[0]?.path).toBe('actions.0.name');
  });

  it('validates branch names', () => {
    expect(issuesOf({ type: 'gitgraph', actions: [{ do: 'branch', name: 'mi rama' }] })[0]?.message).toBe('rama: letras, números, _ . / -');
    expect(DiagramSpecSchema.safeParse({ type: 'gitgraph', actions: [{ do: 'branch', name: 'feature/x-1.2' }] }).success).toBe(true);
  });
});

describe('chart', () => {
  it('accepts a chart with no categories or series', () => {
    expect(DiagramSpecSchema.safeParse({ type: 'chart', categories: [], series: [] }).success).toBe(true);
  });
});

describe('wireframe', () => {
  it('parses nested children with defaults', () => {
    const spec = WireframeSpecSchema.parse({ type: 'wireframe', screens: [{ elements: [{ kind: 'card', children: [{ kind: 'row', children: [{ kind: 'button', width: 'fill' }] }] }] }] });
    expect(spec.screens[0]?.elements[0]).toEqual({
      kind: 'card',
      items: [],
      variant: 'default',
      children: [{ kind: 'row', items: [], variant: 'default', children: [{ kind: 'button', items: [], variant: 'default', width: 'fill', children: [] }] }],
    });
  });

  it.each([
    [{ kind: 'blink' }, 'screens.0.elements.0.children.0.kind'],
    [{ kind: 'progress', value: 101 }, 'screens.0.elements.0.children.0.value'],
    [{ kind: 'button', width: 'auto' }, 'screens.0.elements.0.children.0.width'],
    [{ kind: 'icon', icon: 'nope' }, 'screens.0.elements.0.children.0.icon'],
  ])('reports an invalid nested element %j at its path', (child, path) => {
    const issues = issuesOf({ type: 'wireframe', screens: [{ elements: [{ kind: 'card', children: [child] }] }] });
    expect(issues[0]?.path).toBe(path);
  });
});

describe('how long something of a plan takes', () => {
  const plan = (task: object): unknown => ({ type: 'gantt', sections: [{ title: 'S', tasks: [{ id: 'a', name: 'A', start: '2027-01-04', duration: '1d' }, { id: 'b', name: 'B', after: 'a', duration: '1d', ...task }] }] });
  const messages = (task: object): string[] => DiagramSpecSchema.safeParse(plan(task)).error?.issues.map(({ message }) => message) ?? [];

  it.each(['duration', 'lag'])('limits %s, and says only one thing of it', (key) => {
    expect(messages({ [key]: '9999d' })).toEqual([]);
    expect(messages({ [key]: '9999.5w' })).toEqual([]);
    expect(messages({ [key]: '10000d' })).toEqual([dslTexts().spec.longSpan(PLAN_SPAN_MAX)]);
    expect(messages({ [key]: `${'9'.repeat(400)}w` })).toEqual([dslTexts().spec.longSpan(PLAN_SPAN_MAX)]);
    expect(messages({ [key]: '5h' })).toEqual([dslTexts().spec.duration]);
  });
});
