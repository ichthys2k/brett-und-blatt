/*
 * Der Werkort Pfullingen im Arbeitsfaden: rechnet in kleinen Blöcken und packt, was die Bühne zeichnet. Ohne Worker- und
 * DOM-Aufrufe, damit die Tests denselben Weg gehen.
 */
import { advanceFactory, applyCommand, WARE, catchUp, changeStock, createFactory, createSite, loadFactory, saveFactory, type Edit, type Factory, type SavedFactory, type Site, type SiteSpec, type Strand } from '@brett-und-blatt/fabrik';
import { CHAIN_HEIGHT, CHAIN_WIDTH, buildChain, buildRing } from '@brett-und-blatt/fabrik/testing';
import { NACHLAUF, STAU, STUECK, type Bau, type Lauf, type Platz, type Puls } from './protokoll';
import { GRUENDE, SPEC, aenderungFuer, type Zug } from './zug';

/** So viele Umbauten lassen sich zurücknehmen. */
const MERKEN = 200;
const SPALTEN = Math.floor(SPEC.width / CHAIN_WIDTH);

/** Die Beispielfabrik: Spalte und Zeile im Raster der Ketten, `r` = Ringbahn mit Weichen, Brücke und Lagern. */
const BEISPIEL: readonly (readonly [number, number, ('r' | 's')?])[] = [
  [2, 0], [3, 0, 'r'], [4, 0], [5, 0],
  [2, 1, 's'], [3, 1], [4, 1], [5, 1, 'r'],
  [2, 2], [3, 2], [4, 2, 's'], [5, 2],
  [3, 3, 'r'], [4, 3],
];
/** So lange läuft eine neue Fabrik vor, damit die Bahnen nicht leer beginnen. */
const VORLAUF = 3600;

export const leereFabrik = (spec: SiteSpec = SPEC, bretter = 0): Factory => createFactory([createSite(spec, { [WARE.board]: bretter })]);

