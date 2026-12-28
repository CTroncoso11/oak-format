import { describe, expect, it } from 'vitest';
import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { ACTIONS_MAX, ACTION_LEVELS_MAX, FRAMES_MAX, ICON_BYTES_MAX } from '../limits.js';
import { actionListProblems, countActions, iconProblems, isEase, motionProblems, packetProblems, pageTransitionProblem, stepsProblems } from './rules.js';

const PULSE = { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 50, scale: 1.1, ease: 'out' }, { at: 100, scale: 1 }] };
const frames = (...list: object[]): object => ({ durationMs: 600, frames: list });
const placesOf = (problems: { path: (string | number)[] }[]): string[] => problems.map(({ path }) => path.join('.'));

describe('an animation', () => {
  it('takes what can move, with the curve of each point', () => {
    expect(motionProblems('latido', PULSE)).toEqual([]);
    const all = {
      at: 12.5, ease: [0.2, 0.9, 0.3, 1.2], scale: 4, rotate: -90, x: 3, y: -3, opacity: 0, fill: 'marca', stroke: '#112233', textColor: 'red', color: 'teal', weight: 'thick',
      shadowColor: 'marca', shadowX: -64, shadowY: 64, shadowBlur: 0, shadowOpacity: 1, radius: 64, blur: 12, glow: 24,
    };
    expect(motionProblems('todo', frames(all))).toEqual([]);
    expect(motionProblems('efectos', { durationMs: 600, frames: [], burst: 9, burstColor: 'red', burstFigure: 'star', ripple: 5, shine: true })).toEqual([]);
  });

  it.each([
    ['a', { durationMs: 600, frames: [], burst: 9, burstColor: 'not a color' }, 'burstColor'],
    ['a', { durationMs: 600, frames: [], burst: 9, burstFigure: 'diamond' }, 'burstFigure'],
    ['a', { durationMs: 600, frames: [], ripple: 0 }, 'ripple'],
    ['a', { durationMs: 600, frames: [], ripple: 6 }, 'ripple'],
    ['a', { durationMs: 600, frames: [], shine: 'yes' }, 'shine'],
    ['a', frames({ at: 0, blur: 13 }), 'frames.0.blur'],
    ['a', frames({ at: 0, glow: 25 }), 'frames.0.glow'],
  ])('%s refuses %j in %s', (name, value, path) => {
    expect(placesOf(motionProblems(name, value))).toEqual([path]);
  });

  it.each([
    ['dot', PULSE, '', sceneTexts().builtInMotion('dot')],
    ['Latido', PULSE, '', lookTexts().badName('Latido')],
    ['a', null, '', sceneTexts().notObject('motion')],
    ['a', { ...PULSE, durationMs: 99 }, 'durationMs', sceneTexts().motionTime('100ms', '60s')],
    ['a', { ...PULSE, durationMs: 600.5 }, 'durationMs', sceneTexts().motionTime('100ms', '60s')],
    ['a', { durationMs: 600 }, 'frames', sceneTexts().frames(FRAMES_MAX)],
    ['a', frames(), 'frames', sceneTexts().frames(FRAMES_MAX)],
    ['a', { ...PULSE, frames: Array.from({ length: FRAMES_MAX + 1 }, (_, i) => ({ at: i })) }, 'frames', sceneTexts().frames(FRAMES_MAX)],
    ['a', { ...PULSE, loop: true }, 'loop', sceneTexts().unknownKey('loop', '')],
    ['a', frames({ at: 101 }), 'frames.0.at', sceneTexts().frameAt],
    ['a', frames({ at: 50 }, { at: 50 }), 'frames.1.at', sceneTexts().frameOrder],
    ['a', frames({ at: 0, ease: 'bounce' }), 'frames.0.ease', sceneTexts().ease('linear, in, out, smooth, back')],
    ['a', frames({ at: 0, scale: 5 }), 'frames.0.scale', lookTexts().between('scale', 0, 4)],
    ['a', frames({ at: 0, fill: true }), 'frames.0.fill', lookTexts().paint],
    ['a', frames({ at: 0, shadow: 'deep' }), 'frames.0.shadow', sceneTexts().onlyInSet('shadow')],
    ['a', frames({ at: 0, fontSize: 20 }), 'frames.0.fontSize', sceneTexts().notAnimated('fontSize', '')],
  ])('%s refuses %j in %s', (name, value, path, message) => {
    expect(motionProblems(name, value).map((found) => ({ path: found.path.join('.'), message: found.message }))).toEqual([{ path, message }]);
  });

  it.each([[[0, -2, 1, 3], true], [[-0.1, 0, 1, 1], false], [[0, 0, 1.1, 1], false], [[0, 3.1, 1, 1], false], [[0, 0, 1], false], ['back', true], ['ease', false]])('the curve %j is %s', (ease, taken) => {
    expect(isEase(ease)).toBe(taken);
  });
});

