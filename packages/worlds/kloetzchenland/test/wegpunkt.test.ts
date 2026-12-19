import { describe, expect, it } from 'vitest';
import { himmelsrichtung, naechsterKartenOrt, type KartenOrt } from '../src/wegpunkt';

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
