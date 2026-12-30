/*
 * Der Werkort Pfullingen im Arbeitsfaden: rechnet in kleinen Blöcken und packt, was die Bühne zeichnet. Ohne Worker- und
 * DOM-Aufrufe, damit die Tests denselben Weg gehen.
 */
import { advanceFactory, applyCommand, applyFactoryCommand, siteOf, WARE, catchUp, changeStock, createFactory, createSite, emptyFold, laneTier, loadFactory, planFold, saveFactory, type Edit, type Factory, type SavedFactory, type Site, type SiteSpec, type Strand } from '@brett-und-blatt/fabrik';
import { CHAIN_HEIGHT, CHAIN_WIDTH, buildChain, buildRing } from '@brett-und-blatt/fabrik/testing';
import { helferSchritt, setzePlan, type HelferTeil } from './bauplan';
import { NACHLAUF, STAU, STUECK, type Bau, type Lauf, type Platz, type Puls } from './protokoll';
import { FALT_GRUENDE, GRUENDE, SPEC, aenderungFuer, leistung, type Zug } from './zug';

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

/** Was je Werkort für „Zurück“, „Vor“ und den Bauhelfer gemerkt wird. */
interface Gedaechtnis {
  /** Gegenänderungen, jüngste zuletzt. Gelten nur bis zum Neuladen. */
  zurueck: Schritt[];
  vor: Schritt[];
  /** Häuser aus Bauplänen, für die noch Bretter fehlen. */
  rest: HelferTeil[];
}

export class Ort {
  factory: Factory;
  /** Der Werkort, den man gerade ansieht und umbaut. Gerechnet werden immer alle. */
  private aktiv: number;
  private readonly merker = new Map<number, Gedaechtnis>();
  private fassung = 0;
  private straenge: Strand[] = [];
  /** Stücke, die ein Strang berührt. */
  private beruehrt: number[][] | null = null;
  /** Was der letzte gelungene Umbau zu sagen hat, etwa die Leistung eines gefalteten Hauses. */
  satz: string | null = null;
  private gerechnet = { ms: 0, takte: 0, laengster: 0 };

  /** `fassung`: Zählung eines Vorgängers, damit die Bühne einen Neuanfang nicht für den alten Bau hält. */
  constructor(factory: Factory, fassung = 0) {
    this.factory = factory;
    this.fassung = fassung;
    this.aktiv = factory.sites[0]!.id;
    this.ordne();
  }

  static laden(saved: SavedFactory, ...specs: SiteSpec[]): Ort | 'neuer' | 'kaputt' {
    const r = loadFactory(specs.length > 0 ? specs : [SPEC], saved);
    return r.ok ? new Ort(r.factory) : r.reason === 'newer' ? 'neuer' : 'kaputt';
  }

  get site(): Site {
    return siteOf(this.factory, this.aktiv)!;
  }

  private get gemerkt(): Gedaechtnis {
    let m = this.merker.get(this.aktiv);
    if (!m) this.merker.set(this.aktiv, (m = { zurueck: [], vor: [], rest: [] }));
    return m;
  }
  private get zurueck(): Schritt[] { return this.gemerkt.zurueck; }
  private set zurueck(liste: Schritt[]) { this.gemerkt.zurueck = liste; }
  private get vor(): Schritt[] { return this.gemerkt.vor; }
  private set vor(liste: Schritt[]) { this.gemerkt.vor = liste; }
  get rest(): HelferTeil[] { return this.gemerkt.rest; }
  set rest(liste: HelferTeil[]) { this.gemerkt.rest = liste; }

  /** Worauf der Bauhelfer an einem Ort wartet, ohne dorthin zu wechseln. */
  restVon(ort: number): HelferTeil[] {
    return this.merker.get(ort)?.rest ?? [];
  }

