/*
 * Der Werkort Pfullingen im Arbeitsfaden: rechnet in kleinen Blöcken und packt, was die Bühne zeichnet. Ohne Worker- und
 * DOM-Aufrufe, damit die Tests denselben Weg gehen.
 */
import { WORK_SITES, advanceFactory, applyCommand, createFactory, createSite, loadFactory, saveFactory, type Factory, type SavedFactory, type Site, type Strand } from '@brett-und-blatt/fabrik';
import { CHAIN_HEIGHT, CHAIN_WIDTH, buildChain, buildRing } from '@brett-und-blatt/fabrik/testing';
import { STAU, STUECK, type Bau, type Lauf, type Platz, type Puls } from './protokoll';

/** Kosten und Freischaltung kommen mit der Bauoberfläche (A3); bis dahin baut die Probe ohne Material. */
const SPEC = { ...WORK_SITES[0]!, charged: false };
const SPALTEN = Math.floor(SPEC.width / CHAIN_WIDTH);
const ZEILEN = Math.floor(SPEC.height / CHAIN_HEIGHT);

/** Die Beispielfabrik: Spalte und Zeile im Raster der Ketten, `r` = Ringbahn mit Weichen, Brücke und Lagern. */
const BEISPIEL: readonly (readonly [number, number, ('r' | 's')?])[] = [
  [2, 0], [3, 0, 'r'], [4, 0], [5, 0],
  [2, 1, 's'], [3, 1], [4, 1], [5, 1, 'r'],
  [2, 2], [3, 2], [4, 2, 's'], [5, 2],
  [3, 3, 'r'], [4, 3],
];
/** So lange läuft eine neue Fabrik vor, damit die Bahnen nicht leer beginnen. */
const VORLAUF = 3600;

export function neueFabrik(platz: Platz): Factory {
  const site = createSite(SPEC);
  if (platz === 'gross') {
    for (let i = 0; i < 75; i++) buildChain(site, (i % SPALTEN) * CHAIN_WIDTH, Math.floor(i / SPALTEN) * CHAIN_HEIGHT);
  } else {
    for (const [x, y, ring] of BEISPIEL) {
      if (ring) buildRing(site, x * CHAIN_WIDTH, y * CHAIN_HEIGHT, ring === 's' ? 2 : 1);
      else buildChain(site, x * CHAIN_WIDTH, y * CHAIN_HEIGHT);
    }
  }
  const factory = createFactory([site]);
  advanceFactory(factory, VORLAUF);
  return factory;
}

export class Ort {
  readonly site: Site;
  private fassung = 0;
  private straenge: Strand[] = [];
  /** Stücke, die ein Strang berührt. */
  private beruehrt: number[][] = [];
  /** Zuletzt dazugebaute Ketten als Feld ihrer Ecke. Gilt nur bis zum Neuladen. */
  private dazu: number[] = [];
  private gerechnet = { ms: 0, takte: 0, laengster: 0 };

  constructor(readonly factory: Factory) {
    this.site = factory.sites[0]!;
    this.ordne();
  }

  static laden(saved: SavedFactory): Ort | 'neuer' | 'kaputt' {
    const r = loadFactory([SPEC], saved);
    return r.ok ? new Ort(r.factory) : r.reason === 'newer' ? 'neuer' : 'kaputt';
  }

  sichern(): SavedFactory {
    return saveFactory(this.factory);
  }

  private ordne(): void {
    const { site } = this;
    this.fassung++;
    this.straenge = [...site.strands.values()].sort((a, b) => a.first - b.first);
    this.beruehrt = this.straenge.map((s) => [...new Set(s.lanes.map((lane) => stueckVon(lane >> 1, site.width)))]);
  }

  /** Rechnet Takt für Takt bis `ziel`, höchstens `budget` Millisekunden am Stück. */
  rechne(ziel: number, budget = 6, uhr: () => number = () => performance.now()): void {
    const start = uhr();
    const von = this.site.tick;
    let jetzt = start;
    while (this.site.tick < ziel && jetzt - start < budget) {
      advanceFactory(this.factory, this.site.tick + 1);
      jetzt = uhr();
    }
    const g = this.gerechnet;
    g.ms += jetzt - start;
    g.takte += this.site.tick - von;
    g.laengster = Math.max(g.laengster, jetzt - start);
  }

  bau(): Bau {
    const { site } = this;
    return {
      fassung: this.fassung,
      breite: site.width,
      hoehe: site.height,
      spuren: site.lanes.slice(),
      straenge: this.straenge.map((s) => ({ taktJeFeld: s.ticksPerCell, eintritt: eintrittVon(site, s), spuren: [...s.lanes] })),
      gebaeude: [...site.buildings.values()].map((b) => ({ id: b.id, type: b.type.id, at: b.at })),
    };
  }

