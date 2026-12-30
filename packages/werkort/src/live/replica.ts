import { LIVE_TICK_MS, type Beat, type Entry, type LivePoint, type Welcome } from './types';

/** Was auf dem Gerät gerechnet wird. Alles darf nur von den Angaben hier abhängen, nie von Uhr, Bildrate oder Browser. */
export interface LiveWorld<C> {
  /** Rechnet einen Takt; `ms` ist die Uhrzeit danach. */
  tick(ms: number): void;
  act(who: string, c: C): void;
  away(from: number, to: number): void;
  left(who: string): void;
  /** Legt den Stand ab und lädt ihn neu, damit alle mit demselben weiterrechnen wie jemand, der jetzt erst kommt. */
  reload(): void;
}

/** So weit hinkt das Bild der Reihe höchstens hinterher, bevor es aufholt. */
const LAG_TICKS = 6;
/** Je Bild höchstens so viele Takte, sonst steht das Bild beim Aufholen. */
const FRAME_TICKS = 40;

/** Rechnet die gemeinsame Reihe nach und merkt sich eigene Handgriffe, bis sie darin auftauchen. */
export class LiveReplica<C> {
  private queue: Entry<C>[] = [];
  private known: number;
  private seq: number;
  private tick: number;
  private ms: number;
  private rest = 0;
  private open: { n: number; c: C }[] = [];
  private n = 0;

  /** `save`: Hier legen alle ihren Stand ab; bei `mine` schickt ihn dieses Gerät zum Server. `send`: Handgriff abschicken. */
  constructor(private readonly world: LiveWorld<C>, private readonly dev: string, base: LivePoint, private readonly hooks: { send(n: number, c: C): void; save(point: LivePoint, mine: boolean): void }) {
    ({ seq: this.seq, tick: this.tick, ms: this.ms } = base);
    this.known = base.tick;
  }

  get point(): LivePoint {
    return { seq: this.seq, tick: this.tick, ms: this.ms };
  }

  /** Takte, die schon feststehen, aber noch nicht gerechnet sind. */
  get behind(): number {
    return this.known - this.tick;
  }

  /** Nach jedem Verbinden. `false`: Der Server hat seinen Stand weitergeschoben, hier fehlt ein Stück; neu laden. */
  welcome({ log, tick, seq, n }: Welcome<C>): boolean {
    // Der Server weiß nichts mehr von Takten, die hier schon gerechnet sind.
    if (tick < this.tick || !this.receive({ tick, entries: log }) || this.last < seq) return false;
    // Was unterwegs verloren ging, noch einmal, in derselben Reihenfolge.
    this.open = this.open.filter((a) => a.n > n).map(({ c }, k) => ({ n: n + 1 + k, c }));
    this.n = n + this.open.length;
    for (const a of this.open) this.hooks.send(a.n, a.c);
    return true;
  }

  private get last(): number {
    return this.queue.at(-1)?.seq ?? this.seq;
  }

  /** `false`: In der Reihe fehlt etwas. */
  receive({ tick, entries }: Beat<C>): boolean {
    let { last } = this;
    for (const entry of entries) {
      if (entry.seq <= last) continue;
      if (entry.seq !== last + 1) return false;
      this.queue.push(entry);
      last = entry.seq;
      const { act } = entry;
      if (act.k === 'do' && act.dev === this.dev) this.open = this.open.filter((a) => a.n > act.n);
    }
    this.known = Math.max(this.known, tick);
    return true;
  }

  /** Was noch nicht in der Reihe steht. Wer neu laden muss, gibt es der nächsten Rechnung mit `resume`. */
  get unsent(): readonly { n: number; c: C }[] {
    return this.open;
  }

  /** Vor dem ersten `welcome`. */
  resume(unsent: readonly { n: number; c: C }[]): void {
    this.open = [...unsent];
  }

  act(c: C): void {
    const a = { n: ++this.n, c };
    this.open.push(a);
    this.hooks.send(a.n, c);
  }

  /** Eigene Handgriffe, die noch nicht zurück sind. */
  get waiting(): number {
    return this.open.length;
  }

  /** Einmal je Bild; `dt` in Sekunden. */
  frame(dt: number): void {
    this.rest += (Math.max(0, dt) * 1000) / LIVE_TICK_MS;
    let n = Math.floor(this.rest);
    this.rest -= n;
    if (this.behind > LAG_TICKS) n = Math.max(n, this.behind - LAG_TICKS);
    // Ein eigener Handgriff ist zurück: gleich bis zu ihm rechnen, damit man ihn ohne Verzug sieht.
    for (const { tick, act } of this.queue) if (act.k === 'do' && act.dev === this.dev) n = Math.max(n, tick - this.tick);
    this.run(Math.min(n, this.behind, FRAME_TICKS));
    // Es gibt nichts zu rechnen: Die Zeit nicht ansparen.
    if (this.behind === 0) this.rest = 0;
  }

  /** Rechnet sofort alles, was feststeht. */
  catchUp(): void {
    this.run(this.behind);
  }

  private run(ticks: number): void {
    this.settle();
    for (let k = 0; k < ticks; k++) {
      this.tick++;
      this.ms += LIVE_TICK_MS;
      this.world.tick(this.ms);
      this.settle();
    }
  }

  private settle(): void {
    while (this.queue[0] && this.queue[0].tick <= this.tick) this.apply(this.queue.shift()!);
  }

  private apply({ seq, act }: Entry<C>): void {
    this.seq = seq;
    if (act.k === 'do') this.world.act(act.who, act.c);
    else if (act.k === 'away') {
      this.world.away(act.from, act.to);
      this.ms = Math.max(this.ms, act.to);
    } else if (act.k === 'left') this.world.left(act.who);
    else {
      this.world.reload();
      this.hooks.save(this.point, act.by === this.dev);
    }
  }
}
