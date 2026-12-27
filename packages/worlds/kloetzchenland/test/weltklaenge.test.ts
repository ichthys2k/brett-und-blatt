import { describe, expect, it } from 'vitest';
import { soundCatalog } from '@brett-und-blatt/ui';
import {
  SCHRITT_MIN_MS,
  SCHRITT_STRECKE,
  Schritte,
  ABBAU_VARIANTEN,
  ErzFolge,
  abbauKlangOf,
  abbauStoffOf,
  schrittKlangOf,
  setzKlangOf,
  tuerKlangOf,
  untergrundOf,
  weltKlangFilter,
  weltklaengeEnabled,
  type SchrittEingang,
} from '../src/weltklaenge';

const basis: SchrittEingang = { jetztMs: 0, an: true, still: false, pos: [0, 5, 0], grounded: true, imWasser: false };

describe('Schalter', () => {
  it('ist standardmäßig an und lässt sich abschalten', () => {
    expect(weltklaengeEnabled(undefined)).toBe(true);
    expect(weltklaengeEnabled({ search: '?weltklaenge=0', hash: '' })).toBe(false);
    expect(weltklaengeEnabled({ search: '', hash: '#/x?weltklaenge=aus' })).toBe(false);
    expect(weltklaengeEnabled({ search: '', hash: '' }, '0')).toBe(false);
    expect(weltklaengeEnabled({ search: '?weltklaenge=1', hash: '' }, '0')).toBe(true);
  });
});

describe('Untergrund und Klangwahl', () => {
  it('ordnet Blöcke Untergründen zu', () => {
    expect(untergrundOf('gras')).toBe('gras');
    expect(untergrundOf('laub')).toBe('gras');
    expect(untergrundOf('erde')).toBe('erde');
    expect(untergrundOf('stein')).toBe('stein');
    expect(untergrundOf('erz')).toBe('stein');
    expect(untergrundOf('planken')).toBe('holz');
    expect(untergrundOf('sand')).toBe('sand');
    expect(untergrundOf('schnee')).toBe('schnee');
    expect(untergrundOf('treppe-pflaster')).toBe('stein');
    expect(untergrundOf('halbstufe-planken')).toBe('holz');
    expect(untergrundOf(null)).toBe('gras');
    expect(untergrundOf('unbekannt')).toBe('gras');
  });

  it('wählt Schritte je Untergrund, Rest ist Gras', () => {
    expect(schrittKlangOf('stein')).toBe('schritt-stein');
    expect(schrittKlangOf('dunkelholz')).toBe('schritt-holz');
    expect(schrittKlangOf('sand')).toBe('schritt-sand');
    expect(schrittKlangOf('schnee')).toBe('schritt-schnee');
    expect(schrittKlangOf('erde')).toBe('schritt-gras');
    expect(schrittKlangOf('wolle-rot')).toBe('schritt-gras');
  });

  it('wählt Schlag und Bruch nach Material', () => {
    const stoffe: Record<string, string> = { stein: 'stein', pflaster: 'stein', erz: 'erz', holz: 'holz', planken: 'holz', erde: 'erde', gras: 'erde', sand: 'sand', schnee: 'sand', laub: 'laub', 'wolle-rot': 'laub', glas: 'glas', eis: 'glas' };
    for (const [key, stoff] of Object.entries(stoffe)) expect(abbauStoffOf(key), key).toBe(stoff);
    expect(abbauKlangOf('stein', 'schlag', () => 0)).toBe('abbau-schlag-stein-b');
    expect(abbauKlangOf('erde', 'schlag', () => 0.99)).toBe('abbau-schlag-erde-a');
    expect(abbauKlangOf('erz', 'bruch', () => 0.99)).toBe('abbau-bruch-erz-c');
  });

  it('kennt jede Abbau-Variante im Katalog', () => {
    for (const art of ['schlag', 'bruch'] as const)
      for (const [stoff, liste] of Object.entries(ABBAU_VARIANTEN[art]))
        for (const n of liste) expect(Object.hasOwn(soundCatalog, `abbau-${art}-${stoff}-${n}`), `${art} ${stoff} ${n}`).toBe(true);
  });

  it('lässt Erz in Folge höher klingen', () => {
    const f = new ErzFolge();
    expect(f.bruch('erz', 0)).toBe(1);
    expect(f.bruch('erz', 2000)).toBeCloseTo(1.07);
    expect(f.bruch('stein', 2500)).toBe(1);
    expect(f.bruch('erz', 4000)).toBeCloseTo(1.14);
    expect(f.bruch('erz', 20000)).toBe(1);
  });

  it('setzt Stein hart und alles Weiche weich', () => {
    expect(setzKlangOf('stein')).toBe('stein-setzen');
    expect(setzKlangOf('pflaster')).toBe('stein-setzen');
    for (const k of ['holz', 'erde', 'gras', 'sand', 'schnee', 'laub']) expect(setzKlangOf(k), k).toBe('block-setzen');
  });

  it('unterscheidet Tür auf und zu', () => {
    expect(tuerKlangOf(true)).toBe('tuer-auf');
    expect(tuerKlangOf(false)).toBe('tuer-zu');
  });

  it('kennt alle Namen im Katalog', () => {
    const namen = ['schritt-gras', 'schritt-stein', 'schritt-holz', 'schritt-sand', 'schritt-schnee', 'block-setzen', 'basteln-fertig', 'tuer-auf', 'tuer-zu', 'kiste-zu', 'kiste-auf', 'tier-ziege', 'kenney-abbauen-holz'];
    for (const n of namen) expect(Object.hasOwn(soundCatalog, n), n).toBe(true);
  });
});

