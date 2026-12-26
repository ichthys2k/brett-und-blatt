import { WORK_SITES, siteFingerprint } from '@brett-und-blatt/fabrik';
import { ORTSCHAFTEN, TRASSEN, TRASSE_STREIFEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { FLAECHE, ZU_FUSS } from '../src/console/echazwerk/flaeche';
import { hausGeometrie } from '../src/console/echazwerk/haeuser';
import { Ort, neueFabrik, stueckVon } from '../src/console/echazwerk/ort';
import { kurve, punktAufStrang, pxJeFeld, stufeFuer, wegDerWare, type Stufe } from '../src/console/echazwerk/stufen';
import { parseRoute } from '../src/lib/router';

const alleStuecke = new Set(Array.from({ length: 64 }, (_, i) => i));

describe('Echazwerk: Baufläche', () => {
  it('passt genau zum Werkort des Kerns und lässt den Bahnstreifen frei', () => {
    const spec = WORK_SITES.find((s) => s.key === 'pfullingen')!;
    expect([FLAECHE.x1 - FLAECHE.x0, FLAECHE.z1 - FLAECHE.z0]).toEqual([spec.width, spec.height]);
    for (const t of TRASSEN) {
      for (let i = 0; i + 1 < t.punkte.length; i++) {
        const [[ax, az], [bx, bz]] = [t.punkte[i]!, t.punkte[i + 1]!];
        for (let k = 0; k <= 200; k++) {
          const [x, z] = [ax + ((bx - ax) * k) / 200, az + ((bz - az) * k) / 200];
          const abstand = Math.hypot(Math.max(FLAECHE.x0 - x, 0, x - FLAECHE.x1), Math.max(FLAECHE.z0 - z, 0, z - FLAECHE.z1));
          expect(abstand, t.id).toBeGreaterThan(TRASSE_STREIFEN / 2);
        }
      }
    }
    const ort = ORTSCHAFTEN.find((o) => o.id === 'pfullingen')!;
    expect(ort.z + ort.halb).toBeLessThanOrEqual(FLAECHE.z0);
    expect(ZU_FUSS.z).toBeLessThan(FLAECHE.z0);
  });

  it('hat unverlinkte Adressen für Bauansicht und Fußweg', () => {
    expect(parseRoute('#/echazwerk?technik=1')).toEqual({ name: 'echazwerk' });
    expect(parseRoute('#/welt/mutschelbach?allein=1&echazwerk=1')).toMatchObject({ name: 'world', allein: true, echazwerk: true });
    expect(parseRoute('#/welt/mutschelbach')).not.toHaveProperty('echazwerk');
  });
});

describe('Echazwerk: Werkort im Arbeitsfaden', () => {
  it('lädt genau den gesicherten Stand und rechnet gleich weiter', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    ort.rechne(ort.site.tick + 137, Infinity);
    const zweiter = Ort.laden(ort.sichern());
    if (!(zweiter instanceof Ort)) throw new Error(zweiter);
    expect(siteFingerprint(zweiter.site)).toBe(siteFingerprint(ort.site));
    for (const o of [ort, zweiter]) o.rechne(o.site.tick + 400, Infinity);
    expect(siteFingerprint(zweiter.site)).toBe(siteFingerprint(ort.site));
    expect(Ort.laden({ kopf: '{' })).toBe('kaputt');
  });

  it('hält sich an das Zeitbudget und holt den Rest später', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const start = ort.site.tick;
    let zeit = 0;
    ort.rechne(start + 100, 5, () => zeit++);
    expect(ort.site.tick).toBe(start + 5);
  });

  it('schickt jede Ware genau einmal und nur für sichtbare Stücke', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const zaehle = (zeilen: Int32Array): number => {
      let n = 0;
      for (let i = 0; i < zeilen.length; i += 3 + zeilen[i + 1]!) n += zeilen[i + 1]!;
      return n;
    };
    expect(zaehle(ort.lauf(alleStuecke).zeilen)).toBe(ort.puls().waren);
    const einStueck = zaehle(ort.lauf(new Set([stueckVon(32, 128)])).zeilen);
    expect(einStueck).toBeGreaterThan(0);
    expect(einStueck).toBeLessThan(ort.puls().waren);
    expect(ort.lauf(new Set()).zeilen).toHaveLength(0);
  });

  it('baut eine Kette dazu und nimmt sie zurück', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const vorher = ort.bau();
    expect(ort.nimmZurueck()).toBe(false);
    expect(ort.baueDazu()).toBe(true);
    expect(ort.bau().gebaeude).toHaveLength(vorher.gebaeude.length + 9);
    expect(ort.nimmZurueck()).toBe(true);
    const nachher = ort.bau();
    expect(nachher.spuren).toEqual(vorher.spuren);
    expect(nachher.gebaeude).toHaveLength(vorher.gebaeude.length);
    expect(nachher.fassung).toBeGreaterThan(vorher.fassung);
  });

  it('meldet, wenn auf der vollen Fläche nichts mehr passt', () => {
    const ort = new Ort(neueFabrik('gross'));
    expect(ort.site.machines).toBe(600);
    expect(ort.baueDazu()).toBe(false);
  });
});

