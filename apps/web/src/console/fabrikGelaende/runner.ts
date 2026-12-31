/*
 * Lässt die Fabrik am Hang in echter Zeit laufen und merkt sich, was Bühne und Anzeige brauchen. Rechnet im Bild selbst: Auch die
 * volle Fabrik braucht je Spielsekunde nur etwa eine Millisekunde. Ohne three und React.
 *
 * Das ist zugleich, was die Bedienung von der Fabrik braucht (umbauen, zurücknehmen, weiterrechnen). Allein geschieht das gleich
 * hier; in der Gruppe schickt `gruppen/groupRunner.ts` stattdessen Züge. `done` läuft, sobald der Umbau wirklich geschehen ist.
 */
import type { Track } from '@brett-und-blatt/bahn';
import { BAUSTELLE_WEG, brichBaustelleAb, eile } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { TICKS_PER_SECOND, WARES, type Edit } from '@brett-und-blatt/fabrik';
import type { Lauf, Puls } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import type { Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import type { FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { billOfEdit, billsOf } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { NO_PURSE, around, available, charge, fetchGoods, lacking, refund, stow, unload, withdraw, type Bill, type Purse, type Stow } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { FoundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import { bringStock } from '@brett-und-blatt/fabrik-gelaende/projectWork';
import { countedHere, startProject } from './projectSite';
import type { ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { lineMove, moveFor } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import type { Draft, StoreRef, Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** Nach einer Pause des Fensters wird höchstens so viel nachgerechnet (Sekunden). */
const NO_BAG = 'Hier hast du keinen Beutel.';
const CATCH_UP = 0.25;
/** So oft sagt der Kern, was sich staut (Takte). */
const PULSE = 10;

const NONE: ReadonlySet<number> = new Set();
const FREE: Bill = { houses: [], belts: 0 };

export class Runner {
  /** Waren im Bild und Stau, je Bauplatz. */
  runs: (Lauf | null)[];
  pulses: (Puls | null)[];
  /** Meldung des letzten Umbaus, je Meldung ein neues Ding. */
  message: { text: string } | null = null;
  /** Steigt mit jedem Umbau und jedem Puls. */
  version = 0;
  /** Rechenzeit des letzten Bilds in ms: Kern, Graben und Packen. */
  compute = 0;
  /** Zählt gelungene Umbauten; ohne einen wird nie zum ersten Mal gesichert. */
  changes = 0;
  protected time: number;
  /** Takt beim letzten Bild. */
  private drawn: number;
  private near: readonly ReadonlySet<number>[] = [];
  private readonly listeners = new Set<() => void>();
  /** Hört auf jeden gelungenen Umbau der eigenen Person (Starthilfe). */
  onOwn: ((move: FactoryMove) => void) | null = null;

  /** Der eigene Beutel, aus dem Bauen bezahlt wird; `null` = Bauen ist frei (Proben). */
  purse: Purse | null = null;

  /** `locked`: Warum hier nicht gebaut werden kann; die Fabrik läuft trotzdem. */
  constructor(readonly works: Works, public locked: string | null = null) {
    this.time = this.drawn = works.hills[0]!.site.tick;
    this.runs = works.hills.map(() => null);
    this.pulses = works.hills.map((hill) => hill.ort.puls());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Ein Bild weiter. Zurück kommt die Uhr in Takten mit Nachkommastellen. */
  frame(seconds: number, near: readonly ReadonlySet<number>[]): number {
    const start = performance.now();
    const { works } = this;
    const first = works.hills[0]!;
    const before = this.drawn;
    this.advance(Math.min(CATCH_UP, seconds));
    const tick = (this.drawn = first.site.tick);
    // Reicht die Zeit nicht, bleibt die Uhr stehen, statt der Rechnung davonzulaufen.
    this.time = Math.min(this.time, tick + 0.999);
    works.hills.forEach((hill, i) => {
      const own = near[i] ?? NONE;
      if (tick !== before || own !== this.near[i] || (own.size > 0 && this.runs[i]?.fassung !== hill.bau.fassung)) this.runs[i] = own.size > 0 ? hill.ort.lauf(own) : null;
    });
    this.near = [...near];
    if (Math.floor(tick / PULSE) !== Math.floor(before / PULSE)) this.beat();
    this.compute = performance.now() - start;
    return this.time;
  }

  /** Rechnet die Fabrik ein Bild weiter. */
  protected advance(seconds: number): void {
    this.time += seconds * TICKS_PER_SECOND;
    this.works.run(Math.floor(this.time));
  }

  protected beat(): void {
    this.pulses = this.works.hills.map((hill) => hill.ort.puls());
    this.changed();
  }

  private changed(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  get canUndo(): boolean {
    return this.works.canUndo;
  }

  build(area: number, zug: Zug, done?: () => void): boolean {
    // Vorher ausrechnen: Danach ist der Platz belegt.
    const move = this.onOwn && !this.locked ? moveFor(this.works, area, zug) : null;
    return this.change(() => this.paid(area, zug.art === 'haus' ? { houses: [[zug.type, 1]], belts: 0 } : FREE, () => this.works.build(area, zug), (ort) => ort.gegen), () => {
      if (move && typeof move !== 'string') this.onOwn?.(move);
      done?.();
    });
  }

  /** Legt einen Bauplatz an. Der Zug kommt aus `foundingMove`; zurücknehmen lässt er sich nicht. */
  found(move: FoundMove, done?: () => void): boolean {
    return this.change(() => this.works.found(move), () => {
      this.onOwn?.(move);
      done?.();
    });
  }

  /** „Zuerst bauen“ auf einer Baustelle. */
  rush(area: number, id: number): boolean {
    return this.change(() => eile(this.works, this.works.hills[area]!, id));
  }

  /** Bricht eine Baustelle ab; was dort liegt, kommt ins Baulager. */
  cancel(area: number, id: number): boolean {
    return this.change(() => {
      const hill = this.works.hills[area]!;
      const baustelle = hill.baustellen.find((b) => b.id === id);
      if (!baustelle) return BAUSTELLE_WEG;
      brichBaustelleAb(this.works, hill, baustelle);
      return null;
    });
  }

  level(area: number, cell: number, done?: () => void): boolean {
    return this.change(() => this.works.hills[area]!.level(cell), done);
  }

  dig(area: number, cell: number, done?: () => void): boolean {
    return this.change(() => this.works.dig(area, cell), done);
  }

  markHeap(area: number, cell: number, points: number, done?: () => void): boolean {
    return this.change(() => this.works.hills[area]!.markHeap(cell, points), done);
  }

  removeHeap(area: number, id: number): boolean {
    return this.change(() => this.works.hills[area]!.removeHeap(id));
  }

  setSoil(quarry: StoreRef, soil: boolean): boolean {
    return this.change(() => this.works.setSoil(quarry, soil));
  }

  undo(): boolean {
    return this.change(() => this.turn('undo'));
  }

  redo(): boolean {
    return this.change(() => this.turn('redo'));
  }

  private turn(way: 'undo' | 'redo'): string | null {
    const next = this.works.next(way);
    return next ? this.paid(next.area, billOfEdit(next.edit), () => this.works[way](), (ort) => (way === 'undo' ? ort.kommend : ort.gegen)) : this.works[way]();
  }

  /** Baut nur, wenn das Material reicht, und bucht danach ab, was wirklich entstanden ist. `backOf`: wo danach die Gegenänderung steht. */
  private paid(area: number, bill: Bill, act: () => string | null, backOf: (ort: Hill['ort']) => Edit | null): string | null {
    const { purse } = this;
    const { site, ort, area: here } = this.works.hills[area]!;
    const near = around(this.works, here);
    const reason = (purse && lacking(site, purse, bill, near)) ?? act();
    if (reason !== null || !purse) return reason;
    const back = backOf(ort);
    if (!back) return null;
    const bills = billsOf(site, back);
    refund(site, bills.removed);
    charge(site, purse, bills.built, near);
    return null;
  }

  /** So viel von einer Ware liegt in Baulagern und Lagerhäusern aller Plätze, für die Aufträge der Leute. */
  stored(key: string): number {
    const ware = WARES.find((w) => w.key === key);
    return ware ? this.works.hills.reduce((n, { site }) => n + available(site, NO_PURSE, ware.id), 0) : 0;
  }

  /** Nimmt höchstens `n` davon heraus und sagt, wie viele es waren. */
  withdraw(key: string, n: number): number {
    const ware = WARES.find((w) => w.key === key);
    let open = ware ? Math.min(n, this.stored(key)) : 0;
    const taken = open;
    if (taken > 0) {
      this.change(() => {
        for (const { site } of this.works.hills) {
          const here = Math.min(open, available(site, NO_PURSE, ware!.id));
          if (here > 0) withdraw(site, ware!.id, here);
          open -= here;
        }
        return null;
      });
    }
    return taken - open;
  }

  /** Legt Baumaterial aus dem Beutel ins Baulager des Platzes. */
  unload(area: number, done?: () => void): boolean {
    return this.change(() => (this.purse ? unload(this.works.hills[area]!.site, this.purse) : 'Bauen ist hier kostenlos.'), done);
  }

  /** Legt Waren aus dem Beutel ins Lagerhaus (`id` 0 = Baulager). */
  stow(area: number, what: Stow, done?: () => void): boolean {
    return this.change(() => (this.purse ? stow(this.works.hills[area]!.site, this.purse, what) : NO_BAG), done);
  }

  /** Nimmt Waren aus einem Lagerhaus in den Beutel. */
  fetch(area: number, what: Stow, done?: () => void): boolean {
    return this.change(() => (this.purse ? fetchGoods(this.works.hills[area]!.site, this.purse, what) : NO_BAG), done);
  }

  sort(store: StoreRef, ware: number): boolean {
    return this.change(() => this.works.sort(store, ware));
  }

  saveLine(draft: Draft, old?: { area: number; id: number }, done?: () => void): boolean {
    const move = this.onOwn && !this.locked ? lineMove(this.works, draft, old) : null;
    return this.change(() => this.works.saveLine(draft, old), () => {
      if (move && typeof move !== 'string') this.onOwn?.(move);
      done?.();
    });
  }

  saveRail(from: StoreRef, to: StoreRef, ware: number, travel: { there: number; back: number }, _track: Track, done: (line: { area: number; id: number }) => void): boolean {
    let line: { area: number; id: number } | null = null;
    return this.change(() => {
      const made = this.works.saveRail(from, to, ware, travel);
      if (typeof made === 'string') return made;
      line = made;
      return null;
    }, () => done(line!));
  }

  takeSample(ware: number, done?: () => void): boolean {
    return this.change(() => this.works.takeSample(ware), () => {
      this.onOwn?.({ k: 'sample', ware });
      done?.();
    });
  }

  removeLine(line: { area: number; id: number }, done?: () => void): void {
    this.change(() => {
      this.works.removeLine(line);
      return null;
    }, done);
  }

  startProject(area: number, kind: ProjectId, done?: () => void): boolean {
    return this.change(() => startProject(this.works.hills[area]!, kind), done);
  }

  /** Bringt aus dem Vorrat des Platzes, was der laufende Abschnitt noch braucht. */
  bringToProject(area: number, done?: () => void): boolean {
    return this.change(() => bringStock(this.works.hills[area]!), done);
  }

  /** Räumt die Baustelle weg; Häuser, Bahnen und Waren bleiben. */
  dropProject(area: number, done?: () => void): boolean {
    return this.change(() => {
      this.works.hills[area]!.project = null;
      return null;
    }, done);
  }

  lock(reason: string): void {
    this.locked = reason;
    this.message = { text: reason };
    this.changed();
  }

  /** Führt einen Umbau aus, wenn hier gebaut werden darf; `act` gibt `null` oder den Grund zurück. */
  private change(act: () => string | null, done?: () => void): boolean {
    const reason = this.locked ?? countedHere(this.works.hills, act);
    if (reason === null) this.changes++;
    this.message = reason ? { text: reason } : null;
    this.beat();
    if (reason === null) done?.();
    return reason === null;
  }
}
