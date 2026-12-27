import { BUILDING, BUILDINGS, WORK_SITES, createFactory, createSite, siteFingerprint, warePosition, type BuildingKey } from '@brett-und-blatt/fabrik';
import { ORTSCHAFTEN, TRASSEN, TRASSE_STREIFEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { Bauer } from '../src/console/echazwerk/bauer';
import { ABSICHTEN, HINWEISE_CONTROLLER } from '../src/console/echazwerk/bedienung';
import { FLAECHE, ZU_FUSS } from '../src/console/echazwerk/flaeche';
import { hausGeometrie } from '../src/console/echazwerk/haeuser';
import { koerperVon } from '../src/console/echazwerk/koerper';
import { Ort, neueFabrik, stueckVon } from '../src/console/echazwerk/ort';
import { STUECK } from '../src/console/echazwerk/protokoll';
import { kurve, punktAufStrang, pxJeFeld, stufeFuer, wegDerWare, type Stufe } from '../src/console/echazwerk/stufen';
import { SPEC, bauplatz } from '../src/console/echazwerk/zug';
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
});

describe('Echazwerk: Bauen', () => {
  const feld = (x: number, y: number): number => y * SPEC.width + x;
  /** Bauansicht und Arbeitsfaden im Kleinen: Was die Hand schickt, baut der Ort sofort. */
  const werkstatt = () => {
    const ort = new Ort(createFactory([createSite(SPEC)]));
    const gruende: string[] = [];
    const bauer = new Bauer((zug) => {
      const grund = ort.baue(zug);
      if (grund) gruende.push(grund);
      neu();
    });
    const neu = (): void => bauer.setzePlot(bauplatz(ort.bau(), SPEC));
    neu();
    const zieh = (...ecken: [number, number][]): void => {
      bauer.druecke(feld(...ecken[0]!));
      for (const [x, y] of ecken) bauer.ziehe(feld(x, y), x + 0.5, y + 0.5);
      bauer.lasseLos(feld(...ecken.at(-1)!));
    };
    const haus = (key: BuildingKey, x: number, y: number, ware = -1): void => {
      bauer.nimm({ art: 'haus', type: BUILDING[key], ware });
      bauer.tippe(feld(x, y));
    };
    return { ort, bauer, gruende, zieh, haus, neu };
  };

  it('baut von Hand eine Kette, die liefert, und nimmt alles zurück und wieder vor', () => {
    const { ort, bauer, zieh, haus, neu, gruende } = werkstatt();
    haus('field', 2, 2);
    haus('mill', 8, 2);
    haus('target', 14, 2);
    bauer.nimm({ art: 'bahn' });
    zieh([3, 2], [8, 2]);
    // Mit Antippen von Anfang und Ende, der Weg findet sich selbst.
    bauer.tippe(feld(9, 2));
    bauer.tippe(feld(14, 3));
    expect(bauer.text).toMatch(/noch einmal/);
    bauer.tippe(feld(14, 3));
    expect(ort.bau().gebaeude).toHaveLength(3);
    ort.rechne(ort.site.tick + 2400, Infinity);
    expect(ort.puls().geliefert).toBeGreaterThan(3);
    expect(ort.puls().zurueck).toBe(5);
    const fertig = ort.bau();
    for (let i = 0; i < 5; i++) expect(ort.nimmZurueck()).toBeNull();
    expect(ort.nimmZurueck()).toMatch(/nichts/);
    expect(ort.bau().gebaeude).toHaveLength(0);
    for (let i = 0; i < 5; i++) expect(ort.wiederhole()).toBeNull();
    expect(ort.bau().spuren).toEqual(fertig.spuren);
    expect(ort.bau().gebaeude).toEqual(fertig.gebaeude);
    neu();
    expect(gruende).toEqual([]);
  });

  it('zeigt das Geisterbild und nennt den Grund, wenn etwas nicht geht', () => {
    const { ort, bauer, haus, zieh } = werkstatt();
    haus('mill', 4, 4);
    bauer.nimm({ art: 'haus', type: BUILDING.oven, ware: -1 });
    bauer.setzeZeiger(feld(20, 20));
    expect(bauer.vorschau.haeuser).toEqual([{ type: BUILDING.oven, at: feld(20, 20), geht: true }]);
    // Es rückt zur Seite, solange es das Feld noch bedeckt; mitten auf der Mühle geht es nicht.
    bauer.setzeZeiger(feld(4, 4));
    expect(bauer.vorschau.haeuser[0]).toMatchObject({ geht: false });
    expect(bauer.tippe(feld(4, 4))).toBe(false);
    expect(bauer.text).toMatch(/kein Platz/);
    bauer.setzeZeiger(feld(127, 127));
    expect(bauer.vorschau.haeuser[0]).toEqual({ type: BUILDING.oven, at: feld(126, 126), geht: true });

    bauer.nimm({ art: 'bahn' });
    zieh([1, 4], [3, 4], [3, 1]);
    haus('field', 10, 4);
    bauer.nimm({ art: 'bahn' });
    zieh([8, 4], [11, 4]);
    expect(bauer.text).toBe('Eine Quelle nimmt nichts an.');
    expect(bauer.vorschau.bahn).toHaveLength(2);
    expect(bauer.vorschau.falsch).toEqual([]);
    const vorher = ort.bau().spuren.filter(Boolean).length;
    bauer.baueEntwurf();
    expect(ort.bau().spuren.filter(Boolean).length).toBe(vorher + 2);
  });

  it('dreht Bahnfelder, kehrt Brücken um und reißt Gewischtes in einem Zug ab', () => {
    const { ort, bauer, haus, zieh } = werkstatt();
    bauer.nimm({ art: 'bahn' });
    zieh([2, 5], [6, 5]);
    zieh([4, 3], [4, 7]);
    const spur = (x: number, y: number, oben = 0): number => ort.site.lanes[feld(x, y) * 2 + oben]!;
    expect(spur(4, 5, 1)).toBe(2);
    bauer.nimm({ art: 'drehen' });
    bauer.tippe(feld(2, 5));
    expect(spur(2, 5)).toBe(2);
    bauer.tippe(feld(4, 5));
    expect([spur(4, 5), spur(4, 5, 1)]).toEqual([1, 4]);
    haus('mill', 10, 5);
    bauer.nimm({ art: 'drehen' });
    expect(bauer.tippe(feld(10, 5))).toBe(false);
    expect(bauer.text).toMatch(/jeder Seite/);
    const vorher = ort.puls().zurueck;
    bauer.nimm({ art: 'abreissen' });
    zieh([2, 5], [3, 5], [4, 5], [5, 5], [6, 5], [10, 5]);
    expect(ort.bau().gebaeude).toHaveLength(0);
    expect(ort.puls().zurueck).toBe(vorher + 1);
    expect(bauer.tippe(feld(50, 50))).toBe(false);
  });

  it('verwirft mit dem zweiten Finger, ohne zu bauen', () => {
    const { ort, bauer } = werkstatt();
    bauer.nimm({ art: 'bahn' });
    bauer.druecke(feld(2, 2));
    bauer.ziehe(feld(5, 2), 5.5, 2.5);
    expect(bauer.vorschau.bahn).toHaveLength(4);
    expect(bauer.verwirf()).toBe(true);
    bauer.lasseLos(feld(5, 2));
    expect(ort.site.belts).toBe(0);
    expect(bauer.verwirf()).toBe(false);
  });

  it('plant auf der vollen Fläche schnell genug für den Finger', () => {
    const plot = bauplatz(new Ort(neueFabrik('gross')).bau(), SPEC);
    const bauer = new Bauer(() => {});
    bauer.setzePlot(plot);
    bauer.nimm({ art: 'bahn' });
    bauer.druecke(feld(0, 126));
    const start = performance.now();
    for (let x = 1; x < 60; x++) bauer.ziehe(feld(x, 126), x + 0.5, 126.5);
    expect((performance.now() - start) / 60).toBeLessThan(16);
  });
});

