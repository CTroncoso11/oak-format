import { describe, expect, it } from 'vitest';
import { closeOpenEnds } from './open-ends.js';

const F3 = 'flow format 3\n';

describe('what a person leaves open', () => {
  it.each([
    ['a "Hola', 'a "Hola"'],
    ['a "Hola [tech: react]', 'a "Hola" [tech: react]'],
    ['a [title: "x', 'a [title: "x"]'],
    ['a [title: "x, tech: react]', 'a [title: "x", tech: react]'],
    ['a "A" [tech: react', 'a "A" [tech: react]'],
    ['a "A" [tech: react @ 10,20', 'a "A" [tech: react] @ 10,20'],
    ['a "A" [class: [x, y', 'a "A" [class: [x, y]]'],
    ['color x #ff0000"', 'color x "#ff0000"'],
    ['color x #ff000080"', 'color x "#ff000080"'],
    ['a "A" [fill: #f008", stroke: red]', 'a "A" [fill: "#f008", stroke: red]'],
    ['a "A" [fill: #ff0000", stroke: red]', 'a "A" [fill: "#ff0000", stroke: red]'],
    ['body x json """\n{\n  "a": 1\n}\nb "B"', 'body x json """\n{\n  "a": 1\n}\n"""\nb "B"'],
    ['body x text """\nhola\n\nb "B"', 'body x text """\nhola\n"""\n\nb "B"'],
  ])('closes %j', (text, closed) => {
    expect(closeOpenEnds(F3 + text).text).toBe(F3 + closed);
  });

  it.each(['color x #ff0000', 'a "A" [fill: #f00, stroke: #00ff00]', 'a "A" # una "nota', 'a -> b : 50% [de todo', 'a "#ff0000"', 'a ]', 'body x text """\na "\n[\n"""\nb "B"'])('leaves %j as it is', (text) => {
    expect(closeOpenEnds(F3 + text)).toMatchObject({ text: F3 + text, open: [] });
  });

  it('knows the place in the own text of each letter that it reads', () => {
    const { text, ownPlace } = closeOpenEnds(`${F3}body x json """\n{ }\ncolor c #ff0000\nb "B`);
    const lines = text.split('\n');
    const own = (word: string): { line: number; col: number } => {
      const line = lines.findIndex((raw) => raw.includes(word));
      return ownPlace(line, lines[line]?.indexOf(word) ?? 0);
    };
    expect(own('#ff0000')).toEqual({ line: 3, col: 8 });
    expect(own('b "B')).toEqual({ line: 4, col: 0 });
  });
});
