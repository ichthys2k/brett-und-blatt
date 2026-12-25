import { describe, expect, it } from 'vitest';
import { MAX_STEIGUNG, WASSER_Y, WELT_ID, WELT_SEED, altesRelief, buildRelief, buildWelt, reliefVorKranz, weltAufGrund, type Relief } from '@brett-und-blatt/world-mutschelbach';
import {
  Baustelle,
  GelaendeFeld,
  anwenden,
  leeresBau,
  lesen,
  lesenAusText,
  reliefMitFeld,
  schreiben,
  setzen,
  zerlegen,
  zusammensetzen,
  type Ablage,
  type Schritt,
  type WeltBau,
} from '../src';

/*
 * Bestandsschutz beim Umbau Klimakranz: Wo vorher gebaut wurde, bleibt der Boden der veröffentlichten Welt, und der neue
 * Grat oder das neue Wasser stellt nichts zu.
 */

/**
 * Höhen der veröffentlichten Welt (Stand `origin/main` vor dem Umbau, dort mit `buildRelief` gerechnet): je Punkt die Höhe
 * bei (x, z), (x + 12, z) und (x, z - 12). Diese Zahlen dürfen sich nie ändern.
 */
const VOR_DEM_UMBAU: readonly (readonly [number, number, number, number, number])[] = [
  [0, 1200, 112.015, 111.122, 110.585],
  [1150, -300, 4.37, 3.051, 4.499],
  [-1100, -500, 10.982, 11.495, 10.848],
  [0, -1150, 9.408, 9.478, 10.618],
  [800, 800, 18.866, 18.855, 19.094],
  [-1280, 200, 0.543, 0.85, 0.508],
  [300, -1000, 18.189, 18.225, 18.367],
  [-990, 900, -1.415, -1.011, -1.072],
  [950, -950, -1.942, -2.24, -2.097],
  [-200, 1350, 111.887, 113.349, 110.021],
  [1380, 0, -4.597, -5.17, -4.547],
  [0, 1420, 100.697, 100.205, 104.193],
];

const vorher = reliefVorKranz();
const neu = buildRelief();
const welt = buildWelt();

const kiste = (x: number, y: number, z: number, id = 'n1') => ({ id, kit: 'fantasy-town-kit', model: 'planks', pos: [x, y, z] as [number, number, number], rotY: 0 as const });
/** Ein Dokument der veröffentlichten Welt: Boden der Echaz schon berechnet (`grund: 2`), vom Klimakranz weiß es nichts. */
const veroeffentlicht = (teile: Partial<WeltBau>): unknown => ({ v: 1, welt: WELT_ID, basis: WELT_SEED, grund: 2, neu: [], weg: [], bewegt: [], gruppen: [], ...teile });
const liesVeroeffentlicht = (teile: Partial<WeltBau>) => lesen(veroeffentlicht(teile), WELT_ID, WELT_SEED).doc;
const boden = (doc: WeltBau): Relief => weltAufGrund(welt, doc.alt, doc.altKranz).relief;

const PUNKTE = [[0, 1200], [1150, -300], [-1100, -500]] as const;
const bau = () => PUNKTE.map(([x, z], i) => kiste(x, vorher.y(x, z), z, `n${i}`));

/** Kommt man von `(x, z)` zu Fuß 150 m weit weg (nie steiler bergauf als erlaubt, nie durchs Wasser)? */
function kommtWeg(relief: Relief, x: number, z: number, weit = 150): boolean {
  const S = 3;
  const offen: [number, number][] = [[0, 0]];
  const gesehen = new Set(['0,0']);
  while (offen.length > 0) {
    const [i, j] = offen.pop()!;
    if (Math.hypot(i * S, j * S) >= weit) return true;
    const h = relief.y(x + i * S, z + j * S);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const k = `${i + a},${j + b}`;
      if (gesehen.has(k)) continue;
      const n = relief.y(x + (i + a) * S, z + (j + b) * S);
      if ((n - h) / S > MAX_STEIGUNG || n < WASSER_Y) continue;
      gesehen.add(k);
      offen.push([i + a, j + b]);
    }
  }
  return false;
}