describe('packets and own icons', () => {
  it('takes each option in its range', () => {
    expect(packetProblems('pedido', { label: 'Pedido', icon: 'own:caja', color: 'amber', size: 20, textColor: 'marca', shape: 'hexagon', trail: true })).toEqual([]);
    expect(packetProblems('pedido', {})).toEqual([]);
    expect(placesOf(packetProblems('pedido', { size: 5, shape: 'star', trail: 1, label: '', color: 'url(x)', weight: 3 }))).toEqual(['size', 'shape', 'trail', 'label', 'color', 'weight']);
  });

  it('asks an icon for the text of an svg and not for more than its limit', () => {
    expect(iconProblems('caja', '<svg viewBox="0 0 1 1"/>')).toEqual([]);
    expect(iconProblems('caja', 'caja')).toEqual([{ path: [], message: sceneTexts().iconText }]);
    expect(iconProblems('caja', `<svg>${'ñ'.repeat(ICON_BYTES_MAX / 2)}</svg>`)).toEqual([{ path: [], message: sceneTexts().iconTooBig(32) }]);
    expect(iconProblems('Caja', '<svg/>')).toEqual([{ path: [], message: lookTexts().badName('Caja') }]);
  });
});

describe('actions', () => {
  const set = (more: object = {}): object => ({ do: 'set', on: 'a', look: { fill: 'red' }, ...more });

  it('takes every kind with its options, one inside another', () => {
    const actions = [
      {
        do: 'send', packet: 'pedido', path: ['app', 'api', 'db'], count: 3, everyMs: 100, overMs: 1000, delayMs: 0, ease: 'linear',
        then: [{ do: 'play', motion: 'latido', on: { from: 'app', to: 'api' }, times: 2, overMs: 300, then: [set({ look: { shadow: 'deep', dash: [4, 2], line: 'dotted', fillTo: 'marca', x: 4 }, ease: [0, 0, 1, 1] })] }],
      },
      { do: 'show', on: ['a', { from: 'a', to: 'b' }], with: 'draw', overMs: 0 },
      { do: 'hide', on: ['a'], with: 'slide-left' },
      { do: 'run', effect: 'alerta', on: { from: 'a', to: 'b' } },
      { do: 'show', on: ['a'], with: 'caida' },
    ];
    expect(actionListProblems(actions)).toEqual([]);
    expect(countActions(actions)).toBe(7);
  });

  it.each([
    [{ do: 'jump' }, '0.do'],
    [{ do: 'constructor' }, '0.do'],
    ['a', '0'],
    [{ do: 'send', packet: 'p', path: ['a'] }, '0.path'],
    [{ do: 'send', packet: 'p', path: Array.from({ length: 14 }, (_, i) => `n${i}`) }, '0.path'],
    [{ do: 'send', path: ['a', 'b'] }, '0.packet'],
    [{ do: 'send', packet: 'p', path: ['a', 'b'], times: 2 }, '0.times'],
    [{ do: 'play', motion: 'm', on: 'a', ease: 'in' }, '0.ease'],
    [{ do: 'play', motion: 'dot', on: 'a' }, '0.motion'],
    [{ do: 'play', motion: 'm', on: ['a'] }, '0.on'],
    [set({ look: ['fill'] }), '0.look'],
    [set({ look: { route: 'curved' } }), '0.look.route'],
    [set({ look: { opacity: 2 } }), '0.look.opacity'],
    [set({ overMs: 60_001 }), '0.overMs'],
    [set({ then: 'x' }), '0.then'],
    [set({ then: [set(), { do: 'show', on: [] }] }), '0.then.1.on'],
    [{ do: 'hide', on: ['a'], with: 'Spin!' }, '0.with'],
    [{ do: 'run', effect: 'alerta' }, '0.on'],
    [{ do: 'run', effect: 'Alerta!', on: 'a' }, '0.effect'],
    [{ do: 'run', effect: 'alerta', on: ['a'] }, '0.on'],
  ])('refuses %j in %s', (action, path) => {
    expect(placesOf(actionListProblems([action]))).toEqual([path]);
  });

  it('has a limit of levels and one of actions in the whole diagram', () => {
    const deep = (levels: number): object => (levels === 1 ? set() : set({ then: [deep(levels - 1)] }));
    expect(actionListProblems([deep(ACTION_LEVELS_MAX)])).toEqual([]);
    expect(actionListProblems([deep(ACTION_LEVELS_MAX + 1)]).map(({ message }) => message)).toEqual([sceneTexts().tooDeep(ACTION_LEVELS_MAX)]);
    const step = { actions: Array.from({ length: ACTIONS_MAX / 2 }, () => set()) };
    expect(stepsProblems([step, step])).toEqual([]);
    expect(stepsProblems([step, {}, step, { actions: [set()] }])).toEqual([{ path: [3, 'actions', 0], message: sceneTexts().tooManyActions(ACTIONS_MAX) }]);
  });

  it('takes a transition between pages by its name or by a transition of the file', () => {
    expect(pageTransitionProblem(undefined)).toBeUndefined();
    expect(pageTransitionProblem('fade')).toBeUndefined();
    expect(pageTransitionProblem('slide')).toBeUndefined();
    expect(pageTransitionProblem('zoom')).toBeUndefined();
    expect(pageTransitionProblem('caida')).toBeUndefined();
    expect(pageTransitionProblem('Bad!')).toBe(sceneTexts().pageTransition('fade, slide, zoom'));
  });
});
