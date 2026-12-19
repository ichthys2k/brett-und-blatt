import { describe, expect, it } from 'vitest';
import catalog from '../../../ui/src/audio/catalog.json';
import {
  UMGEBUNG_MAX_GLEICHZEITIG,
  UMGEBUNG_MAX_LAUTSTAERKE,
  UMGEBUNG_SWITCH_KEY,
  Umgebungsklang,
  dauerKanal,
  istMorgen,
  naechsteWasserDistanz,
  umgebungEnabled,
  type UmgebungEingang,
} from '../src/umgebungsklang';

const basis: UmgebungEingang = { jetztMs: 0, an: true, still: false, biom: 'schnee', nacht: false, wasserAbstand: null, imWasser: false, tiere: [] };
const mit = (p: Partial<UmgebungEingang>): UmgebungEingang => ({ ...basis, ...p });

/** Läuft Sekunde für Sekunde über `sekunden` und sammelt alles, was erklingt. */
function lauf(e: Partial<UmgebungEingang>, sekunden: number, rnd: () => number = () => 0.5, logik = new Umgebungsklang()) {
  const namen: string[] = [];
  const alle: { name: string; volume: number; t: number }[] = [];
  for (let t = 0; t <= sekunden; t += 1) {
    for (const k of logik.step(mit({ ...e, jetztMs: t * 1000 }), rnd)) {
      namen.push(k.name);
      alle.push({ ...k, t });
    }
  }
  return { namen, alle };
}

