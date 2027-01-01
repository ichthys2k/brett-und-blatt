/** Neue Stadt (`stadt=neu`): In der gemeinsamen Stadt schickt das Gerät keine Handgriffe an den Boden der Stadt. */
import { describe, expect, it } from 'vitest';
import { cityStroke } from '../src/stadtSperre';

describe('Handgriffe in der neuen Stadt', () => {
  it('hält Graben, Schütten, Stationen und Aufträge in der Stadt zurück, draußen nicht', () => {
    expect(cityStroke({ k: 'dig', aim: [7000, -6400], feet: [13000, -8000] })).toBe(true);
    expect(cityStroke({ k: 'dump', what: 1, aim: null, feet: [7000, -6400] })).toBe(true);
    expect(cityStroke({ k: 'put', station: 'bench', i: 35, j: -32, turn: 0 })).toBe(true);
    expect(cityStroke({ k: 'order', shape: { kind: 'flat', step: 0, a: { i: 50, j: -40 }, b: { i: 62, j: -40 } } })).toBe(true);
    expect(cityStroke({ k: 'dig', aim: [20000, -8000], feet: [20000, -8200] })).toBe(false);
    expect(cityStroke({ k: 'craft', id: 'x', feet: [7000, -6400] })).toBe(false);
  });
});
