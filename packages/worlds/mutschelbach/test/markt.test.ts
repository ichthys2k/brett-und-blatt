import { describe, expect, it } from 'vitest';
import { MARKT_PLAETZE, MARKT_REICHWEITE, MARKT_START, MARKT_STATIONEN, markt, marktStationAn } from '../src/markt';
import { muehle } from '../src/muehle';
import { ORTE, ORT_REICHWEITE } from '../src/orte';
import { sitzplaetze, SITZ_REICHWEITE } from '../src/sitzen';
import { buildWelt, type Welt } from '../src/welt';

const welt = buildWelt();
const m = markt(welt)!;

describe('Markttag in der Welt (#2452)', () => {
  it('steht an den Wunschplätzen auf dem Markt, frei und auseinander', () => {
    for (const id of MARKT_STATIONEN) {
      const s = m.stationen[id];
      expect([s.x, s.z], id).toEqual([...MARKT_PLAETZE[id][0]!]);
      expect(welt.kollision.blockedAt(s.x, s.z, 0.35, s.y), id).toBe(false);
      expect(marktStationAn(m, s.x, s.z)).toBe(id);
      for (const o of MARKT_STATIONEN) if (o !== id) expect(Math.hypot(m.stationen[o].x - s.x, m.stationen[o].z - s.z), `${id}/${o}`).toBeGreaterThan(MARKT_REICHWEITE);
      // Keine Ortstafel und keine Bank verdeckt die Stelle.
      for (const ort of ORTE) expect(Math.hypot(ort.x - s.x, ort.z - s.z), `${id}/${ort.id}`).toBeGreaterThan(ORT_REICHWEITE);
      for (const p of sitzplaetze(welt.teile)) expect(Math.hypot(p.x - s.x, p.z - s.z), `${id}/Bank`).toBeGreaterThan(SITZ_REICHWEITE);
    }
    expect(muehle(welt)).not.toBeNull();
    // Von der Ankunft kommt man zu Fuß zu Gans.
    let [x, z] = [MARKT_START[0], MARKT_START[1]];
    for (let i = 0; i < 200 && marktStationAn(m, x, z) !== 'gans'; i += 1) {
      const d = Math.hypot(m.stationen.gans.x - x, m.stationen.gans.z - z);
      [x, z] = welt.gehe(x, z, ((m.stationen.gans.x - x) / d) * 0.25, ((m.stationen.gans.z - z) / d) * 0.25, 0.4);
    }
    expect(marktStationAn(m, x, z)).toBe('gans');
  });

  it('weicht Gebautem, Gesetztem und Geformtem', () => {
    const [x, z] = MARKT_PLAETZE.gans[0]!;
    const bau = { kit: 'fantasy-town-kit', model: 'planks', pos: [x, 0, z] as [number, number, number], from: 'bau' };
    const ausgewichen = markt({ ...welt, teile: [...welt.teile, bau] })!;
    expect([ausgewichen.stationen.gans.x, ausgewichen.stationen.gans.z]).toEqual([...MARKT_PLAETZE.gans[1]!]);
    const licht = markt({ ...welt, wirkungen: [{ id: 'l', a: 'licht', p: [x, 0, z], r: 1 }] })!;
    expect([licht.stationen.gans.x, licht.stationen.gans.z]).not.toEqual([x, z]);
    const geformt: Welt = { ...welt, relief: { ...welt.relief, bearbeitet: () => true } };
    expect(markt(geformt)).toBeNull();
    const vorher = JSON.stringify([welt.teile, welt.blocker]);
    markt(welt);
    expect(JSON.stringify([welt.teile, welt.blocker])).toBe(vorher);
  });
});
