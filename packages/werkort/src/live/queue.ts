import { LIVE_TICK_MS, type Act, type Beat, type Entry, type LivePoint, type Welcome } from './types';

/** So lange nach dem letzten Stand kommt der nächste: mit neuen Handgriffen, sonst nur, damit Nachzügler wenig nachrechnen. */
const SAVE_BUSY_MS = 60_000;
const SAVE_IDLE_MS = 300_000;
const SAVE_ENTRIES = 1500;
/** Kommt der Stand bis dahin nicht an, soll ihn jemand anderes schicken. */
const SAVE_WAIT_MS = 20_000;
/** Nach einem Neustart des Servers: Abstand zu Takten, die vorher vielleicht schon angesagt waren. */
const RESTART_TICKS = 20;
/** War der Server so lange fort, gilt die Zeit als Abwesenheit, statt Takt für Takt nachgerechnet zu werden. */
const LOST_TICKS = (10 * 60_000) / LIVE_TICK_MS;

/** Was die Ablage hält; die Reihe selbst liegt daneben, ein Eintrag je Handgriff. */
export interface QueueState {
  /** Fassung der Rechenregeln; nur gleiche rechnen gleich. */
  version: string;
  base: LivePoint;
  seq: number;
  /** Takt und Uhrzeit, von denen aus gezählt wird. */
  from: { tick: number; at: number };
  /** Niemand da: Die Uhr steht. */
  paused: boolean;
  announced: number;
  /** Letzter Handgriff je Gerät. */
  counts: Record<string, number>;
}

export const newQueue = (version: string, now: number): QueueState => ({
  version, base: { seq: 0, tick: 0, ms: now }, seq: 0, from: { tick: 0, at: now }, paused: true, announced: 0, counts: {},
});

/** Reiht Handgriffe auf. Ohne Uhr, Netz und Ablage; `flush` nennt, was vor dem Verschicken gespeichert sein muss. */
export class LiveQueue<C> {
  /** Gerät → Person. */
  private readonly online = new Map<string, string>();
  private fresh: Entry<C>[] = [];
  private savedAt: number;
  private saving: { seq: number; by: string; until: number } | null = null;

  /** `saver`: Der Server rechnet selbst und sichert immer (`city.ts`), sonst reihum ein Gerät. */
  constructor(readonly state: QueueState, private readonly log: Entry<C>[], now: number, private readonly saver?: string) {
    this.savedAt = now;
    if (state.paused) return;
    const { announced, from } = state;
    const tick = Math.max(this.tickAt(now), announced + RESTART_TICKS);
    if (tick - announced < LOST_TICKS) state.from = { tick, at: now };
    else Object.assign(state, { paused: true, from: { tick: announced + RESTART_TICKS, at: Math.min(now, from.at + (announced + RESTART_TICKS - from.tick) * LIVE_TICK_MS) } });
    state.announced = state.from.tick;
  }

  private tickAt(now: number): number {
    const { from, paused, announced } = this.state;
    return paused ? from.tick : Math.max(announced, from.tick + Math.floor((now - from.at) / LIVE_TICK_MS));
  }

  private push(act: Act<C>, now: number): Entry<C> {
    const entry = { seq: ++this.state.seq, tick: Math.max(this.tickAt(now), this.state.announced + 1), act };
    this.log.push(entry);
    this.fresh.push(entry);
    return entry;
  }

  /** `version`: Hier wird gerade mit einer anderen Fassung gespielt.*/
  join(who: string, dev: string, version: string, now: number): Welcome<C> | 'version' {
    const { state } = this;
    if (version !== state.version && this.online.size > 0) return 'version';
    if (this.online.size === 0) {
      state.version = version;
      if (state.paused) {
        const { tick, at } = state.from;
        state.paused = false;
        state.from = { tick, at: now };
        if (state.seq > 0 || state.base.seq > 0) this.push({ k: 'away', from: at, to: Math.max(at, now) }, now);
      }
    }
    this.online.set(dev, who);
    // Noch nicht Verschicktes kommt gleich mit dem nächsten Schlag, auch hierher.
    const sent = this.log.slice(0, this.log.length - this.fresh.length);
    return { log: sent, tick: state.announced, seq: sent.at(-1)?.seq ?? state.base.seq, n: state.counts[dev] ?? 0 };
  }

