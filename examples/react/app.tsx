import { stringify } from 'oak-format';
import { OakDiagram } from 'oak-format/react';
import { StrictMode, useMemo, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';

const SERVICES = [
  { id: 'pay', title: 'Payments', icon: 'si:stripe', label: 'charge' },
  { id: 'mail', title: 'Emails', icon: 'cloud:gcp-pubsub', label: 'order paid' },
  { id: 'stock', title: 'Stock', icon: 'si:postgresql', label: 'reserve' },
  { id: 'cache', title: 'Prices', icon: 'si:redis', label: 'read' },
] as const;

type ServiceId = (typeof SERVICES)[number]['id'];

const textOf = (on: ReadonlySet<ServiceId>): string => {
  const used = SERVICES.filter(({ id }) => on.has(id));
  return stringify({
    type: 'architecture',
    direction: 'right',
    title: 'Orders API',
    nodes: [
      { id: 'shop', title: 'Web shop', tech: 'react' },
      { id: 'api', title: 'Orders API', tech: 'nestjs' },
      ...used.map(({ id, title, icon }) => ({ id, title, icon })),
    ],
    edges: [{ from: 'shop', to: 'api', label: 'HTTPS' }, ...used.map(({ id, label }) => ({ from: 'api', to: id, label }))],
  });
};

function App(): ReactElement {
  const [on, setOn] = useState<ReadonlySet<ServiceId>>(new Set(['pay', 'stock']));
  const [isDark, setDark] = useState(false);
  const text = useMemo(() => textOf(on), [on]);

  const toggle = (id: ServiceId): void => setOn((before) => new Set(before.has(id) ? [...before].filter((other) => other !== id) : [...before, id]));

  return (
    <>
      <h1>A diagram made from data</h1>
      <p>
        The buttons change an object, <code>stringify</code> writes it as .oak and <code>&lt;OakDiagram&gt;</code> shows it.
      </p>
      <div className="choices" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
        {SERVICES.map(({ id, title }) => (
          <button key={id} type="button" aria-pressed={on.has(id)} onClick={() => toggle(id)}>
            {title}
          </button>
        ))}
        <button type="button" aria-pressed={isDark} onClick={() => setDark(!isDark)}>
          Dark theme
        </button>
      </div>
      <OakDiagram text={text} theme={isDark ? 'dark' : 'light'} style={{ height: 420 }} />
    </>
  );
}

const place = document.getElementById('app');
if (place)
  createRoot(place).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
