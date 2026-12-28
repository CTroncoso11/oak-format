import { describe, expect, it } from 'vitest';
import { QUERY_FIELDS } from '../../dsl/query.js';
import { CHART_KINDS, NEW_CHART_KINDS } from '../../dsl/vocab.js';
import { QUERY_SORTS } from '../../model/data/query-rules.js';
import { BODY_FORMATS, COLUMN_TYPES, COUNT_WITHS, HTTP_METHODS, PACKET_OPENS, TAP_HINTS, WRITE_PARTS, WRITE_WITHS } from '../../model/data/types.js';
import { suggestAt } from '../suggest-at.js';
import { offered, suggestedAt } from '../../test-utils/suggested.js';

const DATA3 = `architecture right format 3
dataset pedidos "Pedidos"
  columns id number, producto text, estado text, total number
  row 1001, Zapatillas, pagado, 45990
  row 1002, Polera, pendiente, 12990
body compra json "{}"
packet pedido "Pedido" [open: arrive, headers, body: compra]
  id: 1
  token: "tok" [private]
api "API" [meter: cpu, meterAs: bar, value: 40]
  endpoint crear POST /pedidos [status: 201, body: compra]
base "Pedidos" [table: pedidos, show: [id, producto], rows: 5, meter: cpu]
cliente "Cliente"
api -> base [latency: 20ms]
shape ventas text "0" @ 0,200
`;
const CHART = DATA3.replace('architecture right', 'chart bar').replace(/^(?:api|  endpoint|base|cliente|shape).*\n/gm, '');
/** What the same line is in a file of the format before. */
const BEFORE = 'architecture right format 2\n';
const step3 = (line: string): string[] | undefined => offered(`${DATA3}animate scene\n  step : Uno\n    ${line}`);