describe('Echazwerk: Zu Fuß', () => {
  it('stellt jedes Haus an seinen Platz, lässt freie Felder und Bahnen offen', () => {
    const bau = new Ort(neueFabrik('echazwerk')).bau();
    const koerper = koerperVon(bau);
    expect(koerper.length).toBeGreaterThan(80);
    const belegt = new Set(bau.gebaeude.flatMap(({ type, at }) => {
      const { width, height } = BUILDINGS[type]!;
      return Array.from({ length: width * height }, (_, i) => at + (i % width) + Math.floor(i / width) * bau.breite);
    }));
    for (const k of koerper) {
      expect(k.y1).toBeGreaterThan(0.45);
      expect(belegt.has(Math.floor((k.z0 + k.z1) / 2 - FLAECHE.z0) * bau.breite + Math.floor((k.x0 + k.x1) / 2 - FLAECHE.x0))).toBe(true);
      for (let x = Math.floor(k.x0 - FLAECHE.x0 + 1e-6); x < k.x1 - FLAECHE.x0 - 1e-6; x++) {
        for (let z = Math.floor(k.z0 - FLAECHE.z0 + 1e-6); z < k.z1 - FLAECHE.z0 - 1e-6; z++) expect(belegt.has(z * bau.breite + x)).toBe(true);
      }
    }
    // Am Startpunkt steht nichts im Weg.
    expect(koerper.some((k) => ZU_FUSS.x > k.x0 - 1 && ZU_FUSS.x < k.x1 + 1 && ZU_FUSS.z > k.z0 - 1 && ZU_FUSS.z < k.z1 + 1)).toBe(false);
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

  it('baut mit Steuerkreuz und A dasselbe wie mit dem Finger', () => {
    const ort = new Ort(createFactory([createSite(SPEC)]));
    const bauer = new Bauer((zug) => {
      expect(ort.baue(zug)).toBeNull();
      bauer.setzePlot(bauplatz(ort.bau(), SPEC));
    });
    const plot = bauplatz(ort.bau(), SPEC);
    bauer.setzePlot(plot);
    bauer.setzeQuelle('gamepad');
    bauer.nimm({ art: 'bahn' });
    // Freier Streifen am Südrand der Fläche.
    const start = 120 * plot.width + 60;
    bauer.setzeZeiger(start);
    expect(bauer.tippe(start)).toBe(true);
    for (const intent of ['right', 'right', 'down', 'up', 'down'] as const) {
      const h = ABSICHTEN[intent]!;
      if (h.art === 'schritt') bauer.schritt(h.dir);
    }
    // Ein Schritt zurück nimmt das letzte Feld wieder weg.
    expect(bauer.entwurf).toEqual([start, start + 1, start + 2, start + 2 + plot.width]);
    expect(bauer.text).toContain('Mit A bauen');
    expect(bauer.tippe(bauer.zeiger!)).toBe(true);
    expect(bauer.entwurf).toBeNull();
    const { lanes } = bauplatz(ort.bau(), SPEC);
    for (const f of [start, start + 1, start + 2, start + 2 + plot.width]) expect(lanes[f * 2]).not.toBe(0);
  });

  it('hat für jede Taste des Controllers eine Handlung und nennt sie in der Tastenleiste', () => {
    for (const i of ['up', 'down', 'left', 'right', 'confirm', 'cancel', 'inspect', 'secondary', 'zonePrev', 'zoneNext', 'scrollUp', 'scrollDown'] as const) expect(ABSICHTEN[i], i).toBeDefined();
    expect(HINWEISE_CONTROLLER.map((h) => h.key).join('/')).toBe('A/B/X/Y/LB/RB/LT/RT');
  });

  it('lässt wartende Waren mit einem Feld Abstand stehen', () => {
    expect(wegDerWare(5, 10, 0, 999, 999)).toBe(5);
    expect(wegDerWare(5, 10, 1, 999, 999)).toBe(4);
    expect(wegDerWare(5, 10, 0, 999, 0)).toBe(4);
    expect(wegDerWare(5, 10, 0, 20, 999)).toBe(2);
    // Das Bild hinkt dem Austritt hinterher: Die nächste Ware wartet, statt ein Stück zurückzuspringen.
    expect(wegDerWare(5, 10, 0, 999, -2)).toBe(4);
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

describe('Echazwerk: gestaute Waren liegen still', () => {
  /** Wo die Bühne die Waren eines Strangs zeichnet, `seit` Takte nach dem Stand. */
  const orte = (ort: Ort, stueckzahl: number, nummer: number, seit: number): number[] => {
    const bau = ort.bau();
    const { zeilen } = ort.lauf(new Set(Array.from({ length: stueckzahl }, (_, i) => i)));
    for (let i = 0; i < zeilen.length; i += 3 + zeilen[i + 1]!) {
      if (zeilen[i] !== nummer) continue;
      const s = bau.straenge[nummer]!;
      return Array.from({ length: zeilen[i + 1]! }, (_, j) => wegDerWare(s.spuren.length, s.taktJeFeld, j, Math.floor(zeilen[i + 3 + j]! / 256) + seit, zeilen[i + 2]! + seit));
    }
    return [];
  };

  it('zittern nicht, obwohl die Bilduhr hinter dem letzten Stand läuft', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const stuecke = Math.ceil(ort.site.width / STUECK) * Math.ceil(ort.site.height / STUECK);
    const nummern = ort.bau().straenge.map((_, i) => i);
    // Die Bilduhr liegt bis zu zwölf Takte hinter dem Stand (Rückstand 2, Sprung erst ab 10).
    const bild = (takt: number, n: number): number[] => orte(ort, stuecke, n, takt - ort.site.tick);
    const jetzt = ort.site.tick;
    const vorher = nummern.map((n) => bild(jetzt - 2, n));
    const rueckstaendig = nummern.map((n) => bild(jetzt - 12, n));
    ort.rechne(jetzt + 2, 1000);
    let gestaut = 0;
    nummern.forEach((n) => {
      const spaeter = bild(ort.site.tick - 2, n);
      // Gestaut: am selben Fleck, auch wenn zwölf Takte dazwischenliegen.
      if (spaeter.length === 0 || vorher[n]!.length !== spaeter.length) return;
      // Gestaut heißt hier: Der Kern bewegt im ganzen betrachteten Zeitraum keine Ware des Strangs.
      const strang = [...ort.site.strands.values()].sort((x, y) => x.first - y.first)[n]!;
      const steht = Array.from({ length: strang.count }, (_, j) => warePosition(strang, j, jetzt - 12) === warePosition(strang, j, jetzt + 2)).every(Boolean);
      if (!steht) return;
      gestaut++;
      expect(vorher[n]).toEqual(spaeter);
      expect(rueckstaendig[n]).toEqual(spaeter);
      expect(bild(ort.site.tick, n)).toEqual(spaeter);
    });
    expect(gestaut).toBeGreaterThan(0);
  });
});
