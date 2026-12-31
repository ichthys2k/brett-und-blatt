import { WARE, type WareKey } from '@brett-und-blatt/fabrik';
import { TILE_CELLS, UNITS_PER_WARE, flat, freezeGround, openWork, DigSite, HEIGHT_MIN, type Region, type TerrainOrder } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import {
  ARBEIT_TAKTE, REICHWEITE, STUFEN, arbeiteAn, bestelle, brichAb, geliefert, neuesFuhrwerk, standort, stelleEin, trage, verteile, wegLaenge, ziehZurueck,
  type Fuhrwerk, type Last, type Ort, type Quellen, type StufeNr, type Tragen, type Ziele,
} from '../src/fuhren';

const WOOD: Last = { ware: WARE.wood };
const BOARD: Last = { ware: WARE.board };
const SOIL: Last = { material: 1 };
const at = (i: number, j: number): Ort => ({ i, j });
const w = (n: number): number => n * UNITS_PER_WARE;
const name = (last: Last): string => ('ware' in last ? `w${last.ware}` : `m${last.material}`);

/** Lager als einfache Liste, dazu, was an Zielen ohne Bestellung ankam. */
class Welt implements Quellen, Ziele {
  readonly liegt = new Map<string, number>();
  readonly da = new Map<string, number>();
  readonly getan: number[] = [];
  constructor(readonly plaetze: readonly Ort[]) {}
  private key = (ort: Ort, last: Last): string => `${ort.i},${ort.j},${name(last)}`;
  orte(): readonly Ort[] { return this.plaetze; }
  vorrat(ort: Ort, last: Last): number { return this.liegt.get(this.key(ort, last)) ?? 0; }
  nimm(ort: Ort, last: Last, menge: number): void {
    expect(menge).toBeGreaterThan(0);
    expect(menge).toBeLessThanOrEqual(this.vorrat(ort, last));
    this.liegt.set(this.key(ort, last), this.vorrat(ort, last) - menge);
  }
  gib(ort: Ort, last: Last, menge: number): void;
  gib(auftrag: Tragen, menge: number): void;
  gib(wo: Ort | Tragen, was: Last | number, menge = 0): void {
    if ('art' in wo) this.da.set(name(wo.last), (this.da.get(name(wo.last)) ?? 0) + (was as number));
    else this.liegt.set(this.key(wo, was as Last), this.vorrat(wo, was as Last) + menge);
  }
  arbeite({ id }: { id: number }): void { this.getan.push(id); }
}

function welt(vorrat: readonly (readonly [Ort, Last, number])[]): Welt {
  const out = new Welt([...new Map(vorrat.map(([ort]) => [`${ort.i},${ort.j}`, ort])).values()]);
  for (const [ort, last, menge] of vorrat) out.gib(ort, last, menge);
  return out;
}

function werkMit(...stufen: StufeNr[]): Fuhrwerk {
  const werk = neuesFuhrwerk(0);
  for (const stufe of stufen) stelleEin(werk, stufe, at(0, 0));
  return werk;
}

/** Alles, was es von einer Last gibt: Quellen, unterwegs, geliefert. */
function summe(werk: Fuhrwerk, lager: Welt, last: Last, verbaut = 0): number {
  const key = name(last);
  let n = verbaut + (lager.da.get(key) ?? 0);
  for (const [k, menge] of lager.liegt) if (k.endsWith(`,${key}`)) n += menge;
  for (const o of werk.auftraege) {
    if (o.art !== 'tragen' || name(o.last) !== key) continue;
    if (o.bestellung) n += o.da;
    for (const { fuhre } of werk.arbeiter) if (fuhre?.auftrag === o.id && fuhre.phase === 'bringen') n += fuhre.menge;
  }
  return n;
}

/** Feste Folge statt Zufall, damit jeder Lauf dieselben Proben hat. */
function dice(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (s * 48_271) % 2_147_483_647;
    return s % n;
  };
}

const zuweisung = (werk: Fuhrwerk): (number | null)[] => werk.arbeiter.map((a) => a.fuhre?.auftrag ?? null);

describe('Weg und Stufen', () => {
  it('zählt schräge Schritte anderthalb', () => {
    expect(wegLaenge(at(0, 0), at(10, 0))).toBe(10);
    expect(wegLaenge(at(0, 0), at(-10, 5))).toBe(12);
    expect(wegLaenge(at(3, 3), at(3, 3))).toBe(0);
  });

  it('behält die Nummern der Stufen', () => {
    expect(Object.entries(STUFEN).map(([nr, s]) => [Number(nr), s.name, s.ladung])).toEqual([[1, 'Träger', 5], [3, 'Esel', 10], [4, 'Esel mit Anhänger', 20], [6, 'Ochsenkarren', 40]]);
  });
});

