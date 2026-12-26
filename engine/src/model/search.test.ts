import { describe, expect, it } from 'vitest';
import { matchesSearch, stripMarks } from './search.js';

describe('search matcher', () => {
  it('strips accents and matches tokens ignoring case and order', () => {
    expect(stripMarks('Decisión')).toBe('Decision');
    expect(matchesSearch('Decisión de flujo', 'decision')).toBe(true);
    expect(matchesSearch('Base de datos', 'datos base')).toBe(true);
    expect(matchesSearch('Base de datos', 'base zzz')).toBe(false);
  });

  it('matches everything with an empty query', () => {
    expect(matchesSearch('Cualquier texto', '   ')).toBe(true);
  });
});
