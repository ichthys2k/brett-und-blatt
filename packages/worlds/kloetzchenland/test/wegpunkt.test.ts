import { describe, expect, it } from 'vitest';
import { KARTEN_RASTER, himmelsrichtung, imAusschnitt, kartenAusschnitt, naechsterKartenOrt, type KartenOrt } from '../src/wegpunkt';
import { KLOETZCHEN_HUD } from '../src/hud';
import { KLOETZCHEN_VARIANT } from '../src/variante';

describe('Wegpunkt auf der Karte (Dorf, G2 #1967)', () => {
  it('nennt die Himmelsrichtung (Norden ist −z)', () => {
    expect(himmelsrichtung(0, -10)).toBe('Norden');
    expect(himmelsrichtung(10, -10)).toBe('Nordosten');
    expect(himmelsrichtung(10, 0)).toBe('Osten');
    expect(himmelsrichtung(10, 10)).toBe('Südosten');
    expect(himmelsrichtung(0, 10)).toBe('Süden');
    expect(himmelsrichtung(-10, 10)).toBe('Südwesten');
    expect(himmelsrichtung(-10, 0)).toBe('Westen');
    expect(himmelsrichtung(-10, -10)).toBe('Nordwesten');
  });

  it('rastet auf den nächsten Ort in Reichweite ein, sonst nichts', () => {
    const orte: KartenOrt[] = [
      { id: 'a', name: 'Rathaus', x: 8, z: -13, kind: 'goal' },
      { id: 'b', name: 'Mühle', x: 40, z: 40, kind: 'item' },
    ];
    expect(naechsterKartenOrt(orte, 10, -12)?.name).toBe('Rathaus');
    expect(naechsterKartenOrt(orte, 20, 20)).toBeNull();
    expect(naechsterKartenOrt([], 0, 0)).toBeNull();
  });
});

describe('Minikarte rund um die eigene Lage (Klötzchenland, G4 #1969)', () => {
  it('legt einen quadratischen Ausschnitt auf das Raster, damit er nicht bei jedem Schritt wandert', () => {
    const a = kartenAusschnitt(10.2, -3.9, 40);
    expect(a).toEqual({ minX: 12 - 40, maxX: 12 + 40, minZ: -4 - 40, maxZ: -4 + 40 });
    expect(kartenAusschnitt(11.9, -2.1, 40)).toEqual(a);
    expect(KARTEN_RASTER).toBeGreaterThan(1);
  });

  it('behält nur Punkte im Ausschnitt', () => {
    const bounds = kartenAusschnitt(0, 0, 10);
    const points = [{ id: 'a', x: 5, z: -5 }, { id: 'b', x: 11, z: 0 }, { id: 'c', x: -10, z: 10 }];
    expect(imAusschnitt(points, bounds).map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('Klötzchenland hat Ortsanzeige und Minikarte im HUD und einen Halbmesser, das Dorf feste Grenzen', () => {
    expect(KLOETZCHEN_HUD.widgets).toEqual(expect.arrayContaining(['world', 'minimap']));
    expect(KLOETZCHEN_VARIANT.mapRadius).toBeGreaterThan(0);
    expect(KLOETZCHEN_VARIANT.mapBounds).toBeUndefined();
  });
});
