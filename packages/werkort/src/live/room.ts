import { LiveQueue, newQueue, type QueueState } from './queue';
import type { Beat, Entry, LivePoint, Welcome } from './types';

/** Abstand, in dem Neues an alle geht. */
export const BEAT_MS = 200;
/** Schlüssel einer Gruppe oder Ausweis einer Klasse (`validToken` in `packages/online/src/org.ts`); wem er gehört, prüft der Raum. */
const TOKEN = /^[\x21-\x7e]{8,128}$/;
const DEVICE = /^[0-9a-f]{16}$/;
const VERSION = /^[0-9A-Za-z.:-]{1,64}$/;
/** Ein Zug bis 4000 Zeichen samt Umschlag. */
const MAX_CHARS = 4200;

/** Vom Gerät: `hello` einmal nach dem Verbinden, dann `act` je Handgriff. */
export type ToRoom = { t: 'hello'; key: string; dev: string; version: string; name?: string; cut?: number } | { t: 'act'; n: number; c: unknown };
/** `version`: Hier wird mit einer anderen Fassung der App gespielt. `denied`: nicht in der Gruppe. `view`: Satz Ersatznummern einer Stadt (`numbers.ts`). */
export type FromRoom<C = unknown> =
  | { t: 'welcome'; you: string; revision: number; base: LivePoint; welcome: Welcome<C>; online: string[]; cut?: number; view?: string }
  /** Der Server hat den Stand außer der Reihe geändert (`CityRoom.edit`): alles neu laden, Unterwegsiges verfällt. */
  | { t: 'again' }
  | { t: 'beat'; beat: Beat<C>; online?: string[] }
  /** Der Stand an der Stelle `seq` liegt jetzt beim Server; `print` ist sein Fingerabdruck (`cityPrint`). */
  | { t: 'stored'; seq: number; revision: number; print: string }
  /** Bis dahin (Uhrzeit in Millisekunden) baut diese Person in der Stadt nicht mit; 0 = wieder frei. */
  | { t: 'banned'; until: number }
  | { t: 'version' }
  | { t: 'denied' };

export function readToRoom(message: unknown): ToRoom | null {
  if (typeof message !== 'string' || message.length > MAX_CHARS) return null;
  try {
    const m = JSON.parse(message) as Record<string, unknown> | null;
    if (m?.t === 'act' && Number.isSafeInteger(m.n) && m.c !== undefined) return { t: 'act', n: m.n as number, c: m.c };
    if (m?.t === 'hello' && [[m.key, TOKEN], [m.dev, DEVICE], [m.version, VERSION]].every(([v, form]) => typeof v === 'string' && (form as RegExp).test(v))) {
      return { t: 'hello', key: m.key as string, dev: m.dev as string, version: m.version as string, ...(typeof m.name === 'string' ? { name: m.name.slice(0, 80) } : {}), ...(Number.isSafeInteger(m.cut) ? { cut: m.cut as number } : {}) };
    }
  } catch {
    /* kein JSON */
  }
  return null;
}

export const isLivePoint = (v: unknown): v is LivePoint => typeof v === 'object' && v !== null && ['seq', 'tick', 'ms'].every((k) => Number.isSafeInteger((v as Record<string, unknown>)[k]) && (v as Record<string, number>)[k]! >= 0);

export interface RoomStore {
  load(): Promise<{ state: QueueState; log: Entry<unknown>[] } | null>;
  /** Alles oder nichts. */
  commit(state: QueueState, add: readonly Entry<unknown>[], drop: readonly number[]): Promise<void>;
}

export interface Line {
  send(text: string): void;
  close(): void;
}

/** Die offene Runde einer Gruppe: Verbindungen und Reihe. Aufrufe müssen nacheinander kommen; Uhr und Ablage gibt der Server. */
export class LiveRoom {
  private readonly lines = new Map<Line, { who: string; dev: string }>();
  private told = '';

  private constructor(private readonly store: RoomStore, private readonly queue: LiveQueue<unknown>) {}

