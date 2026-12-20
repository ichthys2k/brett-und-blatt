import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BACKDROPS } from '../src/kulissen';
import { CAR_PATH_INNER, CAR_PATH_OUTER, TRAIN_PATH, WUNDERLAND_STATIC, loopPath, wunderlandRefs } from '../src/kulissen/wunderland/layout';

describe('Miniatur-Wunderland', () => {
  it('ist registriert, hat keine Punktlichter und keine VR-Fassung', () => {
    const b = BACKDROPS.wunderland!;
    expect(b.budget.pointLights).toBe(0);
    expect(b.vrMaxRadius).toBeUndefined();
  });

  it('nutzt nur Modelle, die im Kenney-Manifest stehen', () => {
    const missing = wunderlandRefs().filter((r) => !hasKenneyModel(r));
    expect(missing).toEqual([]);
  });

  it('hält die Mitte frei von Bäumen und Gebäuden (nur Platzkacheln)', () => {
    const inside = WUNDERLAND_STATIC.filter((p) => Math.max(Math.abs(p.pos[0]), Math.abs(p.pos[2])) < 4);
    expect(inside.every((p) => p.model === 'tile-low')).toBe(true);
  });

  it('Wege sind geschlossen und stetig', () => {
    for (const path of [TRAIN_PATH, CAR_PATH_INNER, CAR_PATH_OUTER, loopPath(3, 1)]) {
      const a = path.at(0);
      const b = path.at(path.length);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
      let prev = path.at(0);
      for (let s = 0.05; s <= path.length; s += 0.05) {
        const p = path.at(s);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.06);
        prev = p;
      }
    }
  });

  it('Zug fährt im Uhrzeigersinn: rechts abwärts (+z) mit Blick nach +z', () => {
    const p = TRAIN_PATH.at(1);
    expect(p.x).toBeCloseTo(8);
    expect(Math.sin(p.heading)).toBeCloseTo(0);
    expect(Math.cos(p.heading)).toBeCloseTo(1);
  });
});