  /** Sieht sich den anderen Werkort an. */
  wechsle(ort: number): void {
    if (ort === this.aktiv || !siteOf(this.factory, ort)) return;
    this.aktiv = ort;
    this.satz = null;
    this.ordne();
  }

  /** Stufe 7: Ein neuer Werkort kommt dazu, im selben Takt wie die anderen, mit ein paar Brettern für den Anfang. */
  eroeffne(spec: SiteSpec, bretter: number): void {
    if (siteOf(this.factory, spec.id)) return;
    this.factory = createFactory([...this.factory.sites, createSite(spec, { [WARE.board]: bretter }, this.factory.sites[0]!.tick)]);
  }

  /** Die Güterbahn vom angesehenen Ort: Sie bringt `ware` nach `nach`, -1 stellt sie ein. */
  gueter(nach: number, ware: number, ladung: number, fahrt: number): boolean {
    const alt = [...this.site.routes.values()].filter((r) => !r.closed);
    if (alt.length === 1 && alt[0]!.ware === ware && alt[0]!.to === nach) return false;
    const edit: Edit = {
      ...(alt.length > 0 ? { removeRoutes: alt.map((r) => r.id) } : {}),
      ...(ware >= 0 ? { addRoutes: [{ id: this.site.nextRoute, to: nach, ware, capacity: ladung, travelTicks: fahrt }] } : {}),
    };
    return applyFactoryCommand(this.factory, { site: this.aktiv, command: { kind: 'edit', edit } }).ok;
  }

  /** Neue Stufe: andere Regeln, die Fabrik bleibt. Zurücknehmen reicht nicht über die Grenze. */
  setzeSpec(spec: (ort: number) => SiteSpec): void {
    for (const site of this.factory.sites) site.spec = spec(site.id);
    for (const m of this.merker.values()) {
      m.zurueck = [];
      m.vor = [];
    }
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
    this.beruehrt = null;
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
    const geliefert = (): number => this.factory.sites.reduce((n, s) => n + summe(s.delivered), 0);
    const vorher = geliefert();
    const { factory, estimated } = catchUp(this.factory, takte, { spent: verbraucht });
    this.factory = factory;
    this.ordne();
    const lager = factory.sites.flatMap((s) => [...s.buildings.values()]).filter((b) => b.type.kind === 'store');
    return {
      geliefert: geliefert() - vorher,
      volleLager: lager.filter((b) => summe(b.input) >= b.type.capacity!).length,
      geschaetzt: estimated > 0,
    };
  }

  bau(): Bau {
    const { site } = this;
    return {
      fassung: this.fassung,
      ort: this.aktiv,
      breite: site.width,
      hoehe: site.height,
      spuren: site.lanes.slice(),
      straenge: this.straenge.map((s) => ({ taktJeFeld: s.ticksPerCell, eintritt: eintrittVon(site, s), spuren: [...s.lanes] })),
      gebaeude: [...site.buildings.values()].map((b) => ({ id: b.id, type: b.type.id, at: b.at, filter: b.filter, ...(b.fold ? { fold: emptyFold(b.fold) } : {}) })),
    };
  }

