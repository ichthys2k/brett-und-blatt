import { CELL_M } from '@brett-und-blatt/gelaende';
import { jobCentre } from '@brett-und-blatt/graben';
import { describe, expect, it } from 'vitest';
import { RIDDLES } from '../../../tueftelraetsel/src/index';
import { bauSperren } from '../src/bausperren';
import { FELDFLUR } from '../src/feldflur';
import { digPlace } from '../src/graben';
import { DEPOSITS } from '../src/grabgebiete';
import { holeSpielWelt } from '../src/index';
import { TUEFTEL_ABSTAND_M, TUEFTEL_PLAETZE, tueftelNah } from '../src/tueftelOrte';

const places = Object.entries(TUEFTEL_PLAETZE);

describe('Plätze der Tüftelrätsel', () => {
  it('jedes Rätsel hat genau einen Platz', () => {
    expect(places.map(([id]) => id).sort()).toEqual(RIDDLES.map((r) => r.id).sort());
  });

  it('die Tafel und der Platz davor sind frei, Aufträge und andere Tafeln haben Abstand', () => {
    const welt = holeSpielWelt();
    const { mayChange } = digPlace(welt, DEPOSITS);
    const jobs = DEPOSITS.jobs.map((s) => jobCentre(s));
    for (const [id, [x, z]] of places) {
      expect(welt.kollision.blocked(x, z, 1), id).toBe(false);
      expect(welt.kollision.blocked(x, z + TUEFTEL_ABSTAND_M, 0.5), id).toBe(false);
      expect(mayChange!(Math.round(x / CELL_M), Math.round(z / CELL_M)), id).toBe(true);
      expect(jobs.filter((j) => Math.hypot(j.x - x, j.z - z) < 12), id).toEqual([]);
      expect(places.filter(([, [a, b]]) => Math.hypot(a - x, b - z) < 12).map(([other]) => other), id).toEqual([id]);
    }
  });

  it('keine Tafel steht in der Feldflur oder auf einer geschützten Fläche', () => {
    for (const [id, [x, z]] of places) {
      const flur = Math.abs(x) < FELDFLUR.gasse + FELDFLUR.spalten * FELDFLUR.breite && z > FELDFLUR.z && z < FELDFLUR.z + FELDFLUR.reihen * FELDFLUR.tiefe;
      expect(flur, id).toBe(false);
      expect(bauSperren().filter((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1).map((s) => s.name), id).toEqual([]);
    }
  });

  it('nah genug heißt: die Tafel vor der Figur', () => {
    const [id, [x, z]] = places[0]!;
    const tafeln = [{ id, title: 't', done: false }];
    expect(tueftelNah(tafeln, x, z + TUEFTEL_ABSTAND_M)?.id).toBe(id);
    expect(tueftelNah(tafeln, x + 20, z)).toBeNull();
  });
});