/** Speicher im Arbeitsspeicher und eine Baustelle darauf mit stellbarer Uhr. */
function baustelle(anfang: Record<string, unknown> = {}) {
  const daten = new Map<string, unknown>(Object.entries(anfang));
  const uhr = { z: 1000 };
  const ablage: Ablage = {
    get: async (k) => structuredClone(daten.get(k)),
    put: async (e) => void Object.entries(e).forEach(([k, v]) => daten.set(k, structuredClone(v))),
    delete: async (ks) => void ks.forEach((k) => daten.delete(k)),
    list: async (p) => new Map([...daten].filter(([k]) => k.startsWith(p))),
  };
  const neue = () => new Baustelle(ablage, { sperren: [], jetzt: () => uhr.z, hash: async (t) => t, zufall: () => 'x'.repeat(20), saat: async () => null });
  return { daten, uhr, neue, site: neue() };
}
const stand = (site: Baustelle) => zusammensetzen(site.jetzigerStand, WELT_ID, WELT_SEED);
const schutz = (site: Baustelle) => [...site.jetzigerStand.keys()].filter((k) => k.startsWith('k:')).sort();
const setze = (k: string, v: unknown, alt: unknown = null) => ({ k, v, alt }) as Schritt;

function pruefeHoehen(relief: Relief, x: number, z: number) {
  const soll = VOR_DEM_UMBAU.find((p) => p[0] === x && p[1] === z)!;
  expect(relief.y(x, z)).toBeCloseTo(soll[2], 2);
  expect(relief.y(x + 12, z)).toBeCloseTo(soll[3], 2);
  expect(relief.y(x, z - 12)).toBeCloseTo(soll[4], 2);
}

describe('Boden von vor dem Klimakranz', () => {
  it('ist wie in der veröffentlichten Welt', () => {
    for (const [x, z] of VOR_DEM_UMBAU) pruefeHoehen(vorher as Relief, x, z);
  });

  it('die Prüfpunkte haben sich wirklich verändert', () => {
    for (const [x, z] of PUNKTE) expect([[0, 0], [12, 0], [0, -12]].some(([dx, dz]) => Math.abs(neu.y(x + dx!, z + dz!) - vorher.y(x + dx!, z + dz!)) > 0.5) || Math.abs(neu.y(x, z + 40) - vorher.y(x, z + 40)) > 0.5).toBe(true);
  });
});

