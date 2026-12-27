import { playTexts } from '@engine/i18n/play';
import { HIDDEN, isPrivateName } from '@engine/model/data/private';
import type { PlayableCase } from '@engine/player/programs';
import { caseTitle, statusOf, verdictOf } from '@engine/player/words';
import type { Host } from '../part.ts';
import type { Playable, Scenery } from '../protocol.ts';
import { speaking } from '../speaking.ts';
import type { Director } from './director.ts';

const ICONS = {
  good: 'M3 8.5l3.2 3.2L13 4.5',
  bad: 'M4 4l8 8M12 4l-8 8',
  play: 'M5 3l8 5-8 5z',
  pause: 'M5 3v10M11 3v10',
  back: 'M3 8a5 5 0 1 0 1.5-3.5M3 2.5v3h3',
} as const;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (name) made.className = `oak-play-${name}`;
  made.append(...children);
  return made;
}

function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `oak-play-${name}`);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

function button(onPress: () => void, name = '', ...children: (Node | string)[]): HTMLButtonElement {
  const made = make('button', name, ...children);
  made.type = 'button';
  made.addEventListener('click', onPress);
  return made;
}

interface Choice {
  scenario: PlayableCase;
  tab: HTMLButtonElement;
  option: HTMLOptionElement;
}

/** The controls under a drawing: its scenarios, what plays, and the moment of its heat map. */
export class Bar {
  private readonly box = make('div');
  private readonly inside = make('div', 'in');
  private readonly cases = make('div', 'row');
  private readonly select = make('select');
  private readonly nothing = make('option');
  private readonly all = button(() => (this.director.state.isAll ? this.director.stopAll() : this.director.playAll()));
  private readonly controls = make('div', 'row');
  private readonly toggle = button(() => this.playOrPause());
  private readonly reset = button(() => this.director.reset());
  private readonly status = make('div', 'status');
  private readonly data = make('div', 'data');
  private readonly line = make('label', 'moment');
  private readonly column = make('span');
  private readonly range = make('input');
  private readonly moment = make('output');
  private choices: Choice[] = [];
  private names: readonly string[] = [];
  /** What the controls were made for, and what they say. */
  private made = '';
  private painted = '';

  constructor(
    private readonly host: Host,
    private readonly director: Director,
  ) {
    this.box.className = 'oak-play';
    this.box.hidden = true;
    this.cases.setAttribute('role', 'group');
    this.status.setAttribute('role', 'status');
    this.select.addEventListener('change', () => (this.select.value === '' ? this.director.reset() : this.director.playScenario(this.select.value)));
    Object.assign(this.range, { type: 'range', min: '0', step: '1' });
    this.range.addEventListener('input', () => {
      this.sayMoment();
      this.director.pick(this.range.valueAsNumber);
    });
    this.controls.append(this.toggle, this.reset, this.status);
    this.line.append(this.column, this.range, this.moment);
    this.inside.append(this.line, this.cases, this.controls, this.data);
    this.box.append(this.inside);
    host.frame.after(this.box);
    director.subscribe(() => this.paint());
  }

  shown(play: Playable | undefined, scenery: Scenery): void {
    this.box.hidden = !play;
    if (!play) return;
    const key = JSON.stringify(play);
    if (key !== this.made) this.fill(play);
    this.made = key;
    if (this.names.length > 0) {
      this.range.value = String(scenery.moment ?? this.names.length - 1);
      this.sayMoment();
    }
    this.paint();
  }

  destroy(): void {
    this.box.remove();
  }

  private playOrPause(): void {
    const { playback } = this.director.state;
    if (playback?.playing) playback.pause();
    else playback?.play();
    this.paint();
  }

  private texts(): ReturnType<typeof playTexts> {
    return speaking(this.host.lang, playTexts);
  }

  private fill({ scenarios, moments }: Playable): void {
    const { stage } = this.texts();
    this.choices = scenarios.map((scenario) => {
      const option = make('option');
      option.value = scenario.id;
      return { scenario, option, tab: button(() => this.director.playScenario(scenario.id), 'tab') };
    });
    this.nothing.value = '';
    this.nothing.textContent = stage.pickCase;
    this.select.setAttribute('aria-label', stage.pickCase);
    this.select.replaceChildren(this.nothing, ...this.choices.map(({ option }) => option));
    this.cases.setAttribute('aria-label', stage.cases);
    this.cases.replaceChildren(this.select, ...this.choices.map(({ tab }) => tab), ...(scenarios.length > 1 ? [this.all] : []));
    this.cases.hidden = scenarios.length === 0;
    this.names = moments?.names ?? [];
    this.line.hidden = !moments;
    if (moments) {
      this.column.textContent = stage.moment(moments.column);
      this.range.max = String(moments.names.length - 1);
    }
    this.painted = '';
  }

  private sayMoment(): void {
    const name = this.names[this.range.valueAsNumber] ?? '';
    this.moment.textContent = name;
    this.range.setAttribute('aria-valuetext', name);
  }

  private paint(): void {
    const { state, scenarios, hasTaps, drives } = this.director;
    if (!drives) {
      this.controls.hidden = this.data.hidden = true;
      return;
    }
    const { showing, playback, isAll, results } = state;
    const isPlaying = playback?.playing === true;
    const status = speaking(this.host.lang, () => statusOf(state, scenarios, hasTaps));
    const key = JSON.stringify([showing, isPlaying, playback === undefined, isAll, [...results], status]);
    if (key === this.painted) return;
    this.painted = key;
    const { stage, play, pause } = this.texts();
    const chosen = showing.kind === 'case' ? showing.id : undefined;
    for (const { scenario, tab, option } of this.choices) {
      const verdict = speaking(this.host.lang, () => verdictOf(scenario, results.get(scenario.id)));
      const title = caseTitle(scenario);
      tab.setAttribute('aria-pressed', String(scenario.id === chosen));
      tab.title = verdict?.mark ?? '';
      tab.setAttribute('aria-label', verdict ? `${title}. ${verdict.mark}` : title);
      tab.replaceChildren(...(verdict ? [icon(verdict.isGood ? 'good' : 'bad')] : []), title);
      option.textContent = `${verdict ? (verdict.isGood ? '✓ ' : '✗ ') : ''}${title}`;
    }
    this.select.value = chosen ?? '';
    this.all.replaceChildren(icon(isAll ? 'pause' : 'play'), isAll ? stage.stopAll : stage.all);
    // The animation of the file has its own button, over the drawing.
    const isAsked = showing.kind === 'case' || showing.kind === 'tap';
    this.toggle.hidden = !isAsked || isAll;
    this.toggle.replaceChildren(icon(isPlaying ? 'pause' : 'play'), isPlaying ? pause : play);
    this.reset.hidden = !isAsked;
    this.reset.replaceChildren(icon('back'), stage.reset);
    const scenario = scenarios.find(({ id }) => id === chosen);
    const verdict = scenario && !isPlaying && !isAll ? speaking(this.host.lang, () => verdictOf(scenario, results.get(scenario.id))) : undefined;
    this.status.replaceChildren(...(verdict ? [icon(verdict.isGood ? 'good' : 'bad')] : []), status);
    this.controls.hidden = this.toggle.hidden && this.reset.hidden && status === '';
    const data = scenario?.data;
    this.data.hidden = !data;
    this.data.textContent = data ? `${stage.data} ${Object.entries(data).map(([name, value]) => `${name}: ${isPrivateName(name) ? HIDDEN : String(value)}`).join(' · ')}` : '';
  }
}
