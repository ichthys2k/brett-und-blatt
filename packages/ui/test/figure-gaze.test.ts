import { describe, expect, it } from 'vitest';
import { gazeOffset } from '../src';

describe('Blick der Spielfigur (#1585)', () => {
  it('klemmt auf -1…1 und skaliert', () => {
    expect(gazeOffset({ x: 1, y: -1 }, 3)).toEqual({ x: 3, y: -3 });
    expect(gazeOffset({ x: 0.5, y: 5 }, 2)).toEqual({ x: 1, y: 2 });
    expect(gazeOffset({ x: -9, y: 0 }, 2)).toEqual({ x: -2, y: 0 });
  });
  it('ist NaN-sicher', () => {
    expect(gazeOffset({ x: NaN, y: Infinity }, 3)).toEqual({ x: 0, y: 0 });
    expect(gazeOffset(undefined, 3)).toEqual({ x: 0, y: 0 });
    expect(gazeOffset({ x: 1, y: 1 }, NaN)).toEqual({ x: 0, y: 0 });
  });
});
