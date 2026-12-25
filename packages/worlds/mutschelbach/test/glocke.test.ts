import { describe, expect, it } from 'vitest';
import { bauSperren, PARCOURS_SPERREN } from '../src/bausperren';
import { GLOCKE_PLAETZE, GLOCKE_REICHWEITE, GLOCKE_START, GLOCKE_STATIONEN, glockeStationAn, glockenOrt } from '../src/glocke';
import { ORTE, ORT_REICHWEITE } from '../src/orte';
import { sitzplaetze, SITZ_REICHWEITE } from '../src/sitzen';
import { buildWelt, type Welt } from '../src/welt';

const welt = buildWelt();
const g = glockenOrt(welt)!;

describe('Die verschwundene Glocke in der Welt (#2452)', () => {
  it('steht an den Wunschplätzen, frei, auseinander und außerhalb des Glockenlaufs', () => {
    expect(bauSperren().length).toBeGreaterThan(0);
    for (const id of GLOCKE_STATIONEN) {
      const s = g.stationen[id];
      expect([s.x, s.z], id).toEqual([...GLOCKE_PLAETZE[id][0]!]);
      expect(welt.kollision.blockedAt(s.x, s.z, 0.35, s.y), id).toBe(false);
      expect(glockeStationAn(g, s.x, s.z, true)).toBe(id);
      for (const o of GLOCKE_STATIONEN) if (o !== id) expect(Math.hypot(g.stationen[o].x - s.x, g.stationen[o].z - s.z), `${id}/${o}`).toBeGreaterThan(GLOCKE_REICHWEITE);
      for (const [name, x, z, bx, bz] of PARCOURS_SPERREN) expect(Math.abs(s.x - x) <= bx && Math.abs(s.z - z) <= bz, `${id}/${name}`).toBe(false);
      for (const ort of ORTE) expect(Math.hypot(ort.x - s.x, ort.z - s.z), `${id}/${ort.id}`).toBeGreaterThan(ORT_REICHWEITE);
      for (const p of sitzplaetze(welt.teile)) expect(Math.hypot(p.x - s.x, p.z - s.z), `${id}/Bank`).toBeGreaterThan(SITZ_REICHWEITE);
    }
    expect(glockeStationAn(g, g.stationen.biber.x, g.stationen.biber.z, false)).toBeNull();
  });

  it('ist zu Fuß erreichbar: von der Ankunft zur Eule, weiter zur Turmtür', () => {
    let [x, z] = [GLOCKE_START[0], GLOCKE_START[1]];
    const lauf = (zx: number, zz: number) => {
      for (let i = 0; i < 600 && Math.hypot(zx - x, zz - z) > 0.4; i += 1) {
        const d = Math.hypot(zx - x, zz - z);
        [x, z] = welt.gehe(x, z, ((zx - x) / d) * 0.25, ((zz - z) / d) * 0.25, 0.4);
      }
    };
    lauf(g.stationen.eule.x, g.stationen.eule.z);
    expect(glockeStationAn(g, x, z, false)).toBe('eule');
    // Der Weg zum Turm führt westlich am Haus vorbei.
    lauf(14, -16);
    lauf(15, -33);
    lauf(g.stationen.turm.x, g.stationen.turm.z);
    expect(glockeStationAn(g, x, z, false)).toBe('turm');
  });

  it('weicht Gebautem, Gesetztem und Geformtem', () => {
    const [x, z] = GLOCKE_PLAETZE.eule[0]!;
    const bau = { kit: 'fantasy-town-kit', model: 'planks', pos: [x, 0, z] as [number, number, number], from: 'bau' };
    const ausgewichen = glockenOrt({ ...welt, teile: [...welt.teile, bau] })!;
    expect([ausgewichen.stationen.eule.x, ausgewichen.stationen.eule.z]).not.toEqual([x, z]);
    const geformt: Welt = { ...welt, relief: { ...welt.relief, bearbeitet: () => true } };
    expect(glockenOrt(geformt)).toBeNull();
    const vorher = JSON.stringify([welt.teile, welt.blocker]);
    glockenOrt(welt);
    expect(JSON.stringify([welt.teile, welt.blocker])).toBe(vorher);
  });
});
