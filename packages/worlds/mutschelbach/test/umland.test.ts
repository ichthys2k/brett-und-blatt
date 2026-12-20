import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { WELT_R, WELT_SEED } from '../src/spec';
import { ACHALM, buildUmland, echazDistance, kachelAt, traufZ, walkableTile } from '../src/umland';
import { seedNumber } from '../src/rng';

const seed = seedNumber(WELT_SEED);
const u = buildUmland(WELT_SEED, 700);

describe('Umland (Hexkacheln, #2101)', () => {
  it('nutzt nur Modelle des Manifests und ist deterministisch', () => {
    expect(u.teile.filter((p) => !hasKenneyModel(p)).map((p) => `${p.kit}/${p.model}`)).toEqual([]);
    const again = buildUmland(WELT_SEED, 700);
    expect(again.teile.length).toBe(u.teile.length);
    expect(again.teile[100]).toEqual(u.teile[100]);
  });

  it('lässt die Stadtfläche frei und bleibt im Radius', () => {
    for (const t of u.teile) {
      if (t.from === 'umland') expect(Math.hypot(t.pos[0], t.pos[2])).toBeLessThanOrEqual(700 + 1);
      expect(Math.abs(t.pos[0]) < 57 && Math.abs(t.pos[2]) < 57).toBe(false);
    }
  });

  it('setzt Achalm als Berg, die Echaz als Wasser mit Brücke und sperrt Hügel', () => {
    expect(kachelAt(seed, ACHALM.x, ACHALM.z).typ).toBe('stone-mountain');
    expect(kachelAt(seed, 300, 316).typ).toBe('water');
    expect(['water', 'bridge']).toContain(kachelAt(seed, 0, 285).typ);
    expect(kachelAt(seed, 0, 285).typ === 'bridge' || echazDistance(0, 285) > 22).toBe(true);
    expect(walkableTile(seed, 0, 120)).toBe(true);
    expect(walkableTile(seed, ACHALM.x, ACHALM.z)).toBe(false);
    expect(kachelAt(seed, 0, traufZ(0) + 200).typ).toBe('stone-mountain');
  });

  it('hat viele Bäume, aber begrenzte Teilzahl je Radius', () => {
    expect(u.baeume).toBeGreaterThan(200);
    expect(buildUmland(WELT_SEED, WELT_R).teile.length).toBeLessThan(60000);
  });
});
