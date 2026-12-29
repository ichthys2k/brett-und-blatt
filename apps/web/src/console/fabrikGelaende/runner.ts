/*
 * Lässt die Fabrik am Hang in echter Zeit laufen und merkt sich, was Bühne und Anzeige brauchen. Rechnet im Bild selbst: Auch die
 * volle Fabrik braucht je Spielsekunde nur etwa eine Millisekunde. Ohne three und React.
 */
import { TICKS_PER_SECOND } from '@brett-und-blatt/fabrik';
import type { Lauf, Puls } from '../echazwerk/protokoll';
import type { Zug } from '../echazwerk/zug';
import type { Draft, StoreRef, Works } from './works';

/** Nach einer Pause des Fensters wird höchstens so viel nachgerechnet (Sekunden). */
const CATCH_UP = 0.25;
/** So oft sagt der Kern, was sich staut (Takte). */
const PULSE = 10;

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
  private time: number;
  private near: readonly ReadonlySet<number>[] = [];
  private readonly listeners = new Set<() => void>();

  /** `locked`: Warum hier nicht gebaut werden kann; die Fabrik läuft trotzdem. */
  constructor(readonly works: Works, public locked: string | null = null) {
    this.time = works.hills[0]!.site.tick;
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
    const before = first.site.tick;
    this.time += Math.min(CATCH_UP, seconds) * TICKS_PER_SECOND;
    works.run(Math.floor(this.time));
    const { tick } = first.site;
    // Reicht die Zeit nicht, bleibt die Uhr stehen, statt der Rechnung davonzulaufen.
    this.time = Math.min(this.time, tick + 0.999);
    works.hills.forEach((hill, i) => {
      const own = near[i]!;
      if (tick !== before || own !== this.near[i] || (own.size > 0 && this.runs[i]?.fassung !== hill.bau.fassung)) this.runs[i] = own.size > 0 ? hill.ort.lauf(own) : null;
    });
    this.near = [...near];
    if (Math.floor(tick / PULSE) !== Math.floor(before / PULSE)) this.beat();
    this.compute = performance.now() - start;
    return this.time;
  }

  private beat(): void {
    this.pulses = this.works.hills.map((hill) => hill.ort.puls());
    this.changed();
  }

  private changed(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  build(area: number, zug: Zug): boolean {
    return this.change(() => this.works.build(area, zug));
  }

  level(area: number, cell: number): boolean {
    return this.change(() => this.works.hills[area]!.level(cell));
  }

  dig(area: number, cell: number): boolean {
    return this.change(() => this.works.dig(area, cell));
  }

  markHeap(area: number, cell: number, points: number): boolean {
    return this.change(() => this.works.hills[area]!.markHeap(cell, points));
  }

  removeHeap(area: number, id: number): boolean {
    return this.change(() => this.works.hills[area]!.removeHeap(id));
  }

  setSoil(quarry: StoreRef, soil: boolean): boolean {
    return this.change(() => this.works.setSoil(quarry, soil));
  }

  undo(): boolean {
    return this.change(() => this.works.undo());
  }

  redo(): boolean {
    return this.change(() => this.works.redo());
  }

  sort(store: StoreRef, ware: number): boolean {
    return this.change(() => this.works.sort(store, ware));
  }

  saveLine(draft: Draft, old?: { area: number; id: number }): boolean {
    return this.change(() => this.works.saveLine(draft, old));
  }

  removeLine(line: { area: number; id: number }): void {
    this.change(() => {
      this.works.removeLine(line);
      return null;
    });
  }

  lock(reason: string): void {
    this.locked = reason;
    this.message = { text: reason };
    this.changed();
  }

  /** Führt einen Umbau aus, wenn hier gebaut werden darf; `act` gibt `null` oder den Grund zurück. */
  private change(act: () => string | null): boolean {
    const reason = this.locked ?? act();
    if (reason === null) this.changes++;
    this.message = reason ? { text: reason } : null;
    this.beat();
    return reason === null;
  }
}
