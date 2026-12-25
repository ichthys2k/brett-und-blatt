import { describe, expect, it } from 'vitest';
import { begrenzeMpp, begrenzeSicht, entfernung, mppGanz, ortsName, WELT_KARTE } from '../src/karte/ansicht';
import { bodenBild } from '../src/karte/boden';
import { STUFEN_MPP, stufeZu } from '../src/karte/kacheln';
import { kartenEintraege, sichtbareEintraege } from '../src/karte/namen';
import { KartenObjekte } from '../src/karte/objekte';
import { STIL_GEMALT } from '../src/karte/stil';
import { BAMBUS_WELT, REGEN_WELT, WUESTE_WELT } from '../src/lande';
import { LANDSCHAFTEN } from '../src/landschaften';
import { buildWelt } from '../src/welt';

const welt = buildWelt();

describe('Karte von Mutschelbach', () => {
  it('nennt jedes Land der Weltdaten, und alles liegt auf der Karte', () => {
    const eintraege = kartenEintraege(welt);
    for (const l of LANDSCHAFTEN) expect(eintraege.map((e) => e.name)).toContain(l.name);
    for (const e of eintraege) {
      expect(e.x >= WELT_KARTE.x0 && e.x <= WELT_KARTE.x1 && e.z >= WELT_KARTE.z0 && e.z <= WELT_KARTE.z1, e.name).toBe(true);
    }
    expect(new Set(eintraege.map((e) => e.id)).size).toBe(eintraege.length);
  });

  it('setzt die Orte der Länder in ihre Lage in der Welt', () => {
    const eintraege = kartenEintraege(welt);
    const länder = [
      [BAMBUS_WELT, ['teehaus', 'aussicht']],
      [REGEN_WELT, ['forscherlager', 'tigerlichtung']],
      [WUESTE_WELT, ['karawanserei', 'oase', 'tafelfels']],
    ] as const;
    for (const [r, ids] of länder) {
      for (const id of ids) {
        const e = eintraege.find((k) => k.id === id)!;
        expect(e.x >= r.x0 && e.x <= r.x1 && e.z >= r.z0 && e.z <= r.z1, id).toBe(true);
      }
    }
  });

  it('zeigt weit draußen Länder, nah die Orte, ohne überlappende Namen', () => {
    const alle = kartenEintraege(welt);
    const weit = sichtbareEintraege(alle, 300, 750, mppGanz(900, 1100), 900, 1100);
    expect(weit.some((e) => e.art === 'land' && e.schrift)).toBe(true);
    expect(weit.some((e) => e.id.startsWith('tisch-'))).toBe(false);
    const nah = sichtbareEintraege(alle, 0, 0, 0.25, 900, 700);
    expect(nah.some((e) => e.id.startsWith('tisch-'))).toBe(true);
    const zeichen = nah.filter((e) => e.zeichen);
    for (const a of zeichen) for (const b of zeichen) if (a !== b) expect(Math.hypot(a.px - b.px, a.py - b.py)).toBeGreaterThanOrEqual(20);
  });

  it('malt Wasser blau, die Wiese grün und jenseits der Welt Papier', () => {
    const punkt = (x: number, z: number) => [...bodenBild(welt.relief, { x0: x, z0: z, mpp: 1, breite: 1, hoehe: 1 }, STIL_GEMALT)];
    const [r, , b] = punkt(-300, welt.relief.y(-300, 0) < 0 ? 0 : 310);
    expect(b).toBeGreaterThan(r!);
    const wiese = punkt(-80, -80);
    expect(wiese[1]).toBeGreaterThan(wiese[2]!);
    expect(punkt(-4000, -4000)).toEqual([...STIL_GEMALT.papier, 255]);
  });

  it('kennt Häuser, Straßen und Bäume', () => {
    const dinge = new KartenObjekte(welt).in({ x0: -60, z0: -60, x1: 60, z1: 60 });
    for (const art of ['dach', 'mauer', 'strasse'] as const) expect(dinge.some((d) => d.art === art)).toBe(true);
    expect(new KartenObjekte(welt).in({ x0: -300, z0: -240, x1: -200, z1: -140 }).some((d) => d.art === 'baum')).toBe(true);
  });

  it('wählt Stufen und hält Zoom und Ausschnitt in Grenzen', () => {
    expect(STUFEN_MPP[stufeZu(100)]).toBe(16);
    expect(STUFEN_MPP[stufeZu(1)]).toBe(1);
    expect(STUFEN_MPP[stufeZu(0.01)]).toBe(0.25);
    expect(begrenzeMpp(0)).toBeGreaterThan(0);
    expect(begrenzeSicht(99999, -99999)).toEqual([WELT_KARTE.x1, WELT_KARTE.z0]);
    expect(ortsName(0, 0)).toBe('Markt');
    expect(ortsName(20, 100)).toBe('Feldflur');
    expect(kartenEintraege(welt).map((e) => e.name)).toContain('Feldflur');
    expect(kartenEintraege(welt).map((e) => e.name)).toContain('Turmplatz');
    const vorDemSuedtor = new KartenObjekte(welt).in({ x0: -60, z0: 70, x1: 60, z1: 170 });
    expect(vorDemSuedtor.some((d) => d.art === 'parzelle')).toBe(true);
    const muehlhaus = kartenEintraege(welt).find((e) => e.name === 'Wassermühle')!;
    const beiDerMuehle = new KartenObjekte(welt).in({ x0: muehlhaus.x - 5, z0: muehlhaus.z - 5, x1: muehlhaus.x + 5, z1: muehlhaus.z + 5 });
    expect(beiDerMuehle.some((d) => d.art === 'dach')).toBe(true);
    expect([entfernung(42), entfernung(1300)]).toEqual(['40 m', '1,3 km']);
  });
});
