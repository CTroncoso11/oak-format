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

const SCENARIOS = `architecture right format 3
packet post "POST /orders" [shape: pill, size: 20]
packet ok "201" [color: green, shape: pill, size: 20]
packet no "402" [color: red, shape: pill, size: 20]
shop "Web shop" [tech: react]
api "Orders API" [tech: nestjs]
shop -> api : HTTPS [body: order]
on tap api
  write api "Touched" [with: type]
scenario paid "Card with money" [expect: 201]
  step : "The order is paid"
    send post shop -> api
      send ok api -> shop
scenario refused "Card without money" [expect: 402]
  step : "The order is refused"
    send post shop -> api
      send no api -> shop
body order json "{ \\"id\\": 7, \\"token\\": \\"made-up\\" }"
`;

function App(): ReactElement {
  const [on, setOn] = useState<ReadonlySet<ServiceId>>(new Set(['pay', 'stock']));
  const [isDark, setDark] = useState(false);
  const [news, setNews] = useState('Touch the API, open the json of the arrow or choose a case.');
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
      <h2>What a person does</h2>
      <p role="status">{news}</p>
      <OakDiagram
        text={SCENARIOS}
        theme={isDark ? 'dark' : 'light'}
        onTap={(id) => setNews(`Touched: ${id}`)}
        onScenario={({ title, answer, isAsExpected }) => setNews(`${title ?? ''}: ${answer ?? ''}, ${isAsExpected ? 'as expected' : 'not as expected'}`)}
        onBody={({ name }) => setNews(`Opened: ${name}`)}
      />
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