  lauf(stuecke: ReadonlySet<number>): Lauf {
    const { site } = this;
    const zeilen: number[] = [];
    // Erst beim Zeichnen: Der Server braucht es nie, und beim Nachspielen vieler Züge zählt nur der letzte Bau.
    const beruehrt = (this.beruehrt ??= this.straenge.map((s) => [...new Set(s.lanes.map((lane) => stueckVon(lane >> 1, site.width)))]));
    this.straenge.forEach((s, nummer) => {
      if (s.count === 0 || !beruehrt[nummer]!.some((stueck) => stuecke.has(stueck))) return;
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
      voll: [...site.buildings.values()].filter((b) => b.fold && b.status === 'blocked').map((b) => b.id),
      msJeSekunde: g.takte > 0 ? (g.ms / g.takte) * 20 : 0,
      laengster: g.laengster,
    };
    this.gerechnet = { ms: 0, takte: 0, laengster: 0 };
    return puls;
  }

  /** Baut und merkt sich die Gegenänderung. Zurück kommt `null` oder der Grund, warum es nicht geht. */
  baue(zug: Zug): string | null {
    this.satz = null;
    if (zug.art === 'bauplan') return this.baueBauplan(zug);
    if (zug.art === 'falten') return this.falte(zug.a, zug.b);
    const { edit, grund } = aenderungFuer(this.site, zug);
    if (!edit) return grund;
    const r = applyCommand(this.site, { kind: 'edit', edit });
    if (!r.ok) return GRUENDE[r.reason];
    this.merke({ edit: r.undo });
    if (zug.art === 'entfalten') this.satz = 'Aufgefaltet: Alles steht wieder da wie vorher.';
    if (zug.art === 'tempo') this.satz = laneTier(edit.lanes![0]![1]) === 2 ? 'Diese Bahn ist jetzt schnell: Sie trägt doppelt so viel.' : 'Diese Bahn ist wieder einfach.';
    this.ordne();
    return null;
  }

  /** Rechnet die Kette im Rahmen durch und macht ein Haus daraus. */
  private falte(a: number, b: number): string | null {
    const plan = planFold(this.site, a, b);
    if (typeof plan === 'string') return FALT_GRUENDE[plan];
    const r = applyCommand(this.site, { kind: 'edit', edit: plan.edit });
    if (!r.ok) return GRUENDE[r.reason];
    this.merke({ edit: r.undo });
    this.ordne();
    const haus = this.site.buildings.get(this.site.owner[plan.at]!)!;
    const bahnen = plan.open === 1 ? 'Eine Bahn führt' : `${plan.open} Bahnen führen`;
    this.satz = `Gefaltet: ${leistung(plan.fold)}.`
      + (plan.open > 0 ? ` ${bahnen} noch nicht zum Haus, zieh sie heran.` : '')
      + (plan.fold.driven && !haus.powered ? ' Bring noch eine Welle zum Haus, sonst läuft es halb so schnell.' : '');
    return null;
  }

  /** Ein Plan ist ein Schritt für „Zurück“, samt allem, was der Bauhelfer später noch dazubaut. */
  private baueBauplan(zug: Extract<Zug, { art: 'bauplan' }>): string | null {
    const r = setzePlan(this.site, zug.plan, zug.x, zug.y, this.rest);
    if ('grund' in r) return r.grund;
    let edit: Edit | null = null;
    if (r.edit) {
      const gebaut = applyCommand(this.site, { kind: 'edit', edit: r.edit });
      if (!gebaut.ok) return GRUENDE[gebaut.reason];
      edit = gebaut.undo;
    }
    const nr = 1 + Math.max(0, ...this.rest.map((t) => t.nr), ...[...this.zurueck, ...this.vor].map((s) => s.nr ?? 0));
    this.rest = [...this.rest, ...r.rest.map((t) => ({ nr, ...t }))];
    this.merke({ edit, nr });
    this.ordne();
    return null;
  }

  private merke(schritt: Schritt): void {
    this.zurueck = [...this.zurueck.slice(1 - MERKEN), schritt];
    this.vor = [];
  }

  /** Der Bauhelfer baut, was inzwischen geht, an jedem Ort. Zurück kommt, wie viele Häuser dazukamen und wie viele er auslässt. */
  helfe(): { gebaut: number; weg: number } {
    const hier = this.aktiv;
    const summen = { gebaut: 0, weg: 0 };
    for (const { id } of this.factory.sites) {
      this.aktiv = id;
      const { gebaut, weg } = this.helfeHier();
      summen.gebaut += gebaut;
      summen.weg += weg;
    }
    this.aktiv = hier;
    // Nur wenn sich etwas getan hat, ändert sich das Bild.
    if (summen.gebaut > 0) this.ordne();
    return summen;
  }

  private helfeHier(): { gebaut: number; weg: number } {
    const nichts = { gebaut: 0, weg: 0 };
    if (this.rest.length === 0) return nichts;
    const { edit, gebaut, weg } = helferSchritt(this.site, this.rest);
    let undo: Edit | null = null;
    if (edit) {
      const r = applyCommand(this.site, { kind: 'edit', edit });
      if (!r.ok) return nichts;
      undo = r.undo;
    }
    if (!undo && weg.length === 0) return nichts;
    this.rest = this.rest.filter((t) => !gebaut.includes(t) && !weg.includes(t));
    if (undo) {
      for (const nr of new Set(gebaut.map((t) => t.nr))) {
        const ids = gebaut.flatMap((t, i) => (t.nr === nr ? [edit!.addBuildings![i]!.id] : []));
        const schritt = this.zurueck.find((s) => s.nr === nr);
        // Nach dem Neuladen oder in einer neuen Stufe gibt es den Schritt nicht mehr: Dann ist es ein eigener.
        if (schritt) schritt.edit = { ...schritt.edit, removeBuildings: [...(schritt.edit?.removeBuildings ?? []), ...ids] };
        else this.zurueck = [...this.zurueck.slice(1 - MERKEN), { edit: { removeBuildings: ids }, nr }];
      }
    }
    return { gebaut: gebaut.length, weg: weg.length };
  }

  /** Der Bauhelfer hört auf zu warten; was steht, bleibt. */
  bestelleAb(): void {
    this.rest = [];
  }

  /** Eine fertige Änderung, etwa eine Rücknahme aus der gemeinsamen Fabrik. Sie zählt als Umbau. */
  aendere(edit: Edit): string | null {
    const r = applyCommand(this.site, { kind: 'edit', edit });
    if (!r.ok) return GRUENDE[r.reason];
    this.merke({ edit: r.undo });
    this.ordne();
    return null;
  }

  /** Gegenänderung des jüngsten Umbaus. */
  get gegen(): Edit | null {
    return this.zurueck.at(-1)?.edit ?? null;
  }

  /** Was „Vor“ täte. */
  get kommend(): Edit | null {
    return this.vor.at(-1)?.edit ?? null;
  }

  nimmZurueck(): string | null {
    return this.wende(this.zurueck, this.vor, 'Es gibt nichts zurückzunehmen.');
  }

  wiederhole(): string | null {
    return this.wende(this.vor, this.zurueck, 'Es gibt nichts zu wiederholen.');
  }

  /** Nimmt die jüngste Änderung von `von`, die Gegenänderung kommt auf `nach`. */
  private wende(von: Schritt[], nach: Schritt[], leer: string): string | null {
    const schritt = von.pop();
    if (!schritt) return leer;
    const { edit, nr } = schritt;
    let gegen: Edit | null = null;
    if (edit) {
      const r = applyCommand(this.site, { kind: 'edit', edit });
      if (r.ok) gegen = r.undo;
      else if (r.reason !== 'nothing') {
        // Fehlen nur gerade die Bretter, bleibt der Schritt aufgehoben. Sonst passt er nicht mehr und fällt weg.
        if (r.reason === 'material') von.push(schritt);
        return GRUENDE[r.reason];
      }
    }
    // Was der Bauhelfer zu diesem Schritt noch bauen wollte, geht mit und kommt beim Wiederholen zurück.
    const wartet = nr === undefined ? [] : this.rest.filter((t) => t.nr === nr);
    this.rest = [...this.rest.filter((t) => t.nr !== nr), ...(schritt.rest ?? [])];
    nach.push({ edit: gegen, nr, rest: wartet });
    this.ordne();
    return null;
  }
}

interface Schritt {
  edit: Edit | null;
  /** Nur bei Bauplänen. */
  nr?: number;
  rest?: HelferTeil[];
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
