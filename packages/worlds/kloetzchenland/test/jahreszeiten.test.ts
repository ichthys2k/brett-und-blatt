import { describe, expect, it } from 'vitest';
import {
  JAHRESZEITEN,
  JAHRESZEIT_NAMEN,
  JAHRESZEIT_WETTER,
  KEINE_STIMMUNG,
  himmelMitJahreszeit,
  jahreszeitAt,
  jahreszeitStimmung,
  jahreszeitenEnabled,
  tagImJahr,
} from '../src/jahreszeiten';
import { WETTER_SLOT_MS, wetterAt, wetterZustand } from '../src/wetter';

const utc = (y: number, m: number, d: number, h = 12): number => Date.UTC(y, m - 1, d, h);

describe('Jahreszeiten (Welten-Ausbau 3.H)', () => {
  it('folgt dem Datum (meteorologisch, UTC)', () => {
    expect(jahreszeitAt(utc(2027, 1, 15))).toBe('winter');
    expect(jahreszeitAt(utc(2027, 3, 1, 0))).toBe('fruehling');
    expect(jahreszeitAt(utc(2027, 5, 31, 23))).toBe('fruehling');
    expect(jahreszeitAt(utc(2027, 7, 4))).toBe('sommer');
    expect(jahreszeitAt(utc(2027, 10, 12))).toBe('herbst');
    expect(jahreszeitAt(utc(2026, 12, 1, 0))).toBe('winter');
    expect(jahreszeitAt(Number.NaN)).toBe('sommer');
    expect(JAHRESZEITEN.map((j) => JAHRESZEIT_NAMEN[j])).toEqual(['Frühling', 'Sommer', 'Herbst', 'Winter']);
  });

  it('Tag im Jahr zählt ab 0', () => {
    expect(tagImJahr(utc(2027, 1, 1, 0))).toBe(0);
    expect(tagImJahr(utc(2027, 2, 1, 12))).toBeCloseTo(31.5);
  });

  it('Tönung ist deterministisch und stetig übers ganze Jahr (kein Sprung, auch nicht zu Silvester)', () => {
    const a = jahreszeitStimmung(utc(2027, 6, 1));
    expect(jahreszeitStimmung(utc(2027, 6, 1))).toEqual(a);
    let prev = jahreszeitStimmung(utc(2027, 1, 1, 0));
    for (let h = 1; h <= 366 * 6; h += 1) {
      const cur = jahreszeitStimmung(utc(2027, 1, 1, 0) + h * 4 * 3_600_000);
      for (let n = 0; n < 3; n += 1) expect(Math.abs(cur.gruen[n]! - prev.gruen[n]!), `schritt ${h}`).toBeLessThan(0.08);
      expect(Math.abs(cur.weiss - prev.weiss)).toBeLessThan(0.05);
      prev = cur;
    }
    const silvester = jahreszeitStimmung(utc(2026, 12, 31, 23));
    const neujahr = jahreszeitStimmung(utc(2027, 1, 1, 0));
    expect(Math.abs(silvester.weiss - neujahr.weiss)).toBeLessThan(0.02);
  });

  it('Tönung bleibt freundlich: nie dunkler als 0,9, Himmel höchstens ein Hauch, Schnee nur im Winter', () => {
    for (let d = 0; d < 365; d += 3) {
      const s = jahreszeitStimmung(utc(2027, 1, 1, 12) + d * 86_400_000);
      expect(s.hell).toBeGreaterThanOrEqual(0.9);
      expect(s.hell).toBeLessThanOrEqual(1);
      expect(s.himmelAnteil).toBeLessThanOrEqual(0.15);
      expect(s.weiss).toBeGreaterThanOrEqual(0);
      expect(s.weiss).toBeLessThanOrEqual(0.5);
      expect(himmelMitJahreszeit('#cde9fb', s)).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(jahreszeitStimmung(utc(2027, 7, 22)).weiss).toBe(0);
    expect(jahreszeitStimmung(utc(2027, 1, 20)).weiss).toBeGreaterThan(0.4);
  });

  it('Herbst färbt Laub wärmer, Sommer bleibt nahe am Grün, Winter kühler', () => {
    const herbst = jahreszeitStimmung(utc(2027, 10, 22)).gruen;
    expect(herbst[0]).toBeGreaterThan(herbst[2]);
    expect(herbst[0]).toBeGreaterThan(1.3);
    const sommer = jahreszeitStimmung(utc(2027, 7, 22)).gruen;
    expect(Math.abs(sommer[0] - 1)).toBeLessThan(0.1);
    const winter = jahreszeitStimmung(utc(2027, 1, 20)).gruen;
    expect(winter[2]).toBeGreaterThan(winter[0]);
  });

  it('Himmel: Anteil 0 und ungültige Farbe ändern nichts', () => {
    expect(himmelMitJahreszeit('#cde9fb', KEINE_STIMMUNG)).toBe('#cde9fb');
    expect(himmelMitJahreszeit('rot', jahreszeitStimmung(utc(2027, 10, 22)))).toBe('rot');
    expect(himmelMitJahreszeit('#cde9fb', jahreszeitStimmung(utc(2027, 10, 22)))).not.toBe('#cde9fb');
  });

  it('Wettergewichtung: Anteile ergeben höchstens 1; Sommer meist klar, Herbst und Winter nasser', () => {
    for (const j of JAHRESZEITEN) expect(JAHRESZEIT_WETTER[j].klar + JAHRESZEIT_WETTER[j].bewoelkt).toBeLessThan(1);
    const count = (j: (typeof JAHRESZEITEN)[number]) => {
      const c = { klar: 0, bewoelkt: 0, regen: 0 };
      for (let tag = 0; tag < 4000; tag += 1) {
        const w = wetterAt('seed', tag, 'wiese', j);
        c[w as 'klar' | 'bewoelkt' | 'regen'] += 1;
      }
      return c;
    };
    expect(count('sommer').klar).toBeGreaterThan(count('herbst').klar);
    expect(count('sommer').regen).toBeLessThan(count('herbst').regen);
    expect(count('winter').regen).toBeGreaterThan(count('sommer').regen);
    // Gleiche Eingabe, gleiche Lage; Schnee weiter nur im Schnee-Biom.
    expect(wetterAt('seed', 7, 'wiese', 'winter')).toBe(wetterAt('seed', 7, 'wiese', 'winter'));
    for (let tag = 0; tag < 500; tag += 1) expect(wetterAt('seed', tag, 'wiese', 'winter')).not.toBe('schnee');
    expect(Array.from({ length: 500 }, (_, t) => wetterAt('seed', t, 'schnee', 'winter')).includes('schnee')).toBe(true);
  });

  it('ohne Jahreszeit bleibt das Wetter wie bisher; mit Jahreszeit stetig und aus der Wetteruhr', () => {
    for (let tag = 0; tag < 200; tag += 1) expect(wetterAt('s', tag)).toBe(wetterAt('s', tag, 'wiese', undefined));
    const t0 = utc(2027, 11, 3);
    let prev = wetterZustand('s', t0, 'wiese', true);
    for (let ms = 0; ms < 40 * WETTER_SLOT_MS; ms += 2_000) {
      const z = wetterZustand('s', t0 + ms, 'wiese', true);
      expect(Math.abs(z.wolken - prev.wolken)).toBeLessThan(0.15);
      expect(Math.abs(z.staerke - prev.staerke)).toBeLessThan(0.15);
      prev = z;
    }
    expect(wetterZustand('s', t0, 'wiese', true)).toEqual(wetterZustand('s', t0, 'wiese', true));
  });

  it('Schalter: Standard an, aus mit 0 oder aus', () => {
    expect(jahreszeitenEnabled(undefined)).toBe(true);
    expect(jahreszeitenEnabled({ search: '', hash: '' }, null)).toBe(true);
    expect(jahreszeitenEnabled({ search: '?jahreszeiten=0', hash: '' })).toBe(false);
    expect(jahreszeitenEnabled({ search: '', hash: '#/x?jahreszeiten=aus' })).toBe(false);
    expect(jahreszeitenEnabled({ search: '', hash: '' }, '0')).toBe(false);
    expect(jahreszeitenEnabled({ search: '?jahreszeiten=0', hash: '' }, '1')).toBe(false);
    expect(jahreszeitenEnabled({ search: '', hash: '' }, '1')).toBe(true);
  });
});