describe('Bestandsschutz beim Klimakranz', () => {
  it('veröffentlichte Bauten stehen weiter genau auf ihrem Boden', () => {
    const doc = liesVeroeffentlicht({ neu: bau() });
    expect(doc.altKranz!.length).toBeGreaterThan(0);
    expect(doc.alt).toBeUndefined();
    const g = weltAufGrund(welt, doc.alt, doc.altKranz);
    for (const [x, z] of PUNKTE) pruefeHoehen(g.relief, x, z);
    const teile = anwenden(g.teile, g.blocker, doc, g.relief.y).teile;
    PUNKTE.forEach(([x, z], i) => expect(teile.find((t) => t.id === `n${i}`)!.pos[1]).toBeCloseTo(vorher.y(x, z), 3));
    // Neues wächst dort nicht.
    for (const [x, z] of PUNKTE) expect(g.relief.geschuetzt!(x, z)).toBe(true);
  });

  it('auch die übrigen festgehaltenen Stellen behalten ihre Höhen', () => {
    for (const [x, z] of VOR_DEM_UMBAU) {
      if (Math.hypot(x, z) > 1400) continue;
      const doc = liesVeroeffentlicht({ neu: [kiste(x, vorher.y(x, z), z)] });
      pruefeHoehen(boden(doc), x, z);
    }
  });

  it('kein neuer Grat und kein Wasser stellt Gebautes zu', () => {
    // Stellen, an denen heute der Grat oder Höhen stehen, dazu die Prüfpunkte.
    for (const [x, z] of [...PUNKTE, [300, -1000], [0, -1150], [950, -950], [-990, 900], [800, 800]] as const) {
      if (vorher.y(x, z) < WASSER_Y) continue;
      const relief = boden(liesVeroeffentlicht({ neu: [kiste(x, vorher.y(x, z), z)] }));
      expect(kommtWeg(relief, x, z), `${x},${z}`).toBe(true);
    }
  });

  it('um das Gebaute steigt und fällt der Boden nur begehbar', () => {
    const relief = boden(liesVeroeffentlicht({ neu: [kiste(300, vorher.y(300, -1000), -1000)] }));
    for (let d = 0; d <= 90; d += 3) {
      for (const [dx, dz] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) {
        const spiel = 0.45 * Math.max(0, d - 14) + 3;
        expect(Math.abs(relief.y(300 + dx, -1000 + dz) - vorher.y(300 + dx, -1000 + dz))).toBeLessThanOrEqual(spiel);
      }
    }
  });

  it('geformtes Gelände behält seine Höhen', () => {
    const feld = new GelaendeFeld();
    for (let i = -3; i <= 3; i += 1) feld.setzeDelta(-1100 + i, -500, 2, null);
    const gelaende = feld.zuDoc()!;
    const doc = liesVeroeffentlicht({ gelaende });
    const soll = reliefMitFeld(vorher, GelaendeFeld.ausDoc(gelaende));
    const ist = reliefMitFeld(boden(doc), GelaendeFeld.ausDoc(doc.gelaende));
    for (let i = -8; i <= 8; i += 1) expect(ist.y(-1100 + i, -500)).toBeCloseTo(soll.y(-1100 + i, -500), 9);
    expect(ist.geschuetzt!(-1100, -500)).toBe(true);
  });

  it('nach dem Umbau Gebautes holt den Boden von davor nicht zurück', () => {
    const r = setzen(leeresBau(WELT_ID, WELT_SEED), [kiste(1150, neu.y(1150, -300), -300)]);
    const doc = lesenAusText(schreiben(r.doc)!, WELT_ID, WELT_SEED).doc;
    expect(doc.altKranz).toBeUndefined();
    expect(boden(doc).y(1150, -300)).toBe(neu.y(1150, -300));
  });

  it('nahe der Stadt entsteht kein Schutz', () => {
    const doc = liesVeroeffentlicht({ neu: [kiste(-30, 0, -30), kiste(470, 49.6, 640, 'n2')] });
    expect(doc.altKranz).toBeUndefined();
    expect(boden(doc)).toBe(boden(leeresBau(WELT_ID, WELT_SEED)));
  });

  it('ist idempotent und übersteht Speichern und gemeinsames Bauen', () => {
    const doc = liesVeroeffentlicht({ neu: bau() });
    const zellen = [...doc.altKranz!].sort();
    const mehr = setzen(doc, [kiste(-1200, neu.y(-1200, 700), 700, 'spaeter')]).doc;
    const zweimal = lesenAusText(schreiben(lesenAusText(schreiben(mehr)!, WELT_ID, WELT_SEED).doc)!, WELT_ID, WELT_SEED).doc;
    for (const d of [zweimal, zusammensetzen(zerlegen(mehr), WELT_ID, WELT_SEED)]) {
      expect([...d.altKranz!].sort()).toEqual(zellen);
      expect(d.kranz).toBe(1);
      expect(d.grund).toBe(2);
    }
  });

  it('vorhandene Zellen der Echaz bleiben, wie sie sind', () => {
    const alt = altesRelief();
    // Aus der Zeit vor der schwimmbaren Echaz (ohne `grund`) und veröffentlicht mit `grund: 2`: beides am selben Ufer.
    const teile = { neu: [kiste(200, alt.y(200, 302), 302), ...bau().map((t, i) => ({ ...t, id: `m${i}` }))] };
    const ganzAlt = lesen({ v: 1, welt: WELT_ID, basis: WELT_SEED, weg: [], bewegt: [], gruppen: [], ...teile }, WELT_ID, WELT_SEED).doc;
    const mitGrund = liesVeroeffentlicht({ ...teile, alt: ganzAlt.alt! });
    expect(ganzAlt.alt!.length).toBeGreaterThan(0);
    expect([...mitGrund.alt!].sort()).toEqual([...ganzAlt.alt!].sort());
    for (const d of [ganzAlt, mitGrund]) {
      const relief = boden(d);
      expect(relief.y(200, 302)).toBeCloseTo(alt.y(200, 302), 9);
      for (const [x, z] of PUNKTE) pruefeHoehen(relief, x, z);
    }
  });
});

