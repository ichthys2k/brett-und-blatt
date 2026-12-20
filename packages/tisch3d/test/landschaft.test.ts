import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BACKDROPS } from '../src/kulissen';
import { LANDSCHAFT, LAND_FREE, LAND_PLATE, TERRAIN, landschaftRefs, levelTop, tileFor } from '../src/kulissen/landschaft/gelaende';

describe('Miniatur-Landschaft', () => {
  it('ist registriert und braucht keine Lichter', () => {
    expect(BACKDROPS.landschaft?.budget.pointLights).toBe(0);
  });

  it('nutzt nur Modelle aus dem Kenney-Manifest', () => {
    expect(landschaftRefs().filter((r) => !hasKenneyModel(r))).toEqual([]);
  });

  it('bleibt rund um das Spielfeld eben und liegt auf der runden Tischplatte', () => {
    for (const c of TERRAIN.cells) {
      const r = Math.hypot(c.x, c.z);
      expect(r).toBeLessThanOrEqual(LAND_PLATE);
      if (r < LAND_FREE) expect(c.n).toBe(0);
    }
  });

  it('hat echte Höhenunterschiede: Berge, Ebene und ein tieferes Flussbett', () => {
    const levels = TERRAIN.cells.map((c) => c.n);
    expect(Math.max(...levels)).toBeGreaterThanOrEqual(5);
    expect(Math.min(...levels)).toBe(-1);
    expect(levelTop(Math.max(...levels)) - levelTop(0)).toBeGreaterThanOrEqual(5);
  });

  it('Straße ist eben, Fluss liegt tiefer, eine Brücke verbindet beide', () => {
    for (const c of TERRAIN.cells) {
      const k = `${c.i},${c.j}`;
      if (TERRAIN.road.has(k) && !TERRAIN.river.has(k)) expect(c.n).toBe(0);
      if (TERRAIN.river.has(k)) expect(c.n).toBe(-1);
    }
    expect(TERRAIN.bridge).not.toBeNull();
  });

  it('enthält keine Fahrzeuge', () => {
    expect(LANDSCHAFT.some((p) => p.kit === 'car-kit' || p.kit === 'train-kit')).toBe(false);
  });

  it('wählt Kacheln nach den Wegen', () => {
    expect(tileFor(new Set([0, 180])).shape).toBe('straight');
    expect(tileFor(new Set([0, 90])).shape).toBe('bend');
    expect(tileFor(new Set([0, 90, 270])).shape).toBe('split');
    expect(tileFor(new Set([90])).shape).toBe('end');
  });
});

describe('Hänge', () => {
  it('Nachbarzellen unterscheiden sich höchstens um eine Kachel (außer Flussufer zur Straße)', () => {
    for (const c of TERRAIN.cells) {
      for (const [di, dj] of [[1, 0], [0, 1]] as const) {
        const nb = TERRAIN.byKey.get(`${c.i + di},${c.j + dj}`);
        if (nb) expect(Math.abs(c.n - nb.n)).toBeLessThanOrEqual(1);
      }
    }
  });
});
