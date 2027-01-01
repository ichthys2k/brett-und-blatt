import type { LiveField, MaterialId } from '@brett-und-blatt/gelaende';
import { describe, expect, it, vi } from 'vitest';
import { TerrainSource, groundField, withTerrain } from '../src/abbau';
import { begrenzeMpp, begrenzeSicht, entfernung, mppGanz, ortsName, WELT_KARTE } from '../src/karte/ansicht';
import { bodenBild } from '../src/karte/boden';
import { KartenKacheln, STUFEN_MPP, stufeZu } from '../src/karte/kacheln';
import { kartenEintraege, sichtbareEintraege } from '../src/karte/namen';
import { KartenObjekte } from '../src/karte/objekte';
import { STIL_GEMALT } from '../src/karte/stil';
import { BAMBUS_WELT, REGEN_WELT, WUESTE_WELT } from '../src/lande';
import { LANDSCHAFTEN } from '../src/landschaften';
import { buildWelt } from '../src/welt';

// Ortsnamen der alten Stadt.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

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
    const [r, , b] = punkt(-265, 0);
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

  it('zeigt eine Grube in den Farben des Bodens und zeichnet nur ihre Kachel neu', () => {
    // Wiese nordöstlich der Stadt, Kachel (5, −6).
    const [x, z] = [352, -352];
    const grund = groundField(welt.relief);
    let tiefe = 0;
    let stand = 1;
    const loch = (i: number, j: number) => tiefe > 0 && Math.hypot(i * 2 - x, j * 2 - z) <= 14;
    const feld: LiveField = {
      covers: (tx, tz) => tx === 5 && tz === -6,
      cm: (i, j) => grund.cm(i, j) - (loch(i, j) ? tiefe : 0),
      surface: (i, j) => (loch(i, j) ? { material: 2 as MaterialId, loose: false } : null),
      revision: () => stand,
    };
    const source = new TerrainSource();
    const relief = withTerrain(welt.relief, source);
    const punkt = () => [...bodenBild(relief, { x0: x, z0: z, mpp: 1, breite: 1, hoehe: 1 }, STIL_GEMALT)];
    const wiese = punkt();
    source.set(feld);
    expect(punkt()).toEqual(wiese);

    vi.useFakeTimers();
    const gemalt: string[] = [];
    const flaeche = { putImageData: () => undefined, fillRect: () => undefined, drawImage: () => undefined };
    const leer = new Proxy(flaeche, { get: (o, k) => (o as Record<PropertyKey, unknown>)[k] ?? (() => undefined), set: () => true });
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('ImageData', class {});
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => (gemalt.push('kachel'), leer) }) });
    try {
      const karte = new KartenKacheln({ ...welt, relief }, STIL_GEMALT);
      // 256 × 256 m bei 1 m je Punkt: mehrere Kacheln, nur eine enthält die Grube.
      const male = () => karte.maleSicht(leer as unknown as CanvasRenderingContext2D, { x: 384, z: -384, mpp: 1, breite: 250, hoehe: 250 });
      const ab = karte.abonniere(male);
      male();
      vi.advanceTimersByTime(20_000);
      const anfangs = gemalt.length;
      expect(anfangs).toBeGreaterThan(3);
      vi.advanceTimersByTime(10_000);
      expect(gemalt.length).toBe(anfangs);
      tiefe = 100;
      stand += 1;
      vi.advanceTimersByTime(10_000);
      expect(gemalt.length).toBe(anfangs + 1);
      ab();
      stand += 1;
      vi.advanceTimersByTime(10_000);
      expect(gemalt.length).toBe(anfangs + 1);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
    const grube = punkt();
    expect(grube[0]! - grube[1]!).toBeGreaterThan(wiese[0]! - wiese[1]!);
  });
});