describe('Umgebungsklänge in Klötzchenland (3.H, #1851)', () => {
  it('Schalter ist standardmäßig an und geht mit ?umgebung=0 oder gespeichert 0 aus', () => {
    expect(UMGEBUNG_SWITCH_KEY).toBe('brett-und-blatt:umgebung');
    expect(umgebungEnabled({ search: '', hash: '' })).toBe(true);
    expect(umgebungEnabled({ search: '?umgebung=1', hash: '' })).toBe(true);
    expect(umgebungEnabled({ search: '', hash: '#/welt/kloetzchenland?umgebung=an' })).toBe(true);
    expect(umgebungEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(umgebungEnabled({ search: '?umgebung=0', hash: '' }, '1')).toBe(false);
  });

  it('alle dreizehn Namen stehen im Katalog', () => {
    for (const n of ['umgebung-grillen', 'umgebung-grillen-kurz', 'umgebung-froesche', 'umgebung-wind-wueste', 'wasser-bach', 'wasser-platschen', 'tier-kuh', 'tier-ente', 'tier-ziege', 'tier-hahn', 'umgebung-voegel', 'wetter-regen', 'kiste-auf']) {
      expect(Object.keys(catalog), n).toContain(n);
    }
  });

  it('Auswahl je Biom und Tageszeit', () => {
    expect(dauerKanal('wiese', true)).toBe('grillen');
    expect(dauerKanal('wald', true)).toBe('grillen');
    expect(dauerKanal('wiese', false)).toBe('voegel');
    expect(dauerKanal('wald', false)).toBe('voegel');
    expect(dauerKanal('schnee', false)).toBeNull();
    expect(dauerKanal('sumpf', false)).toBe('frosch');
    expect(dauerKanal('sumpf', true)).toBe('frosch');
    expect(dauerKanal('wueste', false)).toBe('wind');
    expect(dauerKanal('wueste', true)).toBe('wind');
    expect(dauerKanal('schnee', true)).toBeNull();
  });

  it('Grillen nachts in der Wiese alle 4 bis 10 Sekunden, am Tag nichts', () => {
    const nacht = lauf({ biom: 'wiese', nacht: true }, 60);
    expect(nacht.namen.length).toBeGreaterThanOrEqual(5);
    expect(nacht.namen.every((n) => n.startsWith('umgebung-grillen'))).toBe(true);
    for (let i = 1; i < nacht.alle.length; i += 1) {
      const dt = nacht.alle[i]!.t - nacht.alle[i - 1]!.t;
      expect(dt).toBeGreaterThanOrEqual(4);
      expect(dt).toBeLessThanOrEqual(10);
    }
    expect(lauf({ biom: 'wiese', nacht: false }, 60).namen.some((n) => n.startsWith('umgebung-grillen'))).toBe(false);
  });

  it('Vögel am Tag in Wiese und Wald, nachts und in der Wüste nicht', () => {
    const tag = lauf({ biom: 'wiese', nacht: false }, 120);
    expect(tag.namen.length).toBeGreaterThanOrEqual(6);
    expect(tag.namen.every((n) => n === 'umgebung-voegel')).toBe(true);
    expect(lauf({ biom: 'wald', nacht: false }, 60).namen).toContain('umgebung-voegel');
    expect(lauf({ biom: 'wiese', nacht: true }, 60).namen).not.toContain('umgebung-voegel');
    expect(lauf({ biom: 'schnee', nacht: false }, 60).namen).toEqual([]);
  });

  it('Regen folgt der Stärke: still ohne Regen, lauter bei starkem, Vögel schweigen dabei', () => {
    expect(lauf({ regen: 0 }, 60).namen.filter((n) => n === 'wetter-regen')).toEqual([]);
    expect(lauf({ regen: 0.05 }, 60).namen.filter((n) => n === 'wetter-regen')).toEqual([]);
    const schwach = lauf({ regen: 0.2 }, 60);
    const stark = lauf({ regen: 1 }, 60);
    expect(schwach.namen.every((n) => n === 'wetter-regen')).toBe(true);
    expect(stark.namen.length).toBeGreaterThanOrEqual(10);
    expect(stark.alle[0]!.volume).toBeGreaterThan(schwach.alle[0]!.volume);
    expect(stark.alle[0]!.volume).toBeLessThanOrEqual(UMGEBUNG_MAX_LAUTSTAERKE);
    // Aufhören: nach dem Regen kommt nichts mehr.
    const logik = new Umgebungsklang();
    lauf({ regen: 1 }, 20, () => 0.5, logik);
    const nachher: string[] = [];
    for (let t = 21; t <= 60; t += 1) for (const k of logik.step(mit({ regen: 0, nacht: true, biom: 'sumpf', jetztMs: t * 1000 }), () => 0.5)) nachher.push(k.name);
    expect(nachher).not.toContain('wetter-regen');
  });

  it('Hahn kräht gelegentlich am Morgen und mit nahem Hahn; nicht bei Regen', () => {
    expect(istMorgen(0.3)).toBe(true);
    expect(istMorgen(0.1)).toBe(false);
    expect(istMorgen(0.5)).toBe(false);
    const morgen = lauf({ biom: 'wiese', morgen: true }, 300);
    expect(morgen.namen.filter((n) => n === 'tier-hahn').length).toBeGreaterThanOrEqual(2);
    expect(morgen.alle.filter((k) => k.name === 'tier-hahn').every((k) => k.volume <= 0.3)).toBe(true);
    expect(lauf({ biom: 'wiese', morgen: false }, 300).namen).not.toContain('tier-hahn');
    expect(lauf({ biom: 'wiese', morgen: true, regen: 1 }, 300).namen).not.toContain('tier-hahn');
    expect(lauf({ tiere: [{ art: 'hahn', abstand: 3 }] }, 60).namen).toContain('tier-hahn');
    expect(lauf({ tiere: [{ art: 'hahn', abstand: 30 }] }, 60).namen).not.toContain('tier-hahn');
  });

  it('kurzes Zirpen kommt gelegentlich', () => {
    let z = 12345;
    const lcg = () => {
      z = (z * 1103515245 + 12345) % 2147483648;
      return z / 2147483648;
    };
    const r = lauf({ biom: 'wald', nacht: true }, 400, lcg);
    expect(r.namen).toContain('umgebung-grillen-kurz');
    expect(r.namen).toContain('umgebung-grillen');
  });

  it('Frösche im Sumpf Tag und Nacht, Wind in der Wüste sehr leise', () => {
    for (const nacht of [false, true]) {
      const r = lauf({ biom: 'sumpf', nacht }, 120);
      expect(r.namen.length).toBeGreaterThanOrEqual(8);
      expect(new Set(r.namen)).toEqual(new Set(['umgebung-froesche']));
    }
    const wind = lauf({ biom: 'wueste', nacht: false }, 120);
    expect(wind.namen.length).toBeGreaterThanOrEqual(6);
    expect(new Set(wind.namen)).toEqual(new Set(['umgebung-wind-wueste']));
    expect(Math.max(...wind.alle.map((k) => k.volume))).toBeLessThanOrEqual(0.2);
    expect(lauf({ biom: 'wueste', nacht: true }, 60).namen.length).toBeGreaterThan(0);
  });

  it('Schnee hat keine Dauerklänge', () => {
    expect(lauf({ biom: 'schnee', nacht: true }, 100).namen).toEqual([]);
  });

  it('Bach nur in der Nähe, leiser mit Abstand; Platschen genau einmal beim Eintauchen', () => {
    expect(lauf({ wasserAbstand: null }, 60).namen).toEqual([]);
    const nah = lauf({ wasserAbstand: 1 }, 60).alle;
    const fern = lauf({ wasserAbstand: 6 }, 60).alle;
    expect(nah.length).toBeGreaterThan(0);
    expect(nah[0]!.name).toBe('wasser-bach');
    expect(nah[0]!.volume).toBeGreaterThan(fern[0]!.volume);

    const l = new Umgebungsklang();
    const spritz: string[] = [];
    const wege: [number, boolean][] = [[0, false], [1, false], [2, true], [3, true], [4, true], [5, false], [6, true]];
    for (const [t, drin] of wege) for (const k of l.step(mit({ jetztMs: t * 5000, imWasser: drin }), () => 0.5)) if (k.name === 'wasser-platschen') spritz.push(`${t}`);
    expect(spritz).toEqual(['2', '6']);
  });

  it('Kuh und Ente nur mit nahem Tier der Art, höchstens alle 12 bis 25 Sekunden', () => {
    expect(lauf({ tiere: [] }, 100).namen).toEqual([]);
    expect(lauf({ tiere: [{ art: 'kuh', abstand: 9 }] }, 100).namen).toEqual([]);
    expect(lauf({ tiere: [{ art: 'schaf', abstand: 2 }] }, 100).namen).toEqual([]);
    const k = lauf({ tiere: [{ art: 'kuh', abstand: 3 }] }, 200).alle;
    expect(k.length).toBeGreaterThan(0);
    expect(new Set(k.map((x) => x.name))).toEqual(new Set(['tier-kuh']));
    for (let i = 1; i < k.length; i += 1) expect(k[i]!.t - k[i - 1]!.t).toBeGreaterThanOrEqual(12);
    expect(lauf({ tiere: [{ art: 'ente', abstand: 3 }] }, 100).namen.every((n) => n === 'tier-ente')).toBe(true);
    expect(lauf({ tiere: [{ art: 'ente', abstand: 3 }] }, 100).namen.length).toBeGreaterThan(0);
    expect(lauf({ tiere: [{ art: 'ziege', abstand: 3 }] }, 100).namen.every((n) => n === 'tier-ziege')).toBe(true);
    expect(lauf({ tiere: [{ art: 'ziege', abstand: 3 }] }, 100).namen.length).toBeGreaterThan(0);
  });

  it('nie lauter als 0,5 und höchstens zwei zugleich', () => {
    const l = new Umgebungsklang();
    let maxGleichzeitig = 0;
    let ends: number[] = [];
    for (let t = 0; t <= 600; t += 0.5) {
      const ks = l.step(
        mit({ jetztMs: t * 1000, biom: 'sumpf', nacht: true, wasserAbstand: 0.5, imWasser: Math.floor(t / 7) % 2 === 0, tiere: [{ art: 'kuh', abstand: 1 }, { art: 'ente', abstand: 1 }] }),
        () => 0.01,
      );
      ends = ends.filter((e) => e > t);
      for (const k of ks) {
        expect(k.volume).toBeLessThanOrEqual(UMGEBUNG_MAX_LAUTSTAERKE);
        expect(k.volume).toBeGreaterThan(0);
        ends.push(t + 4);
      }
      maxGleichzeitig = Math.max(maxGleichzeitig, ends.length);
    }
    expect(maxGleichzeitig).toBeLessThanOrEqual(UMGEBUNG_MAX_GLEICHZEITIG);
  });

  it('Schalter aus oder still: nichts', () => {
    expect(lauf({ an: false, biom: 'sumpf', wasserAbstand: 1, tiere: [{ art: 'kuh', abstand: 1 }] }, 100).namen).toEqual([]);
    expect(lauf({ still: true, biom: 'sumpf', imWasser: true, wasserAbstand: 1, tiere: [{ art: 'kuh', abstand: 1 }] }, 100).namen).toEqual([]);
  });

  it('nach der Stille geht es ohne Salve weiter', () => {
    const l = new Umgebungsklang();
    for (let t = 0; t < 60; t += 1) l.step(mit({ jetztMs: t * 1000, biom: 'sumpf', still: true }), () => 0.5);
    const danach = l.step(mit({ jetztMs: 60_000, biom: 'sumpf' }), () => 0.5);
    expect(danach.length).toBeLessThanOrEqual(1);
  });

  it('Wasserabstand im Würfel, nur bis zum Radius', () => {
    const wasserBei = (wx: number, wy: number, wz: number) => (x: number, y: number, z: number) => x === wx && y === wy && z === wz;
    expect(naechsteWasserDistanz([10.5, 5.5, 10.5], wasserBei(13, 5, 10))).toBeCloseTo(3);
    expect(naechsteWasserDistanz([10.5, 5.5, 10.5], wasserBei(10, 5, 17))).toBeNull();
    expect(naechsteWasserDistanz([10.5, 5.5, 10.5], wasserBei(10, 5, 16))).toBe(6);
    expect(naechsteWasserDistanz([10.5, 5.5, 10.5], () => false)).toBeNull();
  });
});