describe('Filter bei ausgeschaltetem Schalter', () => {
  it('lässt alles durch, wenn an', () => {
    expect(weltKlangFilter('schritt-gras', true)).toBe('schritt-gras');
    expect(weltKlangFilter('block-setzen', true)).toBe('block-setzen');
  });
  it('führt neue Namen auf stein-setzen zurück oder verwirft sie', () => {
    expect(weltKlangFilter('block-setzen', false)).toBe('stein-setzen');
    expect(weltKlangFilter('abbau-schlag-erde-a', false)).toBe('stein-setzen');
    expect(weltKlangFilter('abbau-bruch-erz-b', false)).toBe('stein-fallen');
    expect(weltKlangFilter('tuer-zu', false)).toBe('stein-setzen');
    expect(weltKlangFilter('schritt-holz', false)).toBeNull();
    expect(weltKlangFilter('kiste-zu', false)).toBeNull();
    expect(weltKlangFilter('kiste-auf', false)).toBeNull();
  });
  it('lässt fremde Namen immer durch', () => {
    expect(weltKlangFilter('stein-fallen', false)).toBe('stein-fallen');
    expect(weltKlangFilter('tier-kuh', false)).toBe('tier-kuh');
  });
});

describe('Schrittakt', () => {
  const lauf = (s: Schritte, von: number, bis: number, schritt: number, extra: Partial<SchrittEingang> = {}, dtMs = 100): number => {
    let n = 0;
    let t = von;
    for (let x = von; x <= bis; x += schritt) {
      if (s.step({ ...basis, ...extra, jetztMs: (t += dtMs), pos: [x, 5, 0] })) n += 1;
    }
    return n;
  };

  it('gibt Schritte nach Strecke, nicht nach Zeit', () => {
    const s = new Schritte();
    // 0,5 Blöcke je Bild über 21 Blöcke: etwa zehn Schritte.
    const n = lauf(s, 0, 21, 0.5);
    expect(n).toBeGreaterThanOrEqual(9);
    expect(n).toBeLessThanOrEqual(11);
  });

  it('bleibt beim Stehen still', () => {
    const s = new Schritte();
    let n = 0;
    for (let i = 0; i < 100; i += 1) if (s.step({ ...basis, jetztMs: i * 100 })) n += 1;
    expect(n).toBe(0);
  });

  it('bleibt in der Luft und im Wasser still', () => {
    expect(lauf(new Schritte(), 0, 20, 0.5, { grounded: false })).toBe(0);
    expect(lauf(new Schritte(), 0, 20, 0.5, { imWasser: true })).toBe(0);
  });

  it('bleibt bei Stille und ausgeschaltet still', () => {
    expect(lauf(new Schritte(), 0, 20, 0.5, { still: true })).toBe(0);
    expect(lauf(new Schritte(), 0, 20, 0.5, { an: false })).toBe(0);
    expect(lauf(new Schritte(), 0, 20, 0.5, { traegt: true })).toBe(0);
  });

  it('zählt ein Versetzen (Teleport) nicht als Strecke', () => {
    const s = new Schritte();
    s.step({ ...basis, jetztMs: 0, pos: [0, 5, 0] });
    expect(s.step({ ...basis, jetztMs: 100, pos: [500, 5, 0] })).toBeNull();
  });

  it('hält den Mindestabstand ein und bleibt leise', () => {
    const s = new Schritte();
    const zeiten: number[] = [];
    let x = 0;
    for (let t = 0; t < 5000; t += 16) {
      x += 0.3; // sehr schnell: 18 Blöcke je Sekunde
      const k = s.step({ ...basis, jetztMs: t, pos: [x, 5, 0] }, () => 1);
      if (k) {
        zeiten.push(t);
        expect(k.volume).toBeLessThanOrEqual(0.35);
      }
    }
    for (let i = 1; i < zeiten.length; i += 1) expect(zeiten[i]! - zeiten[i - 1]!).toBeGreaterThanOrEqual(SCHRITT_MIN_MS);
    expect(SCHRITT_STRECKE).toBeGreaterThan(1);
  });

  it('beginnt nach reset neu', () => {
    const s = new Schritte();
    lauf(s, 0, 5, 0.5);
    s.reset();
    expect(s.step({ ...basis, jetztMs: 9999, pos: [100, 5, 0] })).toBeNull();
  });
});