describe('Echazwerk: Bild', () => {
  it('wählt die Stufe nach der Größe eines Felds und schaltet träge zurück', () => {
    expect([40, 20, 5].map((px) => stufeFuer(px))).toEqual([0, 1, 2]);
    expect(stufeFuer(34, 0)).toBe(0);
    expect(stufeFuer(34, 1)).toBe(1);
    expect(stufeFuer(11, 1)).toBe(1);
    expect(pxJeFeld(10, 800, 45)).toBeCloseTo(96.6, 1);
  });

  it('führt Waren ohne Sprung über Kurven, Brücken und von Strang zu Strang', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const bau = ort.bau();
    const p: [number, number, number] = [0, 0, 0];
    for (const s of bau.straenge) {
      let vorher: number[] | null = null;
      for (let weg = 0; weg <= s.spuren.length; weg += 0.05) {
        punktAufStrang(s, bau.spuren, bau.breite, weg, p);
        if (vorher) expect(Math.hypot(p[0] - vorher[0]!, p[2] - vorher[2]!)).toBeLessThan(0.08);
        if (vorher) expect(Math.abs(p[1] - vorher[1]!)).toBeLessThan(0.1);
        vorher = [...p];
      }
    }
    // Kurve von Süden nach Osten: beginnt an der Südkante, endet an der Ostkante.
    const spuren = new Uint8Array(18);
    spuren[8] = 1;
    const s = { taktJeFeld: 10, eintritt: 3, spuren: [8] };
    punktAufStrang(s, spuren, 3, 0, p);
    expect([p[0], p[2]].map((v) => Math.round(v * 100) / 100)).toEqual([1.5, 2]);
    punktAufStrang(s, spuren, 3, 1, p);
    expect([p[0], p[2]].map((v) => Math.round(v * 100) / 100)).toEqual([2, 1.5]);
    expect([kurve(0, 0), kurve(3, 0), kurve(1, 0)]).toEqual([0, 1, -1]);
  });

  it('lässt wartende Waren mit einem Feld Abstand stehen', () => {
    expect(wegDerWare(5, 10, 0, 999, 999)).toBe(5);
    expect(wegDerWare(5, 10, 1, 999, 999)).toBe(4);
    expect(wegDerWare(5, 10, 0, 999, 0)).toBe(4);
    expect(wegDerWare(5, 10, 0, 20, 999)).toBe(2);
  });

  it('hält die Dreiecke je Haus im Budget des Plans', () => {
    const grenze: Record<Stufe, number> = { 0: 800, 1: 150, 2: 40 };
    for (let type = 0; type < 30; type++) {
      for (const stufe of [0, 1, 2] as const) {
        const n = hausGeometrie(type, stufe).getAttribute('position').count / 3;
        expect(n, `${type}/${stufe}`).toBeGreaterThan(0);
        expect(n, `${type}/${stufe}`).toBeLessThanOrEqual(grenze[stufe]);
      }
    }
  });
});
