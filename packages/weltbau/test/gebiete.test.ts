import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  FLAECHEN_ARTEN,
  LIMITS,
  ZONE_BUDGET,
  anwenden,
  annehmen,
  entfernen,
  flaecheLoeschen,
  flaecheMalen,
  flaechenKosten,
  flussKachel,
  flussMalen,
  istLeer,
  leeresBau,
  lesen,
  neuWuerfeln,
  setzen,
  zaunZwischen,
  zellenImKreis,
  zerlegen,
  zusammensetzen,
  type Flaeche,
} from '../src';

const leer = () => leeresBau('mutschelbach', 'b1');
const flach = () => 0;

describe('Gebiete', () => {
  it('nennt nur vorhandene Modelle', () => {
    for (const art of Object.values(FLAECHEN_ARTEN)) for (const p of art.pflanzen) expect(hasKenneyModel({ kit: art.kit, model: p.model }), p.model).toBe(true);
  });

  it('rechnet aus gemalten Zellen immer dieselben Teile', () => {
    const { doc } = flaecheMalen(leer(), zellenImKreis(10, 10, 6), 'blumen', 2);
    const a = anwenden([], [], doc, flach).teile;
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(anwenden([], [], structuredClone(doc), flach).teile);
    expect(new Set(a.map((t) => t.id)).size).toBe(a.length);
    expect(a.every((t) => t.from === 'streu' && !t.solid)).toBe(true);
    expect(istLeer(doc)).toBe(false);
  });

  it('lässt Häuser frei und behält Handarbeit, bis die Zelle neu gemalt wird', () => {
    const { doc } = flaecheMalen(leer(), [[0, 0]], 'wald', 3);
    const alle = anwenden([], [], doc, flach).teile;
    expect(anwenden([], [{ x0: -1, z0: -1, x1: 5, z1: 5, from: 'haus' }], doc, flach).teile).toEqual([]);
    const weg = entfernen(doc, [alle[0]!]);
    expect(anwenden([], [], weg, flach).teile).toHaveLength(alle.length - 1);
    expect(flaecheMalen(weg, [[0, 0]], 'wald', 3).doc).toBe(weg);
    expect(neuWuerfeln(weg, 'wald').weg).toEqual([]);
    expect(flaecheLoeschen(weg, [[0, 0]])).toMatchObject({ weg: [] });
    expect(istLeer(flaecheLoeschen(weg, [[0, 0]]))).toBe(true);
  });

  it('übersteht Speichern und gemeinsames Bauen und verwirft Unsinn', () => {
    const { doc } = flaecheMalen(leer(), [[1, -2], [2, -2]], 'feld', 1);
    expect(lesen(JSON.parse(JSON.stringify(doc)), 'mutschelbach', 'b1').doc.flaechen).toEqual(doc.flaechen);
    expect(zusammensetzen(zerlegen(doc), 'mutschelbach', 'b1').flaechen).toEqual(doc.flaechen);
    const kaputt = { ...doc, flaechen: [{ c: [0.5, 0], a: 'feld', d: 1, s: 0 }, { c: [0, 0], a: 'constructor', d: 1, s: 0 }] };
    expect(lesen(kaputt, 'mutschelbach', 'b1')).toMatchObject({ verworfen: 2 });
  });

  it('zählt Gebiete zum Baubudget der Zone', () => {
    const schritte = [];
    for (let x = 0; x < 8; x += 1) for (let z = 0; z < 8; z += 1) schritte.push({ k: `f:${x},${z}`, v: { c: [x, z], a: 'wald', d: 3, s: 0 } satisfies Flaeche, alt: null });
    const r = annehmen(new Map(), schritte, false);
    expect(r.abgelehnt).toBe('budget');
    expect(r.geaendert.length * flaechenKosten({ a: 'wald', d: 3 })).toBeLessThanOrEqual(ZONE_BUDGET);
    expect(LIMITS.flaechen).toBeGreaterThan(64);
  });
});

describe('Zaun und Fluss', () => {
  it('zieht einen Zaun über Eck und setzt kein Stück doppelt', () => {
    const specs = zaunZwischen([], [0, 0], [3, 2], flach);
    expect(specs).toHaveLength(5);
    const { doc } = setzen(leer(), specs);
    expect(zaunZwischen(anwenden([], [], doc).teile, [0, 0], [3, 2], flach)).toEqual([]);
  });

  it('wählt für jede Nachbarschaft eine passende Kachel', () => {
    expect(flussKachel(0b0101)).toEqual({ model: 'ground_riverStraight', rotY: 0 });
    expect(flussKachel(0b1010)).toEqual({ model: 'ground_riverStraight', rotY: 90 });
    for (let m = 0; m < 16; m += 1) expect(hasKenneyModel({ kit: 'nature-kit', model: flussKachel(m).model })).toBe(true);
  });

  it('verbindet neue Flusszellen mit den alten und löst sie wieder', () => {
    let doc = setzen(leer(), flussMalen([], [[0, 0], [1, 0]], false, flach).setzen).doc;
    let teile = anwenden([], [], doc).teile;
    expect(teile.map((t) => t.model)).toEqual(['ground_riverEnd', 'ground_riverEnd']);
    const a = flussMalen(teile, [[2, 0]], false, flach);
    expect(a.setzen).toHaveLength(1);
    expect(a.aendern.map(([, k]) => k.model)).toEqual(['ground_riverStraight']);
    const w = flussMalen(teile, [[1, 0]], true, flach);
    expect(w.entfernen).toHaveLength(1);
    expect(w.aendern).toHaveLength(1);
    doc = entfernen(doc, w.entfernen);
    teile = anwenden([], [], doc).teile;
    expect(teile).toHaveLength(1);
  });
});
