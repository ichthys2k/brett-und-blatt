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
  private time: number;
  private near: readonly ReadonlySet<number>[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(readonly works: Works) {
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
    return this.did(this.works.build(area, zug));
  }

  level(area: number, cell: number): boolean {
    return this.did(this.works.hills[area]!.level(cell));
  }

  undo(): boolean {
    return this.did(this.works.undo());
  }

  redo(): boolean {
    return this.did(this.works.redo());
  }

  sort(store: StoreRef, ware: number): boolean {
    return this.did(this.works.sort(store, ware));
  }

  saveLine(draft: Draft, old?: { area: number; id: number }): boolean {
    return this.did(this.works.saveLine(draft, old));
  }

  removeLine(line: { area: number; id: number }): void {
    this.works.removeLine(line);
    this.did(null);
  }

  private did(reason: string | null): boolean {
    this.message = reason ? { text: reason } : null;
    this.beat();
    return reason === null;
  }
}