describe('format 3 in .oak', () => {
  it('offers the definitions and the body lines that each format takes', () => {
    for (const [prefix, word] of [
      ['dat', 'dataset'],
      ['bod', 'body'],
      ['scen', 'scenario'],
      ['tra', 'trace'],
      ['hea', 'heat'],
    ] as const) {
      expect(offered(`${BEFORE}${prefix}|`)).toBeUndefined();
      expect(offered(`${DATA3}${prefix}|`)).toContain(word);
    }
    expect(offered(`${DATA3}on t|`)).toEqual(['tap']);
    expect(offered(`${DATA3}on tap api [hint: hand] |`)).toBeUndefined();
    expect(offered(`${DATA3}on tap ap|`)).toEqual(['api', 'api.crear']);
    expect(offered(`${DATA3}on tap api\n  show api\non tap ap|`)).toEqual(['api.crear']);
    expect(offered(`${DATA3}on tap ap|\n  show api`)).toEqual(['api', 'api.crear']);
    expect(offered(`${DATA3}dataset otro\n  col|`)).toEqual(['columns']);
    expect(offered(`${DATA3}dataset otro\n  ro|`)).toEqual(['row']);
    expect(offered(`${DATA3}scenario caida\n  da|`)).toEqual(['data']);
    expect(offered(`${DATA3}scenario caida\n  st|`)).toEqual(['step']);
  });

  it('offers dataset types, columns and dataset names', () => {
    expect(offered(`${DATA3}dataset otro\n  columns id |`)).toEqual([...COLUMN_TYPES]);
    expect(offered(`${DATA3}dataset otro\n  columns id n|`)).toEqual(['number']);
    expect(offered(`${DATA3}dataset otro\n  columns id number, producto |`)).toEqual([...COLUMN_TYPES]);
    expect(offered(`${DATA3}dataset otro\n  columns |`)).toBeUndefined();
    for (const line of ['insert |', 'update |', 'delete |', 'select |']) expect(step3(line)).toEqual(['pedidos']);
    expect(offered(`${DATA3}base "B" [table: |]`)).toEqual(['pedidos']);
    expect(offered(`${DATA3}base "B" [table: pedidos, show: [|]`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${DATA3}shape v chart "V" [data: |]`)).toEqual(['pedidos']);
    expect(offered(`${DATA3}heat latency [data: |]`)).toEqual(['pedidos']);
    expect(offered(`${CHART}data |`)).toEqual(['pedidos']);
  });

  it('offers bodies, packet fields and endpoints', () => {
    expect(offered(`${DATA3}body otro |`)).toEqual([...BODY_FORMATS]);
    expect(offered(`${DATA3}body otro j|`)).toEqual(['json']);
    expect(offered(`${DATA3}body otro json [|`)).toEqual(['type', 'title']);
    expect(offered(`${DATA3}cliente -> api [body: |]`)).toEqual(['compra']);
    expect(offered(`${DATA3}api\n  endpoint crear POST /pedidos [body: |]`)).toEqual(['compra']);
    expect(offered(`${DATA3}packet x [body: |]`)).toEqual(['compra']);
    expect(offered(`${DATA3}packet x [|`)).toEqual(
      expect.arrayContaining(['icon', 'color', 'size', 'textColor', 'shape', 'trail', 'open', 'headers', 'body']),
    );
    expect(offered(`${DATA3}packet x [open: |]`)).toEqual([...PACKET_OPENS]);
    expect(offered(`${DATA3}packet pedido\n  token: "x" [|]`)).toEqual(['private']);
    expect(offered(`${DATA3}api\n  en|`)).toEqual(['endpoint']);
    expect(offered(`${DATA3}api\n  endpoint crear |`)).toEqual([...HTTP_METHODS]);
    expect(offered(`${DATA3}api\n  endpoint crear P|`)).toEqual(HTTP_METHODS.filter((method) => method.toLowerCase().includes('p')));
    expect(offered(`${DATA3}api\n  endpoint crear POST /pedidos [|]`)).toEqual(['status', 'body', 'note']);
    expect(step3('send pedido api -> |')).toEqual(expect.arrayContaining(['api', 'api.crear', 'base', 'cliente']));
    expect(step3('play latido on ap|')).toEqual(['api', 'api.crear']);
  });

  it('offers the new actions with their options and values', () => {
    expect(step3('|')).toEqual(['send', 'set', 'show', 'hide', 'count', 'write', 'camera', 'insert', 'update', 'delete', 'select', 'data']);
    expect(step3('camera |')).toEqual(expect.arrayContaining(['all', 'follow', 'api', 'api.crear', 'base']));
    expect(step3('camera follow |')).toEqual(['pedido']);
    expect(step3('write |')).toEqual(expect.arrayContaining(['api', 'ventas']));
    expect(step3('write api "Listo" [with: |]')).toEqual([...WRITE_WITHS]);
    expect(step3('write api "Listo" [on: |]')).toEqual([...WRITE_PARTS]);
    expect(step3('count api 0 -> 1 [with: |]')).toEqual([...COUNT_WITHS]);
    expect(step3('count api 0 -> 1 [|')).toEqual(['before', 'after', 'with', 'over', 'delay', 'ease']);
    expect(step3('camera api [|')).toEqual(['zoom', 'cut', 'over', 'delay', 'ease']);
    expect(step3('insert |')).toEqual(['pedidos']);
    expect(step3('update pedidos 1012 [|')).toEqual(['id', 'producto', 'estado', 'total', 'over', 'delay']);
    expect(step3('select pedidos [|')).toEqual(['id', 'producto', 'estado', 'total', 'over', 'delay']);
    expect(step3('data pedido "POST /cobros" [|')).toEqual(['id', 'token', 'over', 'delay']);
    expect(step3('data |')).toEqual(['pedido']);
    expect(step3('set api [|')).toEqual(expect.arrayContaining(['cpu', 'opacity', 'over', 'delay', 'ease']));
    expect(step3('set api [cp|')).toEqual(['cpu']);
    expect(step3('data pedido "x" [token: n|')).toBeUndefined();
  });

  it('offers where a datum of a scenario is seen, and its name after value', () => {
    const CASES = `${DATA3}scenario caida\n  data stock: 3, token: abc\n  step : Uno\n    send pedido cliente -> api\n      value |\nscenario bien\n  data total: 46\n`;
    const scenario = (line: string): string[] | undefined => offered(`${DATA3}scenario caida\n  ${line}`);
    expect(scenario('data stock: 3 [|')).toEqual(['on', 'travels']);
    expect(scenario('data stock: 3, total: 4 [tr|]')).toEqual(['travels']);
    expect(scenario('data stock: 3 [on: ap|]')).toEqual(['api', 'api.crear']);
    expect(scenario('data stock: 3 [travels: |]')).toEqual(['true']);
    expect(scenario('data |')).toBeUndefined();
    expect(offered(CASES)).toEqual(['stock', 'token']);
    expect(suggestedAt(CASES)?.items.map(({ help }) => help)).toEqual(['3', '•••']);
    expect(offered(CASES.replace('value |', 'value stock 2 [|'))).toEqual(['over', 'delay']);
    expect(offered(`${CASES.replace('value |', 'value stock 1')}on tap api\n  value |`)).toEqual(['stock', 'token', 'total']);
    expect(offered(`${CASES.replace('value |', 'value stock 1')}on tap api\n  va|`)).toEqual(['value']);
    expect(step3('value |')).toBeUndefined();
  });

  it('offers on tap, scenarios and traces', () => {
    expect(offered(`${DATA3}on tap api [|`)).toEqual(['hint']);
    expect(offered(`${DATA3}on tap api [hint: |]`)).toEqual([...TAP_HINTS]);
    expect(offered(`${DATA3}on tap api [hint: hand]\n  ca|`)?.[0]).toBe('camera');
    expect(offered(`${DATA3}scenario caida [|`)).toEqual(['expect']);
    expect(offered(`${DATA3}scenario caida [expect: |`)).toEqual(['200', '503']);
    expect(offered(`${DATA3}scenario caida\n  step : Uno\n    in|`)).toEqual(['insert']);
    expect(offered(`${DATA3}trace "GET /inicio" [|`)).toEqual(['limit']);
    expect(offered(`${DATA3}trace "GET /inicio"\n  cliente -> |`)).toEqual(expect.arrayContaining(['api', 'api.crear', 'base']));
    expect(offered(`${DATA3}trace "GET /inicio"\n  cliente -> ap|`)).toEqual(['api', 'api.crear']);
    expect(offered(`${DATA3}trace "GET /inicio"\n  cliente -> api\n    |`)).toEqual(['api -> base']);
  });

  it('offers heat, chart kinds, query keys and chart shapes', () => {
    expect(offered(`${DATA3}heat |`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${DATA3}heat latency [|`)).toEqual(['data', 'on', 'time', 'max']);
    expect(offered(`${DATA3}heat latency [data: pedidos, on: |]`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${DATA3}heat latency [data: pedidos, time: |]`)).toEqual(['id', 'producto', 'estado', 'total']);

    expect(offered('chart |')).toEqual([...CHART_KINDS, 'format 4']);
    expect(offered('chart | format 2')).toEqual(CHART_KINDS.filter((kind) => !NEW_CHART_KINDS.some((fresh) => fresh === kind)));
    expect(offered(`${CHART}data pedidos [|`)).toEqual(Object.keys(QUERY_FIELDS).map((key) => key));
    expect(offered(`${CHART}data pedidos [by: |`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${CHART}data pedidos [sum: |]`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${CHART}data pedidos [sort: |]`)).toEqual([...QUERY_SORTS]);
    expect(offered(`${DATA3}shape ventas chart "V" [|`)).toEqual(
      expect.arrayContaining(['chart', 'data', 'width', 'height']),
    );
    expect(offered(`${DATA3}shape ventas chart "V" [data: pedidos, |`)).toEqual(expect.arrayContaining(['by', 'sum', 'avg', 'count', 'split', 'steps', 'sort']));
    expect(offered(`${DATA3}shape ventas chart "V" [chart: |]`)).toEqual([...CHART_KINDS]);
    expect(offered(`${DATA3}shape ventas chart "V" [chart: stacked, data: pedidos, by: |]`)).toEqual(['id', 'producto', 'estado', 'total']);
    expect(offered(`${DATA3}shape ventas chart "V" [chart: stacked, data: pedidos, steps: [|]`)).toEqual(['id', 'producto', 'estado', 'total']);
  });

  it('offers sankey and topic lines and their attributes', () => {
    const sankey = `sankey right format 3
unit "$"
web "Web"
pagado "Pagado"
web -> pagado : 120
`;
    expect(offered(`sankey right format 3\nun|`)).toEqual(['unit']);
    expect(offered(`${sankey}dataset p "P"\n  columns id number\nda|`)).toEqual(['dataset', 'data', 'heat']);
    expect(offered(`${sankey}web "Web" [|`)).toEqual(['color']);
    expect(offered(`${sankey}web -> |`)).toEqual(['pagado']);
    expect(offered(`${sankey}web -> pa|`)).toEqual(['pagado']);
    const topic = `topic pedidos "Pedidos" format 3
partitions 3 [key: cliente]
event Ana "creado" [partition: 0, offset: 0]
group correo "Correo" [pace: 1500ms]
`;
    expect(offered('topic pedidos "Pedidos" format 3\npar|')).toEqual(['partitions']);
    expect(offered(`${topic}ev|`)).toEqual(['event']);
    expect(offered(`${topic}gro|`)).toEqual(['group']);
    expect(offered(`${topic}partitions 3 [|`)).toEqual(['key']);
    expect(offered(`${topic}event Ana "creado" [|`)).toEqual(['partition', 'offset']);
    expect(offered(`${topic}group correo "Correo" [|`)).toEqual(['pace', 'stop', 'back', 'committed']);
  });

  it('does not complete inside a raw body block', () => {
    const raw = `architecture right format 3
body x json """
{
  "id": 1
}
count ventas 0 -> 1000
"""
api "API"
`;
    const inside = raw.indexOf('count ventas');
    expect(suggestAt(raw, inside + 'count ventas 0 -> 1000'.length)).toBeUndefined();
    const json = raw.indexOf('{');
    expect(suggestAt(raw, json + 1)).toBeUndefined();
    expect(offered(`${raw}api "API" [fill: |]`)).toEqual(['teal', 'green', 'amber', 'red', 'gray', 'blue']);
  });
});
