/*
 * Lässt die Fabrik am Hang in echter Zeit laufen und merkt sich, was Bühne und Anzeige brauchen. Rechnet im Bild selbst: Auch die
 * volle Fabrik braucht je Spielsekunde nur etwa eine Millisekunde. Ohne three und React.
 */
import { TICKS_PER_SECOND } from '@brett-und-blatt/fabrik';
import type { Lauf, Puls } from '../echazwerk/protokoll';
import type { Zug } from '../echazwerk/zug';
import type { Hill } from './hill';

/** Nach einer Pause des Fensters wird höchstens so viel nachgerechnet (Sekunden). */
const CATCH_UP = 0.25;
/** So oft sagt der Kern, was sich staut (Takte). */
const PULSE = 10;

export class Runner {
  run: Lauf | null = null;
  pulse: Puls | null = null;
  /** Meldung des letzten Umbaus, je Meldung ein neues Ding. */
  message: { text: string } | null = null;
  /** Steigt mit jedem Umbau und jedem Puls. */
  version = 0;
  /** Rechenzeit des letzten Bilds in ms: Kern, Graben und Packen. */
  compute = 0;
  private time: number;
  private near: ReadonlySet<number> = new Set();
  private readonly listeners = new Set<() => void>();

  constructor(readonly hill: Hill) {
    this.time = hill.site.tick;
    this.pulse = hill.ort.puls();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Ein Bild weiter. Zurück kommt die Uhr in Takten mit Nachkommastellen. */
  frame(seconds: number, near: ReadonlySet<number>): number {
    const start = performance.now();
    const { hill } = this;
    const before = hill.site.tick;
    this.time += Math.min(CATCH_UP, seconds) * TICKS_PER_SECOND;
    hill.run(Math.floor(this.time));
    const { tick } = hill.site;
    // Reicht die Zeit nicht, bleibt die Uhr stehen, statt der Rechnung davonzulaufen.
    this.time = Math.min(this.time, tick + 0.999);
    if (tick !== before || near !== this.near || this.run?.fassung !== hill.bau.fassung) {
      this.near = near;
      this.run = near.size > 0 ? hill.ort.lauf(near) : null;
    }
    if (Math.floor(tick / PULSE) !== Math.floor(before / PULSE)) this.beat();
    this.compute = performance.now() - start;
    return this.time;
  }

  private beat(): void {
    this.pulse = this.hill.ort.puls();
    this.changed();
  }

  private changed(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  build(zug: Zug): boolean {
    return this.did(this.hill.build(zug));
  }

  level(cell: number): boolean {
    return this.did(this.hill.level(cell));
  }

  undo(): boolean {
    return this.did(this.hill.undo());
  }

  redo(): boolean {
    return this.did(this.hill.redo());
  }

  private did(reason: string | null): boolean {
    this.message = reason ? { text: reason } : null;
    this.beat();
    return reason === null;
  }
}
