import { describe, expect, it } from 'vitest';
import { GALOPP, KANTER, SCHRITT, STEHT, TEMPO, TRAB, ZU_TIEF, drehrate, hinZu, neuesPferd, reite, type Pferd, type PferdEreignis, type PferdLenkung, type PferdUmgebung } from '../src/pferd/reiten';
import { haltung } from '../src/pferd/haltung';

const WIESE: PferdUmgebung = { boden: () => 0, tiefe: () => 0, art: () => 'wiese', blockiert: () => false, grenze: 1000 };
const DT = 1 / 60;
const vor: PferdLenkung = { kurs: 0, schneller: false, langsamer: false, sprung: false };

function lauf(p: Pferd, l: PferdLenkung, sekunden: number, u = WIESE): PferdEreignis[] {
  const alle: PferdEreignis[] = [];
  for (let i = 0; i < Math.round(sekunden / DT); i += 1) alle.push(...reite(p, l, u, DT));
  return alle;
}
/** Losreiten und `n`-mal hochschalten. */
function imGang(n: number, u = WIESE): Pferd {
  const p = neuesPferd(0, 0, 0, 0);
  lauf(p, vor, DT, u);
  for (let i = 0; i < n; i += 1) reite(p, { ...vor, schneller: true }, u, DT);
  lauf(p, vor, 4, u);
  return p;
}

describe('Reitpferd', () => {
  it('läuft im Süden über die Grenze der anderen Ränder hinaus bis zur Südgrenze (Bodensee)', () => {
    const u: PferdUmgebung = { ...WIESE, grenze: 2980, sued: 3480 };
    const p = neuesPferd(0, 0, 2960, 0);
    lauf(p, vor, 60, u);
    expect(p.z).toBeGreaterThan(3000);
    expect(p.z).toBeLessThanOrEqual(3480);
  });

  it('geht im Schritt los und läuft je Antippen eine Gangart schneller', () => {
    expect(imGang(0).v).toBeCloseTo(TEMPO[SCHRITT], 1);
    expect(imGang(1).v).toBeCloseTo(TEMPO[TRAB], 1);
    expect(imGang(2).v).toBeCloseTo(TEMPO[KANTER], 1);
    expect(imGang(3).v).toBeCloseTo(TEMPO[GALOPP], 1);
  });

  it('läuft ohne Eingabe aus und bleibt stehen', () => {
    const p = imGang(2);
    lauf(p, { ...vor, kurs: null }, 4);
    expect(p.v).toBe(0);
    expect(p.gang).toBe(STEHT);
  });

  it('dreht im Galopp in weitem Bogen und bremst, wenn man zurückzieht', () => {
    expect(drehrate(0)).toBeGreaterThan(drehrate(TEMPO[GALOPP]) * 3);
    const p = imGang(3);
    reite(p, { ...vor, kurs: Math.PI / 2 }, WIESE, 1);
    expect(p.yaw).toBeCloseTo(drehrate(TEMPO[GALOPP]), 1);
    const q = imGang(3);
    lauf(q, { ...vor, kurs: Math.PI }, 0.5);
    expect(q.yaw).toBe(0);
    expect(q.v).toBeLessThan(TEMPO[GALOPP] - 5);
  });

  it('verliert im Galopp die Puste, fällt in den Trab und erholt sich', () => {
    const p = imGang(3);
    const e = lauf(p, vor, 26);
    expect(e).toContain('erschoepft');
    expect(p.gang).toBe(TRAB);
    reite(p, { ...vor, schneller: true }, WIESE, DT);
    expect(p.gang).toBe(TRAB);
    lauf(p, { ...vor, kurs: null }, 6);
    expect(p.erschoepft).toBe(false);
  });

  it('ist auf Wegen schneller, im Sand langsamer', () => {
    expect(imGang(3, { ...WIESE, art: () => 'weg' }).v).toBeGreaterThan(TEMPO[GALOPP]);
    expect(imGang(3, { ...WIESE, art: () => 'sand' }).v).toBeLessThan(TEMPO[GALOPP]);
  });

  it('bleibt vor tiefem Wasser, steilem Hang, Abbruch und Mauer stehen', () => {
    const faelle: [string, PferdUmgebung][] = [
      ['wasser', { ...WIESE, tiefe: (_x, z) => (z > 10 ? ZU_TIEF + 0.5 : 0) }],
      ['steil', { ...WIESE, boden: (_x, z) => (z > 10 ? (z - 10) * 2 : 0) }],
      ['kante', { ...WIESE, boden: (_x, z) => (z > 10 ? -(z - 10) * 4 : 0) }],
      ['hindernis', { ...WIESE, blockiert: (_x, z) => z > 10 }],
    ];
    for (const [art, u] of faelle) {
      const p = neuesPferd(0, 0, 0, 0);
      const e = lauf(p, vor, 8, u);
      expect(p.z, art).toBeLessThan(11);
      expect(p.v, art).toBe(0);
      expect(e.filter((x) => x === art), art).toHaveLength(1);
    }
  });

  it('springt aus dem Kanter über Niedriges, aus dem Schritt nicht', () => {
    // Ein 0,9 m hoher Stamm quer bei z = 40.
    const u: PferdUmgebung = { ...WIESE, blockiert: (_x, z, r, unten) => unten < 0.9 && Math.abs(z - 40) < 0.1 + r };
    const p = neuesPferd(0, 0, 0, 0);
    lauf(p, vor, DT, u);
    reite(p, { ...vor, schneller: true }, u, DT);
    reite(p, { ...vor, schneller: true }, u, DT);
    let gesprungen = false;
    for (let i = 0; i < 600; i += 1) {
      const e = reite(p, { ...vor, sprung: !gesprungen && p.z > 40 - 3.5 }, u, DT);
      if (e.includes('sprung')) gesprungen = true;
    }
    expect(p.z).toBeGreaterThan(50);
    const langsam = neuesPferd(0, 0, 30, 0);
    lauf(langsam, { ...vor, sprung: true }, 6, u);
    expect(langsam.luft).toBe(false);
    expect(langsam.z).toBeLessThan(40);
  });

  it('kommt von selbst heran und bleibt daneben stehen', () => {
    const p = neuesPferd(0, 0, -30, 0);
    for (let i = 0; i < 900; i += 1) reite(p, hinZu(p, 0, 0, 2.6), WIESE, DT);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(3.2);
    expect(p.v).toBeLessThan(0.6);
  });

  it('meldet Hufschläge im Takt', () => {
    const p = imGang(1);
    const huf = lauf(p, vor, 2).filter((e) => e === 'huf').length;
    expect(huf).toBeGreaterThanOrEqual(5);
    expect(huf).toBeLessThanOrEqual(7);
  });

  it('liefert für jede Gangart endliche Gelenkwinkel', () => {
    for (const gang of [0, 1, 2, 3, 4] as const) {
      for (let t = 0; t < 1; t += 0.05) {
        const h = haltung(gang, t, t * 20, false, true);
        for (const w of [...Object.values(h.beine).flat(), h.hals, h.kopf, h.schweif, h.wippen, h.nicken]) expect(Math.abs(w)).toBeLessThan(2.5);
      }
    }
  });
});
