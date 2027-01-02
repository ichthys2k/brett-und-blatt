import { describe, expect, it } from 'vitest';
import { istBaum, walddichteAus } from '../src/walddichte';

describe('walddichte', () => {
  const reihe = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i % 5, z: Math.floor(i / 5) }));

  it('freie Wiese ist kein Wald, ein dichter Bestand ganz', () => {
    const dichte = walddichteAus([{ orte: reihe(30), je: 1 }]);
    expect(dichte(2, 2)).toBe(1);
    expect(dichte(200, 200)).toBe(0);
  });

  it('einzelne Bäume zählen nicht, ausgedünnte Raster zählen mehrfach', () => {
    expect(walddichteAus([{ orte: reihe(4), je: 1 }])(2, 2)).toBe(0);
    expect(walddichteAus([{ orte: reihe(6), je: 4 }])(2, 2)).toBe(1);
  });

  it('erkennt Baummodelle', () => {
    expect([istBaum('tree_tall'), istBaum('stump_old'), istBaum('plant_bush')]).toEqual([true, false, false]);
  });
});
