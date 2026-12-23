import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { TIERE, type TierArt } from '@brett-und-blatt/weltbau';
import { describe, expect, it } from 'vitest';
import { AUE_GEBIET, echazAuen } from '../src/auen';
import { BRUECKE_HALB, BRUECKE_LANG, BRUECKE_Z } from '../src/bruecke';
import { LANDSCHAFTEN } from '../src/landschaften';
import { WASSER_Y } from '../src/relief';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const auen = echazAuen(welt);

describe('Echaz-Auen (#2253)', () => {
  it('sind die erste Landschaft und decken die Zierde ab', () => {
    expect(LANDSCHAFTEN.map((l) => l.id)).toEqual(['echaz-auen']);
    expect(LANDSCHAFTEN[0]!.gebiet).toEqual(AUE_GEBIET);
  });

  it('pflanzt Schilf, Wiese und Seerosen mit vorhandenen Modellen und eindeutigen Kennungen', () => {
    expect(auen.teile.length).toBeGreaterThan(400);
    expect(auen.teile.length).toBeLessThan(2500);
    for (const t of auen.teile) expect(hasKenneyModel(t)).toBe(true);
    for (const model of ['lily_large', 'grass_large', 'flower_yellowA']) expect(auen.teile.some((t) => t.model === model)).toBe(true);
    const ids = auen.teile.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of auen.teile) expect(t.id.startsWith('aue-')).toBe(true);
    // Nichts auf dem Steg.
    expect(auen.teile.filter((t) => Math.abs(t.pos[0]) <= BRUECKE_HALB && Math.abs(t.pos[2] - BRUECKE_Z) <= BRUECKE_LANG)).toEqual([]);
  });

  it('ist deterministisch und ändert die Welt nicht', () => {
    const vorher = JSON.stringify([welt.teile, welt.blocker]);
    expect(echazAuen(welt)).toEqual(auen);
    expect(JSON.stringify([welt.teile, welt.blocker])).toBe(vorher);
  });

  it('weicht Gebautem, geformtem Boden und Gesetztem; die übrigen Kennungen bleiben', () => {
    const lilie = auen.teile.find((t) => t.model === 'lily_large')!;
    const [x, , z] = lilie.pos;
    const haus = { kit: 'fantasy-town-kit', model: 'planks', pos: [x, 0, z] as [number, number, number], scale: 8, from: 'bau' };
    const mitBau = echazAuen({ ...welt, teile: [...welt.teile, haus] });
    expect(mitBau.teile.some((t) => t.id === lilie.id)).toBe(false);
    expect(mitBau.teile.length).toBeGreaterThan(auen.teile.length - 20);
    const alle = new Map(auen.teile.map((t) => [t.id, t]));
    for (const t of mitBau.teile) expect(t).toEqual(alle.get(t.id));

    expect(echazAuen({ ...welt, relief: { ...welt.relief, boden: () => 'weg' } })).toEqual({ teile: [], wirkungen: [], wesen: [] });

    const biber = auen.wesen.find((w) => w.id === 'aue-biber')!;
    const mitTier = echazAuen({ ...welt, wesen: [{ ...biber, id: 'l1' }] });
    expect(mitTier.wesen.some((w) => w.id === 'aue-biber')).toBe(false);
  });

  it('setzt alle Reviere an Land und hält die Tiere wenige', () => {
    expect(auen.wesen.map((w) => w.id)).toEqual(['aue-biber', 'aue-bienen', 'aue-hasen', 'aue-rehe']);
    for (const w of auen.wesen) {
      expect(welt.relief.y(w.p[0], w.p[2])).toBeGreaterThan(WASSER_Y);
      expect(TIERE[w.a as TierArt]).toBeDefined();
      // Kein zweites Revier in Sichtweite der Tiere (45 m ab Rand): je Revier rund sechs Zeichenaufrufe je Tier.
      for (const o of auen.wesen) if (o !== w) expect(Math.hypot(w.p[0] - o.p[0], w.p[2] - o.p[2])).toBeGreaterThan(70);
    }
    expect(auen.wirkungen.length).toBe(6);
  });
});
