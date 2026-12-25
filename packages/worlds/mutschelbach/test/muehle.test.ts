import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { auenOrte, dammTeile, DAMM_STUFEN } from '../src/auenOrte';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { bootsRunde, BOOT_PLATZ } from '../src/boot';
import { gasthof } from '../src/gasthof';
import { greifHorste } from '../src/greifen';
import { Kollision } from '../src/kollision';
import { MUEHLE_PLAETZE, MUEHLE_REICHWEITE, MUEHLE_STATIONEN, RAD_R, muehle, muehleStationAn } from '../src/muehle';
import { WASSER_Y } from '../src/relief';
import { stempelStellen } from '../src/stempel';
import { TIER_REVIERE } from '../src/tiere';
import { buildWelt, type Welt } from '../src/welt';

const welt = buildWelt();
const m = muehle(welt)!;

describe('Mühle an der Echaz (#2452)', () => {
  it('steht am Wunschplatz am Wasser, aus vorhandenen Modellen', () => {
    expect(m.x).toBe(MUEHLE_PLAETZE[0]);
    for (const t of m.teile) expect(hasKenneyModel(t)).toBe(true);
    expect(hasKenneyModel({ kit: 'fantasy-town-kit', model: 'watermill' })).toBe(true);
    // Das Rad taucht gerade ins Wasser, sein Platz liegt am Ufer.
    expect(m.rad.y - RAD_R).toBeLessThan(WASSER_Y);
    expect(welt.relief.y(m.x, m.ufer)).toBeLessThan(WASSER_Y);
    expect(welt.relief.y(m.x, m.ufer - 3.6)).toBeGreaterThan(WASSER_Y);
  });

  it('berührt nichts, was schon da ist', () => {
    const flaeche = new Kollision([{ ...m.flaeche, from: 'muehle' }]);
    const frei = (x: number, z: number) => !flaeche.blocked(x, z, 0.3);
    for (const t of [...welt.teile, ...auenOrte(welt).teile, ...dammTeile(DAMM_STUFEN), ...baueBiome(welt, BIOME).gross, ...(gasthof(welt)?.teile ?? [])]) {
      if (t.from !== 'wald') expect(frei(t.pos[0], t.pos[2]), `${t.kit}/${t.model}`).toBe(true);
    }
    for (const o of [...auenOrte(welt).orte, ...stempelStellen(welt), ...greifHorste(welt)]) expect(frei(o.x, o.z), o.id).toBe(true);
    for (const r of TIER_REVIERE) expect(Math.hypot(r.x - m.x, r.z - m.z) - r.r, r.id).toBeGreaterThan(3);
    expect(frei(...BOOT_PLATZ)).toBe(true);
    for (const [x, z] of bootsRunde(welt, true)!.punkte) expect(frei(x, z)).toBe(true);
    const vorher = JSON.stringify([welt.teile, welt.blocker]);
    muehle(welt);
    expect(JSON.stringify([welt.teile, welt.blocker])).toBe(vorher);
  });

  it('weicht Gebautem, Gesetztem und Geformtem', () => {
    const bau = { kit: 'fantasy-town-kit', model: 'planks', pos: [m.x, 0, m.z] as [number, number, number], from: 'bau' };
    expect(muehle({ ...welt, teile: [...welt.teile, bau] })!.x).toBe(MUEHLE_PLAETZE[1]);
    expect(muehle({ ...welt, wirkungen: [{ id: 'l', a: 'licht', p: [m.x - 5, 0, m.z], r: 2 }] })!.x).toBe(MUEHLE_PLAETZE[1]);
    const geformt: Welt = { ...welt, relief: { ...welt.relief, bearbeitet: () => true } };
    expect(muehle(geformt)).toBeNull();
  });

  it('hat erreichbare Stellen, die man zu Fuß auseinanderhalten kann', () => {
    for (const id of MUEHLE_STATIONEN) {
      const s = m.stationen[id];
      expect(welt.kollision.blockedAt(s.x, s.z, 0.35, s.y), id).toBe(false);
      expect(m.kollision.blockedAt(s.x, s.z, 0.35, s.y), id).toBe(false);
      expect(s.y, id).toBeGreaterThan(WASSER_Y - 0.1);
      expect(muehleStationAn(m, s.x, s.z, true)).toBe(id);
      for (const o of MUEHLE_STATIONEN) if (o !== id) expect(Math.hypot(m.stationen[o].x - s.x, m.stationen[o].z - s.z), `${id}/${o}`).toBeGreaterThan(MUEHLE_REICHWEITE);
    }
    expect(muehleStationAn(m, m.stationen.gans.x, m.stationen.gans.z, false)).toBeNull();
    // Von der Ankunft zum Biber und vom Steg herüber kommt man zu Fuß.
    let [x, z] = m.ankunft as [number, number];
    for (let i = 0; i < 200; i += 1) {
      const d = Math.hypot(m.stationen.biber.x - x, m.stationen.biber.z - z);
      if (d < 0.3) break;
      [x, z] = welt.gehe(x, z, ((m.stationen.biber.x - x) / d) * 0.25, ((m.stationen.biber.z - z) / d) * 0.25, 0.4);
    }
    expect(muehleStationAn(m, x, z, false)).toBe('biber');
  });
});
