import { describe, expect, it } from 'vitest';
import { bekannteEintraege } from '../src/karte/ansicht';
import { Erkundung, SICHT_FUSS } from '../src/karte/erkundet';
import { flugAusschnitt, stationAn } from '../src/karte/flug';

describe('Erkundetes auf der Karte', () => {
  it('kennt am Anfang nur die Stadt und deckt beim Hingehen auf', () => {
    const e = new Erkundung();
    expect(e.kennt(0, 0)).toBe(true);
    expect(e.kennt(900, 900)).toBe(false);
    expect(e.aufdecken(900, 900, SICHT_FUSS)).toBe(true);
    expect(e.aufdecken(900, 900, SICHT_FUSS)).toBe(false);
    expect(e.kennt(900, 900)).toBe(true);
    expect(e.kennt(900, 1100)).toBe(false);
  });

  it('übersteht Speichern und Laden, auch mit Unlesbarem', () => {
    const e = new Erkundung();
    e.aufdecken(-1200, 700, SICHT_FUSS);
    expect(new Erkundung(e.text()).kennt(-1200, 700)).toBe(true);
    expect(new Erkundung('kaputt!').kennt(-1200, 700)).toBe(false);
  });

  it('zeigt unbekannte Orte nicht, Greifenhorste aber immer', () => {
    const ort = (id: string) => ({ id, name: id, x: 900, z: 900, von: 0, bis: 9, rang: 1, art: 'ort' as const });
    expect(bekannteEintraege([ort('muehle'), ort('greif-wueste')], new Erkundung()).map((x) => x.id)).toEqual(['greif-wueste']);
  });

  it('findet den angetippten Horst, nie den eigenen', () => {
    const st = [
      { id: 'a', name: 'A', farbe: '#000', x: 0, z: 0 },
      { id: 'b', name: 'B', farbe: '#000', x: 100, z: 0 },
    ];
    const sicht = { x: 0, z: 0, mpp: 1, breite: 400, hoehe: 400 };
    expect(stationAn(st, sicht, 305, 200, 'a')?.id).toBe('b');
    expect(stationAn(st, sicht, 200, 200, 'a')).toBeNull();
    const a = flugAusschnitt(st, 400, 400);
    expect([a.x, a.z]).toEqual([50, 0]);
  });
});
