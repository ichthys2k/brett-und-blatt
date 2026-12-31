import { BUILDING, BUILDINGS, WORK_SITES, createFactory, createSite, siteFingerprint, warePosition, type BuildingKey } from '@brett-und-blatt/fabrik';
import { ORTSCHAFTEN, TRASSEN, TRASSE_STREIFEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { gesicherteZeit, rueckkehrText, takteZwischen } from '@brett-und-blatt/fabrik-gelaende/echazwerk/abwesenheit';
import { Bauer } from '../src/console/echazwerk/bauer';
import { ABSICHTEN, HINWEISE_CONTROLLER } from '../src/console/echazwerk/bedienung';
import { FLAECHE, ZU_FUSS } from '../src/console/echazwerk/flaeche';
import { hausGeometrie } from '../src/console/echazwerk/haeuser';
import { koerperVon } from '../src/console/echazwerk/koerper';
import { Ort, neueFabrik, stueckVon } from '@brett-und-blatt/fabrik-gelaende/echazwerk/ort';
import { PLAETZE, STUECK, platzName } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { DATENBANK, inhaltVon } from '../src/console/echazwerk/speicher';
import { kurve, punktAufStrang, pxJeFeld, stufeFuer, wegDerWare, type Stufe } from '../src/console/echazwerk/stufen';
import { auftrag } from '../src/console/echazwerk/auftrag';
import { BAUTEN, EPOCHEN, Stufe as Spielstufe, verbindungen } from '../src/console/echazwerk/stufe';
import { SPEC, bauplatz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import { parseRoute } from '../src/lib/router';

const ZIEL_RATE = EPOCHEN[0]!.ziele[0]![1];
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

  it('meldet nach dem eigenen Bau nicht „kein Platz“, solange der Zeiger dort bleibt', () => {
    const { bauer, haus } = werkstatt();
    haus('mill', 8, 2);
    bauer.setzeZeiger(feld(8, 2));
    expect(bauer.text).toMatch(/kein Platz/);
    bauer.steht(feld(8, 2));
    expect(bauer.text).not.toMatch(/kein Platz/);
    expect(bauer.vorschau.haeuser).toEqual([]);
    bauer.setzeZeiger(feld(20, 2));
    bauer.setzeZeiger(feld(8, 2));
    expect(bauer.text).toMatch(/kein Platz/);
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

  it('zeigt beim Zielen die Bahn bis zum Ziel und baut sie mit Antippen des Endes', () => {
    for (const art of ['bahn', 'schnell'] as const) {
      const { ort, bauer, gruende } = werkstatt();
      bauer.nimm({ art });
      bauer.ziele(feld(2, 2));
      expect(bauer.entwurf).toBeNull();
      expect(bauer.tippe(feld(2, 2))).toBe(true);
      bauer.ziele(feld(5, 2));
      expect(bauer.entwurf).toEqual([2, 3, 4, 5].map((x) => feld(x, 2)));
      expect(bauer.zeiger).toBe(feld(5, 2));
      expect(bauer.vorschau.bahn).toHaveLength(4);
      // Auf den Anfang führt kein Weg, der Entwurf bleibt.
      bauer.ziele(feld(2, 2));
      expect(bauer.entwurf).toHaveLength(4);
      bauer.ziele(feld(4, 2));
      expect(bauer.entwurf).toHaveLength(3);
      expect(ort.site.belts).toBe(0);
      expect(bauer.tippe(feld(4, 2))).toBe(true);
      expect(bauer.entwurf).toBeNull();
      expect([2, 3, 4, 5].map((x) => ort.site.lanes[feld(x, 2) * 2] !== 0)).toEqual([true, true, true, false]);
      expect(gruende).toEqual([]);
    }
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
    for (let type = 0; type < BUILDINGS.length; type++) {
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

describe('Echazwerk: erste Spielstufe', () => {
  const feld = (x: number, y: number): number => y * SPEC.width + x;

  /** Arbeitsfaden und Hand im Kleinen, wie in der Stufe. */
  const spiele = () => {
    const ort = new Ort(neueFabrik('stufe'));
    let stufe = new Spielstufe();
    const gruende: string[] = [];
    let satz = '';
    const neu = (): void => bauer.setzePlot(bauplatz(ort.bau(), SPEC));
    const bauer = new Bauer(
      (zug) => {
        const grund = ort.baue(zug);
        if (grund) gruende.push(grund);
        neu();
      },
      (f) => void (satz = stufe.trage(ort.site, f)),
      false,
    );
    neu();
    let geschafft = 0;
    const warte = (sekunden: number): void => {
      for (let i = 0; i < sekunden * 2; i++) {
        ort.rechne(ort.site.tick + 10, Infinity);
        if (stufe.zaehle(ort.site)) geschafft++;
      }
    };
    const haus = (key: BuildingKey, x: number, y: number): void => {
      bauer.nimm({ art: 'haus', type: BUILDING[key], ware: -1 });
      bauer.tippe(feld(x, y));
    };
    const bahn = (von: [number, number], nach: [number, number]): void => {
      bauer.nimm({ art: 'bahn' });
      bauer.tippe(feld(...von));
      bauer.tippe(feld(...nach));
      bauer.tippe(feld(...nach));
    };
    const trage = (x: number, y: number): string => {
      bauer.nimm({ art: 'tragen' });
      bauer.tippe(feld(x, y));
      return satz;
    };
    const jetzt = () => auftrag(stufe.stand(ort.site), ort.bau().gebaeude);
    return { ort, bauer, gruende, warte, haus, bahn, trage, jetzt, stufe: () => stufe, lade: (text: string) => void (stufe = Spielstufe.laden(text, ort.site)), geschafft: () => geschafft };
  };

  it('führt von der leeren Wiese über das Tragen zu 6 Mutscheln je Minute', () => {
    const s = spiele();
    expect(s.ort.bau().gebaeude).toHaveLength(0);
    expect(s.jetzt()).toMatchObject({ nummer: 1, bau: BUILDING.field });
    s.haus('field', 40, 20);
    expect(s.jetzt()).toMatchObject({ nummer: 2, bau: BUILDING.mill });
    s.haus('mill', 46, 20);
    expect(s.trage(46, 20)).toBe('Mühle: Es fehlt Korn.');
    s.warte(6);
    expect(s.trage(40, 20)).toBe('Du trägst 2 Korn.');
    expect(s.trage(40, 20)).toMatch(/Mehr kannst du nicht/);
    expect(s.trage(46, 20)).toBe('2 Korn gebracht: Mühle.');
    expect(s.jetzt()).toMatchObject({ nummer: 4, bau: BUILDING['kneading-room'] });
    s.haus('kneading-room', 52, 20);
    s.warte(6);
    expect(s.trage(46, 20)).toBe('Du trägst 1 Mehl.');
    s.lade(s.stufe().sichern());
    expect(s.stufe().stand(s.ort.site).hand).toEqual({ ware: 8, n: 1 });
    expect(s.trage(52, 20)).toBe('1 Mehl gebracht: Knetstube.');
    expect(s.jetzt().nummer).toBe(6);
    s.bahn([41, 20], [46, 20]);
    s.bahn([47, 20], [52, 20]);
    expect(s.jetzt()).toMatchObject({ nummer: 8, bau: BUILDING.well });
    s.haus('well', 52, 14);
    s.bahn([52, 15], [52, 20]);
    s.haus('oven', 58, 20);
    s.bahn([53, 20], [58, 20]);
    s.haus('woodlot', 58, 14);
    s.bahn([58, 15], [58, 20]);
    expect(s.jetzt()).toMatchObject({ nummer: 12, bau: BUILDING.target });
    s.haus('target', 64, 20);
    s.bahn([59, 20], [64, 20]);
    expect(s.gruende).toEqual([]);
    expect(verbindungen(s.ort.site)).toEqual(['field>mill', 'kneading-room>oven', 'mill>kneading-room', 'oven>target', 'well>kneading-room', 'woodlot>oven']);
    expect(s.jetzt().nummer).toBe(13);
    expect(s.geschafft()).toBe(0);
    s.warte(150);
    expect(s.geschafft()).toBe(1);
    expect(s.stufe().stand(s.ort.site)).toMatchObject({ geschafft: true });
    expect(s.stufe().stand(s.ort.site).raten[0]).toBeGreaterThanOrEqual(ZIEL_RATE);
    expect(s.jetzt().text).toMatch(/Geschafft/);
    const gemerkt = s.stufe().sichern();
    s.lade(gemerkt);
    s.warte(70);
    // Nach dem Laden wird nicht noch einmal gefeiert.
    expect(s.geschafft()).toBe(1);
  });

  it('kennt nur ihre Häuser, keine Weichen und übersteht kaputte Angaben', () => {
    const s = spiele();
    expect(BAUTEN).toHaveLength(7);
    s.haus('field', 40, 20);
    s.haus('target', 48, 20);
    s.bahn([41, 20], [48, 20]);
    const bahnen = s.ort.site.belts;
    s.haus('well', 44, 16);
    s.bahn([44, 17], [44, 20]);
    expect(s.ort.site.buildings.size).toBe(3);
    expect(s.ort.site.belts).toBe(bahnen);
    expect(s.bauer.text).toMatch(/gibt es hier nicht/);
    expect(s.trage(48, 20)).toMatch(/nur über eine Bahn/);
    expect(Spielstufe.laden('{', s.ort.site).stand(s.ort.site)).toMatchObject({ hand: null, geschafft: false });
    expect(Spielstufe.laden('{"hand":{"ware":99,"n":9}}', s.ort.site).stand(s.ort.site).hand).toBeNull();
  });

  it('hat eine eigene Adresse und lässt die Vorführfabrik, wie sie ist', () => {
    expect(parseRoute('#/echazwerk?stufe=1')).toEqual({ name: 'echazwerk', stufe: true });
    expect(parseRoute('#/echazwerk')).toEqual({ name: 'echazwerk' });
    expect(neueFabrik('echazwerk').sites[0]!.buildings.size).toBeGreaterThan(80);
  });
});

describe('Echazwerk: Plätze und Nachholen', () => {
  const STUNDE = 3_600_000;

  it('behält die Datenbank der alten Fabrik als Platz 1 und trennt alle anderen davon', () => {
    // Diese beiden Namen liegen schon auf Geräten. Wer sie ändert, verliert Fabriken.
    expect(DATENBANK.echazwerk).toBe('brett-und-blatt-echazwerk');
    expect(DATENBANK.stufe).toBe('brett-und-blatt-echazwerk-stufe');
    expect(new Set(Object.values(DATENBANK)).size).toBe(4);
    expect(PLAETZE.map(platzName)).toEqual(['Platz 1', 'Platz 2', 'Platz 3']);
    expect(PLAETZE[0]).toBe('echazwerk');
    expect(neueFabrik('platz2').sites[0]!.buildings.size).toBe(0);
  });

  it('lädt einen alten Stand ohne Uhrzeit unverändert und holt für ihn nichts nach', () => {
    const alt = new Ort(neueFabrik('echazwerk')).sichern();
    expect(alt).not.toHaveProperty('zeit');
    const jetzt = 1_800_000_000_000;
    expect(takteZwischen(gesicherteZeit(alt.zeit, jetzt), jetzt)).toBe(0);
    expect(inhaltVon(alt)).toMatchObject({ zeit: null });
    expect(inhaltVon(alt)!.haeuser).toBeGreaterThan(80);
    const geladen = Ort.laden(alt);
    if (!(geladen instanceof Ort)) throw new Error(geladen);
    expect(geladen.sichern()).toEqual(alt);
    // Mit Uhrzeit bleibt der Stand auch für die Fassung davor lesbar.
    expect(Ort.laden({ ...alt, zeit: String(jetzt) })).toBeInstanceOf(Ort);
  });

  it('zählt keine Zeit bei verstellter Uhr und höchstens 30 Tage', () => {
    expect(takteZwischen(5000, 4000)).toBe(0);
    expect(takteZwischen(0, 8 * STUNDE)).toBe(576_000);
    expect(takteZwischen(0, 10_000 * 24 * STUNDE)).toBe(30 * 24 * 72_000);
    for (const text of ['', 'x', '-5', 'NaN']) expect(gesicherteZeit(text, 77)).toBe(77);
  });

  it('holt acht Stunden der Beispielfabrik genau nach und baut danach weiter', () => {
    const [genau, geholt] = [new Ort(neueFabrik('echazwerk')), new Ort(neueFabrik('echazwerk'))];
    const zug = { art: 'haus', type: BUILDING.mill, feld: 120 * SPEC.width + 60, ware: -1 } as const;
    for (const o of [genau, geholt]) expect(o.baue(zug)).toBeNull();
    const fassung = geholt.bau().fassung;
    genau.rechne(genau.site.tick + 576_000, Infinity);
    const bericht = geholt.nachholen(576_000);
    expect(siteFingerprint(geholt.site)).toBe(siteFingerprint(genau.site));
    expect(bericht).toMatchObject({ geschaetzt: false });
    expect(bericht.geliefert).toBeGreaterThan(100_000);
    expect(bericht.volleLager).toBeGreaterThan(0);
    expect(geholt.bau().fassung).toBeGreaterThan(fassung);
    expect(geholt.nimmZurueck()).toBeNull();
    expect(geholt.wiederhole()).toBeNull();
  });

  it('löst das Ziel der Stufe durch Nachholen nie aus', () => {
    const ort = new Ort(neueFabrik('echazwerk'));
    const frisch = new Spielstufe();
    frisch.ueberspringe(ort.site);
    ort.nachholen(576_000, () => 0.6);
    frisch.ueberspringe(ort.site);
    expect(frisch.zaehle(ort.site)).toBe(false);
    expect(frisch.stand(ort.site)).toMatchObject({ raten: [0], geschafft: false });
    // Danach zählt wieder, was wirklich ankommt.
    let geschafft = false;
    for (let i = 0; i < 1200 && !geschafft; i++) {
      ort.rechne(ort.site.tick + 1, Infinity);
      geschafft = frisch.zaehle(ort.site);
    }
    expect(geschafft).toBe(true);
  });

  it('sagt in kurzen Sätzen, was geschah', () => {
    const r = { ms: 3 * STUNDE, geliefert: 2160, volleLager: 2, geschaetzt: false, zielOffen: false };
    expect(rueckkehrText(r)).toBe('Du warst 3 Stunden weg. Deine Fabrik hat weitergearbeitet. 2.160 Waren kamen ans Ziel. 2 Lager sind jetzt voll.');
    expect(rueckkehrText({ ...r, ms: 60_000, geliefert: 0, volleLager: 1, zielOffen: true })).toBe('Du warst eine Minute weg. Deine Fabrik hat weitergearbeitet. Ein Lager ist jetzt voll. Für dein Ziel zählt, was ab jetzt ankommt.');
    expect(rueckkehrText({ ...r, geschaetzt: true })).toContain('Ungefähr 2.160 Waren');
    expect(rueckkehrText({ ...r, ms: 40 * 24 * STUNDE })).toContain('40 Tage weg. Deine Fabrik hat 30 Tage davon');
  });
});