describe('Zuteiler', () => {
  it('gibt nach Vorrang, dann nach Nummer aus', () => {
    const werk = werkMit(1, 1, 1);
    const lager = welt([[at(1, 0), WOOD, w(100)]]);
    const ids = ([1, 0, 2, 1] as const).map((prio) => trage(werk, at(1, 0), at(5, 0), WOOD, w(5), prio));
    verteile(werk, 20, lager, lager);
    expect(zuweisung(werk)).toEqual([ids[2], ids[0], ids[3]]);
  });

  it('holt, lädt und bringt in der berechneten Zeit', () => {
    const werk = werkMit(1);
    const lager = welt([[at(5, 0), WOOD, w(5)]]);
    trage(werk, at(5, 0), at(5, 10), WOOD, w(5));
    // Los bei 20, nach 5 Schritten da; aufgeladen wird zur vollen Sekunde.
    verteile(werk, 79, lager, lager);
    expect(lager.vorrat(at(5, 0), WOOD)).toBe(w(5));
    verteile(werk, 80, lager, lager);
    expect(lager.vorrat(at(5, 0), WOOD)).toBe(0);
    expect(werk.arbeiter[0]!.fuhre).toMatchObject({ phase: 'bringen', menge: w(5), ab: 80, an: 80 + 10 * STUFEN[1].wiese + STUFEN[1].laden });
    expect(standort(werk.arbeiter[0]!, 160)).toEqual(at(5, 5));
    verteile(werk, 239, lager, lager);
    expect(lager.da.size).toBe(0);
    verteile(werk, 240, lager, lager);
    expect(lager.da.get(name(WOOD))).toBe(w(5));
    expect(werk.auftraege).toEqual([]);
    expect(werk.arbeiter[0]).toMatchObject({ ort: at(5, 10), fuhre: null });
  });

  it('teilt große Mengen auf und merkt vor, was schon jemand holt', () => {
    const werk = werkMit(1, 3, 6, 1);
    const lager = welt([[at(0, 0), WOOD, w(12)], [at(4, 0), WOOD, w(100)]]);
    trage(werk, null, at(9, 0), WOOD, w(50));
    verteile(werk, 20, lager, lager);
    expect(werk.arbeiter.map(({ fuhre }) => fuhre && [fuhre.von.i, fuhre.menge])).toEqual([[0, w(5)], [0, w(7)], [4, w(38)], null]);
  });

  it('nimmt nur Aufträge in Reichweite des Standplatzes', () => {
    const werk = werkMit(1);
    const lager = welt([[at(0, 0), WOOD, w(5)]]);
    trage(werk, at(0, 0), at(REICHWEITE + TILE_CELLS, 0), WOOD, w(5));
    verteile(werk, 100, lager, lager);
    expect(zuweisung(werk)).toEqual([null]);
    // Es zählen die Ecken der Kacheln, wie beim Bezahlen, auch schräg.
    const near = trage(werk, at(0, 0), at(REICHWEITE + TILE_CELLS - 1, -REICHWEITE), WOOD, w(5));
    verteile(werk, 120, lager, lager);
    expect(zuweisung(werk)).toEqual([near]);
  });

  it('wartet ohne Vorrat und kommt mit weniger zurecht, als vorgemerkt war', () => {
    const werk = werkMit(1);
    const lager = welt([[at(5, 0), WOOD, 0]]);
    trage(werk, null, at(9, 0), WOOD, w(5));
    verteile(werk, 200, lager, lager);
    expect(zuweisung(werk)).toEqual([null]);
    lager.gib(at(5, 0), WOOD, w(5));
    verteile(werk, 220, lager, lager);
    // Eine Linie nimmt inzwischen fast alles, der Rest unter einer Ware bleibt liegen.
    lager.nimm(at(5, 0), WOOD, w(3) + 5);
    verteile(werk, 300, lager, lager);
    expect(werk.arbeiter[0]!.fuhre).toMatchObject({ phase: 'bringen', menge: w(1) });
    expect(lager.vorrat(at(5, 0), WOOD)).toBe(20);
  });

  it('lehnt Unsinniges ab', () => {
    const werk = werkMit(1);
    expect(() => trage(werk, null, at(0, 0), WOOD, 30)).toThrow();
    expect(() => trage(werk, null, at(0, 0), SOIL, 0)).toThrow();
    expect(() => trage(werk, null, at(0, 0), { material: 99 }, 25)).toThrow();
    expect(() => trage(werk, null, at(0.5, 0), SOIL, 25)).toThrow();
    expect(() => bestelle(werk, at(0, 0), {})).toThrow();
    expect(() => bestelle(werk, at(0, 0), { wood: 1.5 })).toThrow();
    expect(() => bestelle(werk, at(0, 0), { nixda: 1 } as Partial<Record<WareKey, number>>)).toThrow();
    expect(werk.auftraege).toEqual([]);
  });
});

