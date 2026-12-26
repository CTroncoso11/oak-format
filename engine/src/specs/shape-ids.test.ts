import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { parseOak } from '../dsl/index.js';
import { serverTexts } from '../i18n/server.js';
import { checkDiagram } from '../read-diagram.js';

const issueOf = (text: string) => {
  const read = parseOak(text);
  expect(read.errors).toEqual([]);
  try {
    checkDiagram(read.data);
    return undefined;
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    return { error, locate: read.locate };
  }
};

describe('a shape with the id of an element of the diagram', () => {
  it.each([
    ['a box', 'a', 'flow format 3\na "A"\nshape a rect "S" @ 0,0\n', 3],
    ['an endpoint', 'crear', 'architecture format 3\napi "API"\n  endpoint crear GET /a\nshape crear rect "S" @ 0,0\n', 4],
  ])('is refused on its line with the words of the drawing: %s', (_name, id, text, line) => {
    const found = issueOf(text);
    expect(found).toBeDefined();
    const [issue] = found?.error.issues ?? [];
    expect(issue?.path).toEqual(['shapes', 0, 'id']);
    expect(issue?.message).toBe(serverTexts().render.shapeIdTaken(id));
    expect(found?.locate((issue?.path ?? []).filter((part) => typeof part !== 'symbol'))?.line).toBe(line);
  });

  it('takes a shape with a free id', () => {
    expect(issueOf('flow format 3\na "A"\nshape s rect "S" @ 0,0\n')).toBeUndefined();
  });
});
