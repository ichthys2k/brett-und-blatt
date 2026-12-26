import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BRUECKEN } from '../src/brueckenOrte';
import { WELT_R, WELT_SEED } from '../src/spec';
import { altesRelief, buildRelief } from '../src/relief';
import { bodenAt, buildUmland } from '../src/umland';
import { seedNumber } from '../src/rng';

const seed = seedNumber(WELT_SEED);
const u = buildUmland(WELT_SEED, 700);

describe('Umland (Bäume und Brücke auf dem Gelände)', () => {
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

  it('setzt Bäume auf den Boden des Reliefs und die Brücke über die Echaz', () => {
    const relief = buildRelief(WELT_SEED);
    const baeume = u.teile.filter((p) => p.from === 'wald');
    expect(baeume.length).toBeGreaterThan(200);
    // Die Bäume stehen hier noch auf dem alten Boden (Kennungen); `grund.ts` setzt sie auf den heutigen.
    for (const t of baeume) expect(t.pos[1]).toBeCloseTo(altesRelief(WELT_SEED).y(t.pos[0], t.pos[2]), 6);
    const bruecke = u.teile.filter((p) => p.model === 'planks');
    expect(bruecke.length).toBeGreaterThan(0);
    // Jede Bohle gehört zu einer der Brücken über Echaz und Neckar.
    for (const b of bruecke) expect(BRUECKEN.some((o) => Math.hypot(b.pos[0] - o.x, b.pos[2] - o.z) <= o.mitteHalb + 7)).toBe(true);
  });

  it('unterscheidet Wiese, Acker, Sand und Fels', () => {
    expect(bodenAt(seed, 0, 120, 0, 0.02)).not.toBe('fels');
    expect(bodenAt(seed, 0, 0, 5, 0.9)).toBe('fels');
    expect(bodenAt(seed, 0, 0, -1, 0.05)).toBe('sand');
  });

  it('hat viele Bäume, aber begrenzte Teilzahl je Radius', () => {
    expect(u.baeume).toBeGreaterThan(200);
    expect(buildUmland(WELT_SEED, WELT_R).teile.length).toBeLessThan(60000);
  });
});
