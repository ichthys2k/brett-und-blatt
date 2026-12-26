import { describe, expect, it } from 'vitest';
import { auenOrte } from '../src/auenOrte';
import { echazAuen } from '../src/auen';
import { FROSCH_PLAETZE, FROSCH_REICHWEITE, FROSCH_START, FROSCH_STATIONEN, froschOrt, froschStationAn } from '../src/froschort';
import { muehle } from '../src/muehle';
import { WASSER_Y } from '../src/relief';
import { buildWelt, type Welt } from '../src/welt';

const welt = buildWelt();
const o = froschOrt(welt)!;

describe('Die Frösche der Echaz-Auen in der Welt (#2452)', () => {
  it('steht an den Wunschplätzen an Land, frei und auseinander', () => {
    for (const id of FROSCH_STATIONEN) {
      const s = o.stationen[id];
      expect([s.x, s.z], id).toEqual([...FROSCH_PLAETZE[id][0]!]);
      expect(s.y, id).toBeGreaterThan(WASSER_Y);
      expect(welt.kollision.blockedAt(s.x, s.z, 0.35, s.y), id).toBe(false);
      expect(froschStationAn(o, s.x, s.z)).toBe(id);
      for (const n of FROSCH_STATIONEN) if (n !== id) expect(Math.hypot(o.stationen[n].x - s.x, o.stationen[n].z - s.z), `${id}/${n}`).toBeGreaterThan(2 * FROSCH_REICHWEITE);
    }
    expect(froschStationAn(o, FROSCH_START[0], FROSCH_START[1])).toBeNull();
  });

  it('stört weder die Orte der Aue noch die Mühle oder die Tiere', () => {
    const andere = [...auenOrte(welt).orte.map((a) => ({ x: a.x, z: a.z, r: a.reichweite })), ...echazAuen(welt).wesen.map((w) => ({ x: w.p[0], z: w.p[2], r: w.r }))];
    const m = muehle(welt)!.flaeche;
    for (const s of Object.values(o.stationen)) {
      for (const a of andere) expect(Math.hypot(a.x - s.x, a.z - s.z)).toBeGreaterThan(a.r + FROSCH_REICHWEITE);
      expect(s.x).toBeLessThan(m.x0 - 8);
    }
  });

  it('weicht Gebautem aus und fehlt auf geformtem Boden', () => {
    const [x, z] = FROSCH_PLAETZE.igel[0]!;
    const bau = { kit: 'nature-kit', model: 'log', pos: [x, welt.relief.y(x, z), z], from: 'bau' } as unknown as Welt['teile'][number];
    const ausgewichen = froschOrt({ ...welt, teile: [...welt.teile, bau] })!;
    expect([ausgewichen.stationen.igel.x, ausgewichen.stationen.igel.z]).not.toEqual([x, z]);
    const geformt = { ...welt, relief: { ...welt.relief, bearbeitet: () => true } } as Welt;
    expect(froschOrt(geformt)).toBeNull();
  });
});