export function neueFabrik(platz: Platz): Factory {
  // Nur Platz 1 zeigt beim ersten Mal die Beispielfabrik.
  if (platz !== 'echazwerk' && platz !== 'gross') return leereFabrik();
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

const summe = (liste: readonly number[]): number => liste.reduce((a, b) => a + b, 0);

export class Ort {
  factory: Factory;
  site: Site;
  private fassung = 0;
  private straenge: Strand[] = [];
  /** Stücke, die ein Strang berührt. */
  private beruehrt: number[][] = [];
  /** Gegenänderungen, jüngste zuletzt. Gelten nur bis zum Neuladen. */
  private zurueck: Edit[] = [];
  private vor: Edit[] = [];
  private gerechnet = { ms: 0, takte: 0, laengster: 0 };

  /** `fassung`: Zählung eines Vorgängers, damit die Bühne einen Neuanfang nicht für den alten Bau hält. */
  constructor(factory: Factory, fassung = 0) {
    this.factory = factory;
    this.fassung = fassung;
    this.site = factory.sites[0]!;
    this.ordne();
  }

  static laden(saved: SavedFactory, spec: SiteSpec = SPEC): Ort | 'neuer' | 'kaputt' {
    const r = loadFactory([spec], saved);
    return r.ok ? new Ort(r.factory) : r.reason === 'newer' ? 'neuer' : 'kaputt';
  }

  /** Neue Stufe: andere Regeln, die Fabrik bleibt. Zurücknehmen reicht nicht über die Grenze. */
  setzeSpec(spec: SiteSpec): void {
    this.site.spec = spec;
    this.zurueck = [];
    this.vor = [];
    this.ordne();
  }

  get bretter(): number {
    return this.site.stock[WARE.board]!;
  }

  /** Vom Sägebock oder als Startvorrat. Ein Eingriff zwischen zwei Takten. */
  legeBretter(n: number): void {
    changeStock(this.site, WARE.board, n);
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

  /** Holt vergangene Zeit nach. `verbraucht`: Anteil des Rechenbudgets, siehe `catchUp`. */
  nachholen(takte: number, verbraucht?: () => number): { geliefert: number; volleLager: number; geschaetzt: boolean } {
    const vorher = summe(this.site.delivered);
    const { factory, estimated } = catchUp(this.factory, takte, { spent: verbraucht });
    this.factory = factory;
    this.site = factory.sites[0]!;
    this.ordne();
    const lager = [...this.site.buildings.values()].filter((b) => b.type.kind === 'store');
    return {
      geliefert: summe(this.site.delivered) - vorher,
      volleLager: lager.filter((b) => summe(b.input) >= b.type.capacity!).length,
      geschaetzt: estimated > 0,
    };
  }

  bau(): Bau {
    const { site } = this;
    return {
      fassung: this.fassung,
      breite: site.width,
      hoehe: site.height,
      spuren: site.lanes.slice(),
      straenge: this.straenge.map((s) => ({ taktJeFeld: s.ticksPerCell, eintritt: eintrittVon(site, s), spuren: [...s.lanes] })),
      gebaeude: [...site.buildings.values()].map((b) => ({ id: b.id, type: b.type.id, at: b.at, filter: b.filter })),
    };
  }

  lauf(stuecke: ReadonlySet<number>): Lauf {
    const { site } = this;
    const zeilen: number[] = [];
    this.straenge.forEach((s, nummer) => {
      if (s.count === 0 || !this.beruehrt[nummer]!.some((stueck) => stuecke.has(stueck))) return;
      zeilen.push(nummer, s.count, Math.min(site.tick - s.lastOut, s.ticksPerCell + NACHLAUF));
      // Älter als die ganze Strecke wirkt nicht mehr; so passt jede Zahl.
      const grenze = s.lanes.length * s.ticksPerCell + s.ticksPerCell + NACHLAUF;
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
      geliefert: summe(site.delivered),
      zurueck: this.zurueck.length,
      vor: this.vor.length,
      msJeSekunde: g.takte > 0 ? (g.ms / g.takte) * 20 : 0,
      laengster: g.laengster,
    };
    this.gerechnet = { ms: 0, takte: 0, laengster: 0 };
    return puls;
  }

  /** Baut und merkt sich die Gegenänderung. Zurück kommt `null` oder der Grund, warum es nicht geht. */
  baue(zug: Zug): string | null {
    const { edit, grund } = aenderungFuer(this.site, zug);
    if (!edit) return grund;
    const r = applyCommand(this.site, { kind: 'edit', edit });
    if (!r.ok) return GRUENDE[r.reason];
    this.zurueck = [...this.zurueck.slice(1 - MERKEN), r.undo];
    this.vor = [];
    this.ordne();
    return null;
  }

  nimmZurueck(): string | null {
    return this.wende(this.zurueck, this.vor, 'Es gibt nichts zurückzunehmen.');
  }

  wiederhole(): string | null {
    return this.wende(this.vor, this.zurueck, 'Es gibt nichts zu wiederholen.');
  }

  /** Nimmt die jüngste Änderung von `von`, die Gegenänderung kommt auf `nach`. */
  private wende(von: Edit[], nach: Edit[], leer: string): string | null {
    const edit = von.pop();
    if (!edit) return leer;
    const r = applyCommand(this.site, { kind: 'edit', edit });
    if (!r.ok) {
      // Fehlen nur gerade die Bretter, bleibt der Schritt aufgehoben.
      von.push(edit);
      return GRUENDE[r.reason];
    }
    nach.push(r.undo);
    this.ordne();
    return null;
  }
}

/** Nummer des Stücks, in dem ein Feld liegt. */
export const stueckVon = (feld: number, breite: number): number =>
  Math.floor(Math.floor(feld / breite) / STUECK) * Math.ceil(breite / STUECK) + Math.floor((feld % breite) / STUECK);

/** Aus welcher Richtung Waren ins erste Feld kommen: vom Gebäude davor oder von der vorigen Bahn. */
function eintrittVon(site: Site, s: Strand): number {
  if (s.from?.kind === 'building') return s.fromPort >> 3;
  if (s.from?.ins[0]) return s.from.ins[0].endDir;
  return (site.lanes[s.first]! - 1) & 3;
}