describe('gemeinsame Baustelle beim Klimakranz', () => {
  const eintraege = () => Object.fromEntries(bau().map((t) => [`e:t:${t.id}`, t]));

  it('vorhandener Live-Stand bekommt den Schutz einmal beim Laden, ohne Einträge zu schreiben', async () => {
    const { daten, neue, site } = baustelle({ meta: { zaehler: 1, grund: 2, uebernommen: true }, ...eintraege() });
    const gespeichert = () => JSON.stringify([...daten].filter(([k]) => k.startsWith('e:')));
    const davor = gespeichert();
    await site.laden();
    expect(gespeichert()).toBe(davor);
    const zellen = schutz(site);
    expect(zellen.length).toBeGreaterThan(0);
    const relief = boden(stand(site));
    for (const [x, z] of PUNKTE) pruefeHoehen(relief, x, z);
    const zweite = neue();
    await zweite.laden();
    expect(schutz(zweite)).toEqual(zellen);
    expect(gespeichert()).toBe(davor);
  });

  it('der Schutz lässt sich nicht wegnehmen, auch nicht durch Zurücknehmen und Wiederherstellen', async () => {
    const { daten, uhr, site } = baustelle();
    await site.laden();
    const { id } = (await site.einladen('a'))!;
    // Eine Verbindung der veröffentlichten App: kennt `grund`, aber nicht den Klimakranz.
    const r = await site.baue(id, [setze('t:n0', bau()[0])], true, false);
    const zellen = schutz(site);
    expect(zellen.length).toBeGreaterThan(0);
    for (const k of zellen) expect(r.geaendert).toContain(k);
    for (const [x, z] of PUNKTE.slice(0, 1)) pruefeHoehen(boden(stand(site)), x, z);
    await site.baue(id, [setze(zellen[0]!, null, true)]);
    const zurueck = await site.nimmZurueck(id, 0, 5000, false);
    await site.widerrufe(zurueck.z!);
    const z = await site.sichere();
    uhr.z = 2000;
    expect(await site.wiederherstellen(z)).toBe(true);
    expect(schutz(site)).toEqual(zellen);
    // Eine Sicherung von vor dem Umbau bringt Gebautes mit Schutz zurück.
    daten.set('s:0000000000500', { z: 500, anzahl: 1, teile: 1, grund: 2 });
    daten.set('sd:0000000000500:0', [['t:n2', bau()[2]]]);
    expect(await site.wiederherstellen(500)).toBe(true);
    pruefeHoehen(boden(stand(site)), -1100, -500);
  });

  it('die neue App bekommt für Neues keinen Schutz', async () => {
    const { site } = baustelle();
    await site.laden();
    const { id } = (await site.einladen('a'))!;
    await site.baue(id, [setze('t:n1', kiste(1150, neu.y(1150, -300), -300))]);
    expect(schutz(site)).toEqual([]);
  });
});