describe('Abbrechen', () => {
  it('gibt die Last an die Quelle zurück und macht den Arbeiter frei', () => {
    const werk = werkMit(1);
    const lager = welt([[at(0, 0), WOOD, w(20)]]);
    const id = trage(werk, null, at(20, 0), WOOD, w(20));
    verteile(werk, 100, lager, lager);
    expect(lager.vorrat(at(0, 0), WOOD)).toBe(w(15));
    expect(brichAb(werk, id, lager)).toBe(true);
    expect(lager.vorrat(at(0, 0), WOOD)).toBe(w(20));
    expect(werk.auftraege).toEqual([]);
    expect(werk.arbeiter[0]!.fuhre).toBeNull();
    expect(werk.arbeiter[0]!.ort.i).toBeGreaterThan(0);
    expect(brichAb(werk, id, lager)).toBe(false);
  });

  it('bucht nichts zurück, solange noch nichts aufgeladen ist', () => {
    const werk = werkMit(1);
    const lager = welt([[at(30, 0), WOOD, w(5)]]);
    const id = trage(werk, null, at(20, 0), WOOD, w(5));
    verteile(werk, 100, lager, lager);
    expect(werk.arbeiter[0]!.fuhre!.phase).toBe('holen');
    brichAb(werk, id, lager);
    expect(lager.vorrat(at(30, 0), WOOD)).toBe(w(5));
  });
});

describe('Bestellungen', () => {
  it('meldet Geliefertes je Ware und gibt am Ende alles heraus', () => {
    const werk = werkMit(1, 3);
    const lager = welt([[at(0, 0), WOOD, w(30)], [at(0, 0), BOARD, w(4)]]);
    const id = bestelle(werk, at(6, 0), { board: 4, wood: 20 });
    expect(geliefert(werk, id)).toEqual({ board: 0, wood: 0 });
    expect(brichAb(werk, werk.auftraege[0]!.id, lager)).toBe(false);
    verteile(werk, 4_000, lager, lager);
    expect(geliefert(werk, id)).toEqual({ board: 4, wood: 20 });
    expect(zuweisung(werk)).toEqual([null, null]);
    expect(ziehZurueck(werk, id)).toEqual({ board: 4, wood: 20 });
    expect(lager.vorrat(at(0, 0), WOOD)).toBe(w(10));
    expect(werk.auftraege).toEqual([]);
    expect(geliefert(werk, id)).toEqual({});
    expect(ziehZurueck(werk, id)).toEqual({});
  });

  it('zählt beim Zurückziehen mit, was unterwegs ist', () => {
    const werk = werkMit(1, 1);
    const lager = welt([[at(0, 0), WOOD, w(30)]]);
    const id = bestelle(werk, at(6, 0), { wood: 30 });
    let unterwegs = false;
    for (let t = 20; !unterwegs; t += 20) {
      verteile(werk, t, lager, lager);
      unterwegs = geliefert(werk, id).wood! > 0 && werk.arbeiter.some((a) => a.fuhre?.phase === 'bringen');
    }
    const back = ziehZurueck(werk, id).wood!;
    expect(w(back) + lager.vorrat(at(0, 0), WOOD)).toBe(w(30));
    expect(zuweisung(werk)).toEqual([null, null]);
  });

  it('hängt nicht an der Reihenfolge der Schlüssel', () => {
    const [a, b] = [werkMit(1), werkMit(1)];
    bestelle(a, at(6, 0), { wood: 5, board: 5 });
    bestelle(b, at(6, 0), { board: 5, wood: 5 });
    expect(a).toEqual(b);
  });
});