  leave(dev: string, now: number): void {
    this.online.delete(dev);
    if (this.online.size > 0 || this.state.paused) return;
    // Wer selbst sichert, tut es, bevor alle weg sind: Dann liegt keine offene Reihe herum.
    if (this.saver !== undefined && this.log.at(-1)?.act.k !== 'save' && this.log.length > 0) this.requestSave(now);
    this.state.from = { tick: Math.max(this.tickAt(now), this.log.at(-1)?.tick ?? 0), at: now };
    this.state.announced = this.state.from.tick;
    this.state.paused = true;
    this.saving = null;
  }

  /** Nimmt den `n`-ten Handgriff an. Bekanntes und Lücken fallen weg; das Gerät schickt sie nach dem Ankommen noch einmal. */
  act(dev: string, n: number, c: C, now: number): boolean {
    const { counts } = this.state;
    const who = this.online.get(dev);
    if (who === undefined || n !== (counts[dev] ?? 0) + 1) return false;
    counts[dev] = n;
    this.push({ k: 'do', who, dev, n, c }, now);
    return true;
  }

  /** Ein Handgriff des Servers selbst, etwa eine Rücknahme. */
  order(who: string, c: C, now: number): void {
    this.push({ k: 'do', who, dev: this.saver ?? '', n: 0, c }, now);
  }

  /** Lässt den Server gleich sichern. */
  requestSave(now: number): void {
    const by = this.saver ?? '';
    this.saving = { seq: this.push({ k: 'save', by }, now).seq, by, until: now + SAVE_WAIT_MS };
  }

  /** Wer die Gruppe verlässt, verschwindet aus dem Stand aller. */
  forget(who: string, now: number): void {
    for (const [dev, person] of [...this.online]) if (person === who) this.online.delete(dev);
    this.push({ k: 'left', who }, now);
  }

  /** Einmal je Schlag. Erst `entries` und `state` speichern, dann verschicken. */
  flush(now: number): Beat<C> {
    const { state } = this;
    if (!state.paused) this.askForSave(now);
    const entries = this.fresh;
    this.fresh = [];
    state.announced = Math.max(this.tickAt(now), entries.at(-1)?.tick ?? 0);
    return { tick: state.announced, entries };
  }

  private askForSave(now: number): void {
    const { log, online, saving } = this;
    if (saving && now < saving.until) return;
    const devices = [...online.keys()].sort();
    if (devices.length === 0) return;
    const age = now - this.savedAt;
    const work = log.some(({ act }) => act.k !== 'save');
    if (!saving && age < (work ? SAVE_BUSY_MS : SAVE_IDLE_MS) && log.length < SAVE_ENTRIES) return;
    if (this.saver !== undefined) return this.requestSave(now);
    // Beim zweiten Versuch das nächste Gerät.
    const by = devices[(devices.indexOf(saving?.by ?? '') + 1) % devices.length]!;
    this.saving = { seq: this.push({ k: 'save', by }, now).seq, by, until: now + SAVE_WAIT_MS };
  }

  /** Darf dieser Stand den gespeicherten ablösen? */
  mayStore(point: LivePoint): boolean {
    const entry = this.log.find(({ seq }) => seq === point.seq);
    return entry?.act.k === 'save' && entry.tick === point.tick && point.seq > this.state.base.seq;
  }

  /** Der Stand ist gespeichert: Die Reihe bis dorthin braucht niemand mehr. Zurück kommt, was aus der Ablage kann. */
  stored(point: LivePoint, now: number): number[] {
    this.state.base = point;
    this.savedAt = now;
    if (this.saving && this.saving.seq <= point.seq) this.saving = null;
    // Von Geräten, die fort sind, kann nichts Altes mehr kommen, ohne dass sie vorher neu laden.
    for (const dev of Object.keys(this.state.counts)) if (!this.online.has(dev) && !this.log.some(({ seq, act }) => seq > point.seq && act.k === 'do' && act.dev === dev)) delete this.state.counts[dev];
    const old = this.log.filter(({ seq }) => seq <= point.seq);
    this.log.splice(0, old.length);
    return old.map(({ seq }) => seq);
  }
}
