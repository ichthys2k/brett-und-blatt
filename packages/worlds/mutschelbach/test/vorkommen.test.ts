import { CELL_M, HEIGHT_MIN, UNITS_PER_WARE, firmMaterial, toCm } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { HOME_STRATA } from '../src/abbau';
import { SHARED_MINES } from '../src/abbauberge';
import { bauSperren } from '../src/bausperren';
import { digPlace } from '../src/graben';
import { STADT_R } from '../src/spec';
import { VORKOMMEN, bodenschatzAn, inWueste, vorkommenRadius } from '../src/vorkommen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const place = digPlace(welt);
const bands = (x: number, z: number) => {
  const [i, j] = [Math.round(x / CELL_M), Math.round(z / CELL_M)];
  const ground = toCm(welt.relief.y(i * CELL_M, j * CELL_M));
  return { ground, bands: HOME_STRATA.bands(i, j, ground) };
};

describe('Vorkommen', () => {
  it('fassen ihre Menge und liegen dicht unter dem Boden, mit fallenden Bändern bis zum Grund', () => {
    for (const v of VORKOMMEN) {
      const r = vorkommenRadius(v) * 1.2;
      let units = 0;
      for (let x = v.x - r; x <= v.x + r; x += CELL_M) {
        for (let z = v.z - r; z <= v.z + r; z += CELL_M) {
          const hier = bodenschatzAn(x, z);
          if (hier?.vorkommen !== v) continue;
          units += hier.anteil * v.dicke;
          const s = bands(x, z);
          let oben = s.ground;
          for (const b of s.bands) {
            expect(b.bottom, v.id).toBeLessThan(oben);
            oben = b.bottom;
          }
          expect(oben).toBe(HEIGHT_MIN);
        }
      }
      expect(units / UNITS_PER_WARE / v.menge, v.id).toBeGreaterThan(0.85);
      expect(units / UNITS_PER_WARE / v.menge, v.id).toBeLessThan(1.15);
      const mitte = bands(v.x, v.z);
      expect(firmMaterial(mitte.bands, mitte.ground - 60), v.id).toBe(v.stoff);
    }
  });

  it('liegen getrennt, außerhalb der Stadt und fast ganz auf freiem Grund', () => {
    for (const v of VORKOMMEN) {
      const r = vorkommenRadius(v);
      expect(Math.hypot(v.x, v.z) - r, v.id).toBeGreaterThan(STADT_R);
      for (const o of VORKOMMEN) if (o !== v) expect(Math.hypot(o.x - v.x, o.z - v.z), `${v.id} ${o.id}`).toBeGreaterThan((r + vorkommenRadius(o)) * 1.16);
      for (const p of bauSperren()) if (p.ganz) expect(Math.hypot(Math.max(p.x0 - v.x, 0, v.x - p.x1), Math.max(p.z0 - v.z, 0, v.z - p.z1)), `${v.id} ${p.name}`).toBeGreaterThan(r);
      for (const mine of SHARED_MINES) for (const [x, z] of mine.outline) expect(Math.hypot(x - v.x, z - v.z), `${v.id} ${mine.id}`).toBeGreaterThan(r);
      let frei = 0;
      let alle = 0;
      for (let a = -r; a <= r; a += r / 8) {
        for (let b = -r; b <= r; b += r / 8) {
          if (Math.hypot(a, b) > r) continue;
          alle += 1;
          if (place.mayChange!(Math.round((v.x + a) / CELL_M), Math.round((v.z + b) / CELL_M))) frei += 1;
        }
      }
      expect(frei / alle, v.id).toBeGreaterThan(0.8);
    }
  });

  it('nah an der Stadt gibt es Kalk, Lehm, Sand und Erz', () => {
    const start = VORKOMMEN.filter((v) => v.stufe === 'start');
    expect(start.map((v) => v.stoff).sort()).toEqual([2, 3, 4, 6]);
    for (const v of start) expect(Math.hypot(v.x, v.z), v.id).toBeLessThan(560);
  });

  it('die Wüste ist ganz aus Quarzsand, Heimat und Savanne nicht', () => {
    for (const [x, z] of [[1428, -162], [1500, 100], [1700, -300], [1300, -100]] as const) {
      expect(bands(x, z).bands.map((b) => b.material), `${x}/${z}`).toEqual([7]);
      expect(bodenschatzAn(x, z)).toMatchObject({ stoff: 7, decke: 0 });
    }
    for (const [x, z] of [[0, 200], [600, 0], [-178, 1948], [800, 300], [36, -1344]] as const) expect(inWueste(x, z), `${x}/${z}`).toBe(false);
  });
});
