import { mount, parse, render, stringify, validate, type OakTheme } from 'oak-format';
import { SAMPLES } from './samples.ts';

function get<E extends HTMLElement>(id: string, kind: new () => E): E {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`#${id} is missing.`);
  return found;
}

const area = get('text', HTMLTextAreaElement);
const place = get('diagram', HTMLElement);
const list = get('problems', HTMLUListElement);
const sample = get('sample', HTMLSelectElement);
const theme = get('theme', HTMLSelectElement);
const move = get('move', HTMLButtonElement);

const THEMES: readonly OakTheme[] = ['light', 'dark', 'print'];
const themeNow = (): OakTheme => THEMES.find((name) => name === theme.value) ?? 'light';
const isMoving = (): boolean => move.getAttribute('aria-pressed') === 'true';
const options = () => ({ theme: themeNow(), background: 'solid', animated: isMoving() }) as const;

sample.append(...Object.keys(SAMPLES).map((name) => new Option(name)));
area.value = SAMPLES[sample.value] ?? '';
let viewer = mount(place, area.value, options());

function goTo(line: number, column: number): void {
  const at = area.value.split('\n').slice(0, line - 1).reduce((sum, row) => sum + row.length + 1, 0) + column - 1;
  area.focus();
  area.setSelectionRange(at, at);
}

async function listProblems(): Promise<void> {
  const text = area.value;
  const problems = await validate(text);
  if (text !== area.value) return;
  list.replaceChildren(
    ...problems.map(({ line, column, message }) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${line}:${column}  ${message}`;
      button.addEventListener('click', () => goTo(line, column));
      item.append(button);
      return item;
    }),
  );
}

function redraw(): void {
  void viewer.update(area.value);
  void listProblems();
}

function restart(): void {
  viewer.destroy();
  viewer = mount(place, area.value, options());
}

area.addEventListener('input', redraw);
theme.addEventListener('change', restart);
sample.addEventListener('change', () => {
  area.value = SAMPLES[sample.value] ?? '';
  restart();
  void listProblems();
});

move.addEventListener('click', () => {
  move.setAttribute('aria-pressed', String(!isMoving()));
  if (isMoving()) viewer.play();
  else viewer.stop();
});

get('tidy', HTMLButtonElement).addEventListener('click', () => {
  const { data, errors } = parse(area.value);
  if (errors.length > 0) return goTo(errors[0]?.line ?? 1, errors[0]?.column ?? 1);
  area.value = stringify(data);
  redraw();
});

get('save', HTMLButtonElement).addEventListener('click', async () => {
  const drawn = await render(area.value, options()).catch(() => undefined);
  if (!drawn) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([drawn.svg], { type: 'image/svg+xml' }));
  link.download = 'diagram.svg';
  link.click();
  URL.revokeObjectURL(link.href);
});