  /** `stored`: Stelle, an der der gespeicherte Werkort liegt; nach einem Absturz kann er der Ablage der Reihe voraus sein. */
  static async open(store: RoomStore, stored: LivePoint | undefined, now: number): Promise<LiveRoom> {
    const saved = await store.load();
    const queue = new LiveQueue(saved?.state ?? newQueue('', now), saved?.log ?? [], now);
    const room = new LiveRoom(store, queue);
    if (stored && queue.mayStore(stored)) await room.stored(stored, now);
    return room;
  }

  get size(): number {
    return this.lines.size;
  }

  private get online(): string[] {
    return [...new Set([...this.lines.values()].map(({ who }) => who))].sort();
  }

  hello(line: Line, who: string, { dev, version }: { dev: string; version: string }, revision: number, now: number): void {
    // Dasselbe Gerät nach einem Abbruch: Die alte Leitung ist tot, auch wenn sie das noch nicht gemerkt hat.
    for (const [old, at] of [...this.lines]) {
      if (at.dev !== dev) continue;
      this.lines.delete(old);
      old.close();
    }
    const welcome = this.queue.join(who, dev, version, now);
    if (welcome === 'version') {
      say(line, { t: 'version' });
      return line.close();
    }
    this.lines.set(line, { who, dev });
    say(line, { t: 'welcome', you: who, revision, base: this.queue.state.base, welcome, online: this.online });
  }

  act(line: Line, n: number, c: unknown, now: number): void {
    const at = this.lines.get(line);
    // Eine Lücke: Nach dem Neuverbinden schickt das Gerät noch einmal, was fehlt.
    if (at && !this.queue.act(at.dev, n, c, now)) this.cut(line, now);
  }

  private cut(line: Line, now: number): void {
    this.gone(line, now);
    line.close();
  }

  /** Eine Leitung ist zu. */
  gone(line: Line, now: number): void {
    const at = this.lines.get(line);
    if (!at) return;
    this.lines.delete(line);
    this.queue.leave(at.dev, now);
  }

  /** Die Gruppe gibt es nicht mehr. */
  closeAll(): void {
    for (const line of [...this.lines.keys()]) {
      say(line, { t: 'denied' });
      line.close();
    }
    this.lines.clear();
  }

  /** `who` darf nicht mehr mitbauen; Beutel und Werkzeug bleiben liegen. */
  dismiss(who: string, now: number): void {
    for (const [line, at] of [...this.lines]) {
      if (at.who !== who) continue;
      say(line, { t: 'denied' });
      this.cut(line, now);
    }
  }

  /** `who` ist ganz weg, samt Beutel und Werkzeug. */
  async forget(who: string, now: number): Promise<void> {
    this.dismiss(who, now);
    this.queue.forget(who, now);
    await this.beat(now);
  }

  /** Schreibt Neues und verschickt es danach. */
  async beat(now: number): Promise<void> {
    const beat = this.queue.flush(now);
    if (beat.entries.length > 0 || this.lines.size === 0) await this.store.commit(this.queue.state, beat.entries, []);
    const online = this.online;
    const news = online.join() !== this.told;
    this.told = online.join();
    const text = JSON.stringify({ t: 'beat', beat, ...(news ? { online } : {}) } satisfies FromRoom);
    for (const line of this.lines.keys()) send(line, text);
  }

  mayStore(point: LivePoint): boolean {
    return this.queue.mayStore(point);
  }

  async stored(point: LivePoint, now: number, what?: { revision: number; print: string }): Promise<void> {
    await this.store.commit(this.queue.state, [], this.queue.stored(point, now));
    if (what) for (const line of this.lines.keys()) say(line, { t: 'stored', seq: point.seq, ...what });
  }
}

export const say = (line: Line, message: FromRoom): void => send(line, JSON.stringify(message));
export function send(line: Line, text: string): void {
  try {
    line.send(text);
  } catch {
    /* schon zu; das Ende meldet die Leitung selbst */
  }
}