describe('Arbeit im Gelände', () => {
  it('führt aus, was `openWork` anbietet, jede Stelle einmal', () => {
    const region: Region = { id: 'platz', layer: 'group', owner: 'g1', tx: 0, tz: 0, tw: 1, th: 1 };
    const boden = new DigSite(region, freezeGround(region, () => 10), { version: 1, bands: () => [{ material: 1, bottom: HEIGHT_MIN }] });
    const order: TerrainOrder = { id: 'a', origin: 'manual', ref: '', by: '', prio: 2, paused: false, done: false, dumpMaterials: [], targets: flat({ i0: 5, j0: 5, i1: 6, j1: 6 }, 980), walled: [] };
    const werk = werkMit(1, 1);
    const lager = welt([]);
    const ids = openWork(order, boden).map((o) => arbeiteAn(werk, at(o.i, o.j), order.prio));
    expect(ids).toHaveLength(4);
    verteile(werk, 20, lager, lager);
    expect(zuweisung(werk)).toEqual([ids[0], ids[1]]);
    expect(werk.arbeiter[0]!.fuhre!.an).toBe(20 + 7 * STUFEN[1].wiese + ARBEIT_TAKTE);
    verteile(werk, 1_000, lager, lager);
    expect([...lager.getan].sort((a, b) => a - b)).toEqual(ids);
    expect(werk.auftraege).toEqual([]);
  });
});

/** 10 000 Takte mit gewürfelten Aufträgen und Abbrüchen; gerechnet in Schritten von `step` Takten. */
function lauf(seed: number, step: number, neuLaden = false): { werk: Fuhrwerk; lager: Welt; verlauf: string[]; bewegt: number } {
  const roll = dice(seed);
  let werk = neuesFuhrwerk(0);
  for (const stufe of [1, 1, 3, 4, 6] as const) stelleEin(werk, stufe, at(roll(20), roll(20)));
  const plaetze = [at(0, 0), at(12, 3), at(-7, 15)];
  const lasten = [WOOD, BOARD, SOIL];
  const lager = welt(plaetze.flatMap((ort) => lasten.map((last) => [ort, last, 'ware' in last ? w(40 + roll(60)) : 700 + roll(900)] as const)));
  const anfang = lasten.map((last) => summe(werk, lager, last));
  const verbaut = lasten.map(() => 0);
  const verlauf: string[] = [];
  const bestellt: number[] = [];
  const pruefe = (): void => lasten.forEach((last, n) => expect(summe(werk, lager, last, verbaut[n])).toBe(anfang[n]));

  for (let tick = 0; tick < 10_000;) {
    // Eingriffe liegen auch zwischen zwei vollen Sekunden.
    const ziel = Math.min(10_000, tick + 1 + roll(700));
    while (tick < ziel) {
      tick = Math.min(ziel, tick + step);
      verteile(werk, tick, lager, lager);
      if (tick % 20 === 0 || tick === ziel) pruefe();
    }
    const ort = at(roll(40) - 10, roll(40) - 10);
    const prio = roll(3) as 0 | 1 | 2;
    const last = lasten[roll(3)]!;
    const was = roll(6);
    if (was < 2) trage(werk, roll(2) ? plaetze[roll(3)]! : null, ort, last, 'ware' in last ? w(1 + roll(30)) : 1 + roll(400), prio);
    else if (was === 2) bestellt.push(bestelle(werk, ort, { wood: 1 + roll(20), board: 1 + roll(20) }, prio));
    else if (was === 3) arbeiteAn(werk, ort, prio);
    else if (was === 4 && werk.auftraege.length > 0) brichAb(werk, werk.auftraege[roll(werk.auftraege.length)]!.id, lager);
    else if (bestellt.length > 0) {
      const back = ziehZurueck(werk, bestellt.splice(roll(bestellt.length), 1)[0]!);
      verbaut[0]! += w(back.wood!);
      verbaut[1]! += w(back.board!);
    }
    pruefe();
    if (neuLaden) werk = JSON.parse(JSON.stringify(werk)) as Fuhrwerk;
    verlauf.push(JSON.stringify([werk, [...lager.liegt], [...lager.da], lager.getan, verbaut]));
  }
  return { werk, lager, verlauf, bewegt: [...lager.da.values()].reduce((a, b) => a + b, 0) + verbaut[0]! + verbaut[1]! };
}

describe('Zufallsproben über 10 000 Takte', () => {
  const seeds = [1, 2, 3, 5, 8, 13, 21, 34];

  it('verliert und erfindet nichts, und es wird wirklich getragen', () => {
    for (const seed of seeds) expect(lauf(seed, 20).bewegt, `Folge ${seed}`).toBeGreaterThan(w(20));
  });

  it('rechnet in 1er- und 500er-Schritten gleich, auch nach dem Neuladen', () => {
    for (const seed of seeds) {
      const { verlauf } = lauf(seed, 1);
      expect(lauf(seed, 500).verlauf, `Folge ${seed}`).toEqual(verlauf);
      expect(lauf(seed, 500, true).verlauf, `Folge ${seed}`).toEqual(verlauf);
    }
  });
});
