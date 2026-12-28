import { describe, expect, it } from 'vitest';
import { schleifen } from '../src/ui/useSchlittenKlang';

const stand = { aktiv: true, wartet: 0, kmh: 80, luft: false };

describe('Klänge beim Schlittenrennen', () => {
  it('lässt Kufen nur beim Fahren am Boden laufen', () => {
    expect(schleifen(stand, false)['schlitten-kufen']).toBeGreaterThan(0);
    expect(schleifen({ ...stand, luft: true }, false)['schlitten-kufen']).toBe(0);
    expect(schleifen({ ...stand, wartet: 2 }, false)['schlitten-kufen']).toBe(0);
    expect(schleifen({ ...stand, aktiv: false }, false)['schlitten-kufen']).toBe(0);
  });

  it('bringt den Fahrtwind erst bei Tempo und die Gondel nur in der Gondel', () => {
    expect(schleifen({ ...stand, kmh: 20 }, false)['schlitten-wind']).toBe(0);
    expect(schleifen(stand, false)['schlitten-wind']).toBe(1);
    expect(schleifen(stand, false)['schlitten-gondel']).toBe(0);
    expect(schleifen({ ...stand, aktiv: false }, true)['schlitten-gondel']).toBeGreaterThan(0);
  });
});