  lauf(stuecke: ReadonlySet<number>): Lauf {
    const { site } = this;
    const zeilen: number[] = [];
    this.straenge.forEach((s, nummer) => {
      if (s.count === 0 || !this.beruehrt[nummer]!.some((stueck) => stuecke.has(stueck))) return;
      zeilen.push(nummer, s.count, Math.min(site.tick - s.lastOut, s.ticksPerCell));
      // Älter als die ganze Strecke wirkt nicht mehr; so passt jede Zahl.
      const grenze = s.lanes.length * s.ticksPerCell + s.ticksPerCell;
      for (let j = 0; j < s.count; j++) {
        const platz = (s.head + j) % s.lanes.length;
        zeilen.push(Math.min(site.tick - s.entered[platz]!, grenze) * 256 + s.ware[platz]!);
      }
    });
    return { fassung: this.fassung, takt: site.tick, zeilen: Int32Array.from(zeilen) };
  }

  puls(): Puls {
    const { site, gerechnet: g } = this;
    let waren = 0;
    const straenge = Uint8Array.from(this.straenge, (s) => {
      waren += s.count;
      if (s.count === 0) return 0;
      const wartet = site.tick - s.entered[s.head]! > (s.lanes.length + 2) * s.ticksPerCell && site.tick - s.lastOut > 2 * s.ticksPerCell;
      return 1 + s.ware[s.head]! + (wartet ? STAU : 0);
    });
    const puls: Puls = {
      fassung: this.fassung,
      straenge,
      waren,
      geliefert: site.delivered.reduce((a, b) => a + b, 0),
      zurueck: this.dazu.length,
      msJeSekunde: g.takte > 0 ? (g.ms / g.takte) * 20 : 0,
      laengster: g.laengster,
    };
    this.gerechnet = { ms: 0, takte: 0, laengster: 0 };
    return puls;
  }

  /** Nur zum Ausprobieren, bis es die Bauoberfläche gibt: eine Mutschelkette auf den nächsten freien Platz. */
  baueDazu(): boolean {
    const { site } = this;
    // Acht Quellen und Werkstätten und 105 Bahnfelder je Kette.
    if (site.machines + 8 > SPEC.maxMachines || site.belts + 105 > SPEC.maxBelts) return false;
    // Vom Rand am Ort Pfullingen aus, Mitte zuerst: Dort kommt man zu Fuß an.
    const spalten = Array.from({ length: SPALTEN }, (_, i) => i).sort((a, b) => Math.abs(a - 3.5) - Math.abs(b - 3.5));
    for (let y = 0; y < ZEILEN; y++) {
      for (const x of spalten) {
        const ecke = y * CHAIN_HEIGHT * site.width + x * CHAIN_WIDTH;
        if (!felderAb(site, ecke).every((c) => !site.owner[c] && !site.lanes[c * 2] && !site.lanes[c * 2 + 1] && !site.blocked[c])) continue;
        buildChain(site, x * CHAIN_WIDTH, y * CHAIN_HEIGHT);
        this.dazu.push(ecke);
        this.ordne();
        return true;
      }
    }
    return false;
  }

  nimmZurueck(): boolean {
    const ecke = this.dazu.pop();
    if (ecke === undefined) return false;
    const r = applyCommand(this.site, { kind: 'remove', cells: felderAb(this.site, ecke) });
    this.ordne();
    return r.ok;
  }
}

const felderAb = (site: Site, ecke: number): number[] =>
  Array.from({ length: CHAIN_WIDTH * CHAIN_HEIGHT }, (_, i) => ecke + (i % CHAIN_WIDTH) + Math.floor(i / CHAIN_WIDTH) * site.width);

/** Nummer des Stücks, in dem ein Feld liegt. */
export const stueckVon = (feld: number, breite: number): number =>
  Math.floor(Math.floor(feld / breite) / STUECK) * Math.ceil(breite / STUECK) + Math.floor((feld % breite) / STUECK);

/** Aus welcher Richtung Waren ins erste Feld kommen: vom Gebäude davor oder von der vorigen Bahn. */
function eintrittVon(site: Site, s: Strand): number {
  if (s.from?.kind === 'building') return s.fromPort >> 3;
  if (s.from?.ins[0]) return s.from.ins[0].endDir;
  return (site.lanes[s.first]! - 1) & 3;
}
