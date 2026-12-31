/*
 * Ein gemeinsamer Stand je Stadt (#2577, Schalter `stadtwelt`). Anders als bei Gruppen rechnet der Server die Reihe selbst mit und
 * sichert, was er gerechnet hat: Ein verändertes Gerät täuscht so nur sich selbst. Dazu schreibt er mit, wer was geändert hat,
 * nimmt auf Wunsch der Leitung zurück und sperrt auf Zeit. Rein; Verbindungen, Uhr und Datenbank gibt `apps/server`.
 * Regeln in docs/spiele/stadtwelt.md.
 */
import { changedPlots, planRevert, summary, type Change, type Journal, type JournalRow, type PersonSummary, type RevertFilter, type Value } from '../journal';
import { changedEntries, fingerprint, saveWorksite, splitPersonal, type SavedWorksite } from '../save';
import type { Worksite } from '../worksite';
import { Numbers } from './numbers';
import { LiveQueue, newQueue, type QueueState } from './queue';
import { LiveReplica, type LiveWorld } from './replica';
import { say, send, type FromRoom, type Line } from './room';
import type { Beat, Entry, LivePoint } from './types';

const SERVER = 'server';
/** So viele Personen und Geräte zugleich; eine Klasse mit Zweitgeräten passt hinein. */
export const CITY_MAX_LINES = 64;
/** Größter Stand, den die Stadt annimmt (Zeichen). Darüber wird nichts mehr gesichert, sondern gemeldet. */
export const CITY_MAX_CHARS = 16_000_000;
/** So viele Sätze Ersatznummern bleiben höchstens im Speicher, auch für Geräte, die gerade keine Leitung haben. */
const VIEWS_MAX = 2 * CITY_MAX_LINES;

/** Die Rechnung des Servers samt allem, was er für Protokoll und Rücknahme braucht. */
export interface CityWorld<C> extends LiveWorld<C> {
  readonly journal: Journal;
  snapshot(point: LivePoint): Worksite;
  /** Darf `who` das hier? Was nicht, geschieht für niemanden. */
  accepts(who: string, c: unknown): c is C;
  /** Ergänzt einen erlaubten Handgriff um das, was nur der Server ausrechnet. So kommt er in die Reihe aller. */
  stamped?(who: string, c: C): C;
  /** Jetziger Wert eines Schlüssels aus dem Protokoll. */
  valueOf(key: string): Value;
  /** Handgriffe, mit denen der Server diese Änderungen vornimmt. `stuck`: Stellen, an denen das nicht mehr geht, weil dort etwas anderes steht. */
  restore(changes: readonly Change[]): { commands: C[]; stuck: number };
}

export interface CitySaved {
  revision: number;
  entries: SavedWorksite;
  queue: QueueState;
  log: Entry<unknown>[];
  /** Kennung → Ende der Sperre. */
  bans: Record<string, number>;
  /** Fassung des letzten Eingriffs außer der Reihe (`edit`), 0 ohne. */
  cut: number;
}

export interface CityStore {
  load(): CitySaved | null;
  /** Neue Handgriffe, bevor sie hinausgehen. */
  append(queue: QueueState, entries: readonly Entry<unknown>[]): void;
  /** Alles oder nichts: Stand, Protokoll und das Kürzen der Reihe gehören zusammen. */
  save(what: { revision: number; put: readonly (readonly [string, string])[]; remove: readonly string[]; queue: QueueState; drop: readonly number[]; journal: readonly JournalRow[]; cut?: number }): void;
  bans(bans: Record<string, number>): void;
  /** Protokollzeilen in der Reihenfolge ihrer Nummern. */
  journal(filter: RevertFilter): JournalRow[];
}

export interface CityHooks<C> {
  /** Fassung aller Rechenregeln: Nur Geräte mit derselben dürfen mitrechnen. */
  version: string;
  first(): Worksite;
  build(entries: SavedWorksite, base: LivePoint): CityWorld<C>;
  /** Zufällige Hexadezimalzahl, mindestens acht Stellen, für die Ersatznummern. */
  random(): string;
}

export interface RevertResult {
  /** Stellen, die zurückgehen. */
  places: number;
  /** Stellen, die bleiben, weil danach jemand anders dort gearbeitet hat oder nichts mehr hinpasst. */
  kept: number;
}

export class CityRoom<C> {
  private readonly lines = new Map<Line, { who: string; dev: string; view: Numbers }>();
  /** Person und Gerät → Ersatznummern. Nur im Speicher; ist ein Satz fort, lädt das Gerät neu. */
  private readonly views = new Map<string, Numbers>();
  /** Wem ein Gerät gehört: Seine Kennung steht in der Reihe, und Fremde sollen damit niemanden verdrängen. */
  private readonly owners = new Map<string, string>();
  private told = '';
  private saves: { point: LivePoint; worksite: Worksite; journal: JournalRow[] }[] = [];

  private constructor(
    private readonly store: CityStore,
    private readonly version: string,
    private readonly random: () => string,
    private readonly queue: LiveQueue<C>,
    private readonly world: CityWorld<C>,
    private readonly replica: LiveReplica<C>,
    private revision: number,
    private saved: SavedWorksite,
    private readonly bans: Record<string, number>,
    private readonly cut: number,
  ) {}

  /** Lädt die Stadt oder legt sie an und rechnet nach, was seit der letzten Sicherung kam. */
  static open<C>(store: CityStore, hooks: CityHooks<C>, now: number): CityRoom<C> {
    let from = store.load();
    if (!from) {
      const entries = saveWorksite({ ...hooks.first(), revision: 1 });
      const queue = newQueue(hooks.version, now);
      store.save({ revision: 1, put: Object.entries(entries), remove: [], queue, drop: [], journal: [] });
      from = { revision: 1, entries, queue, log: [], bans: {}, cut: 0 };
    }
    const state = from.queue;
    const log = [...from.log] as Entry<C>[];
    const { base } = state;
    const queue = new LiveQueue<C>(state, log, now, SERVER);
    const world = hooks.build(from.entries, base);
    const replica = new LiveReplica<C>(world, SERVER, base, { send: () => {}, save: (point) => room.keep(point) });
    const room: CityRoom<C> = new CityRoom(store, hooks.version, hooks.random, queue, world, replica, from.revision, from.entries, { ...from.bans }, from.cut);
    for (const { act } of log) if (act.k === 'do') room.owners.set(act.dev, act.who);
    replica.receive({ tick: state.announced, entries: log });
    room.advance(now);
    return room;
  }

  get size(): number {
    return this.lines.size;
  }

  private get online(): string[] {
    return [...new Set([...this.lines.values()].map(({ who }) => who))].sort();
  }

  private viewOf(who: string, dev: string): Numbers {
    const key = `${who}|${dev}`;
    const view = this.views.get(key) ?? new Numbers(this.random(), this.random);
    // Zuletzt Gebrauchtes steht hinten.
    this.views.delete(key);
    this.views.set(key, view);
    const online = new Set([...this.lines.values()].map((at) => at.view));
    for (const [old, other] of this.views) {
      if (this.views.size <= VIEWS_MAX) break;
      if (other !== view && !online.has(other)) this.views.delete(old);
    }
    return view;
  }

  /** Der gesicherte Stand für ein Gerät, das gerade ankommt, mit dessen Ersatznummern. Ohne `dev` gelten sie nur für diese Antwort. */
  standFor(who: string, dev?: string): { revision: number; entries: SavedWorksite; view: string } {
    const view = dev === undefined ? new Numbers(this.random(), this.random) : this.viewOf(who, dev);
    return { revision: this.revision, entries: view.entries(this.saved), view: view.id };
  }

  hello(line: Line, who: string, { dev, version, cut }: { dev: string; version: string; cut?: number }, now: number): void {
    // Das Gerät rechnet noch mit dem Stand vor einem Eingriff; seine Züge träfen womöglich den falschen Bauplatz.
    if (cut !== undefined && cut !== this.cut) {
      say(line, { t: 'again' });
      return line.close();
    }
    if (dev === SERVER || (this.owners.get(dev) ?? who) !== who) {
      say(line, { t: 'denied' });
      return line.close();
    }
    this.owners.set(dev, who);
    for (const [old, at] of [...this.lines]) {
      if (at.dev !== dev) continue;
      this.lines.delete(old);
      old.close();
    }
    const welcome = version === this.version && this.lines.size < CITY_MAX_LINES ? this.queue.join(who, dev, version, now) : 'version';
    if (welcome === 'version') {
      say(line, { t: 'version' });
      return line.close();
    }
    const view = this.viewOf(who, dev);
    this.lines.set(line, { who, dev, view });
    const log = welcome.log.map((entry) => view.row(entry, dev));
    say(line, { t: 'welcome', you: view.of(who), revision: this.revision, base: this.queue.state.base, welcome: { ...welcome, log }, online: this.online.map(view.of).sort(), cut: this.cut, view: view.id });
    if (this.banned(who, now)) say(line, { t: 'banned', until: this.bans[who]! });
  }

  private banned(who: string, now: number): boolean {
    return (this.bans[who] ?? 0) > now;
  }

  act(line: Line, n: number, c: unknown, now: number): void {
    const at = this.lines.get(line);
    if (!at) return;
    // Der Platz in der Zählung bleibt, sonst käme das Gerät aus dem Tritt; getan wird nichts.
    const what = this.banned(at.who, now) || !this.world.accepts(at.who, c) ? null : this.world.stamped?.(at.who, c) ?? c;
    if (!this.queue.act(at.dev, n, what as C, now)) {
      this.gone(line, now);
      line.close();
    }
  }

  gone(line: Line, now: number): void {
    const at = this.lines.get(line);
    if (!at) return;
    this.lines.delete(line);
    this.queue.leave(at.dev, now);
  }

  /** `who` gehört nicht mehr dazu: Beutel und Werkzeug verschwinden aus dem Stand aller. */
  forget(who: string, now: number): void {
    for (const [line, at] of [...this.lines]) {
      if (at.who !== who) continue;
      say(line, { t: 'denied' });
      this.gone(line, now);
      line.close();
    }
    for (const key of [...this.views.keys()]) if (key.startsWith(`${who}|`)) this.views.delete(key);
    this.queue.forget(who, now);
    delete this.bans[who];
    this.store.bans(this.bans);
    this.saveNow(now);
  }

  closeAll(): void {
    for (const line of [...this.lines.keys()]) {
      say(line, { t: 'denied' });
      line.close();
    }
    this.lines.clear();
  }

  /** Einmal je Schlag: aufschreiben, verschicken, selbst rechnen, bei Bedarf sichern. */
  beat(now: number): void {
    const beat = this.queue.flush(now);
    if (beat.entries.length > 0 || this.lines.size === 0) this.store.append(this.queue.state, beat.entries);
    const online = this.online;
    const news = online.join() !== this.told;
    this.told = online.join();
    this.tell(beat, news ? online : null);
    this.replica.receive(beat);
    this.advance(now);
  }

  private tell(beat: Beat<C>, online: readonly string[] | null): void {
    // Die meisten Schläge bringen nichts Neues und lauten für alle gleich.
    const quiet = beat.entries.length === 0 && !online ? JSON.stringify({ t: 'beat', beat } satisfies FromRoom) : null;
    for (const [line, { dev, view }] of this.lines) {
      send(line, quiet ?? JSON.stringify({ t: 'beat', beat: { ...beat, entries: beat.entries.map((entry) => view.row(entry, dev)) }, ...(online ? { online: online.map(view.of).sort() } : {}) } satisfies FromRoom));
    }
  }

  private keep(point: LivePoint): void {
    this.saves.push({ point, worksite: this.world.snapshot(point), journal: this.world.journal.take(point.ms) });
  }

  private advance(now: number): void {
    this.replica.catchUp();
    for (const { point, worksite, journal } of this.saves) {
      const revision = this.revision + 1;
      const entries = saveWorksite({ ...worksite, revision });
      const size = Object.entries(entries).reduce((sum, [key, text]) => sum + key.length + text.length, 0);
      if (size > CITY_MAX_CHARS) throw new Error(`Der Stand der Stadt ist zu groß: ${size} Zeichen`);
      const drop = this.queue.stored(point, now);
      this.store.save({ revision, ...changedEntries(this.saved, entries), queue: this.queue.state, drop, journal });
      this.revision = revision;
      this.saved = entries;
      if (this.lines.size === 0) continue;
      // Wie `cityPrint`, nur der persönliche Teil je Gerät.
      const [common, personal] = splitPersonal(entries);
      const print = fingerprint(common);
      for (const [line, { view }] of this.lines) say(line, { t: 'stored', seq: point.seq, revision, print: `${print}.${fingerprint(view.entries(personal))}` });
    }
    this.saves = [];
  }

  /** Sichert sofort; danach steht das ganze Protokoll in der Ablage. */
  private saveNow(now: number): void {
    this.queue.requestSave(now);
    this.beat(now);
  }

  // Für die Leitung. Wer das darf, prüft der Server.

  /** Der Stand von jetzt, frisch gesichert. */
  current(now: number): SavedWorksite {
    this.saveNow(now);
    return this.saved;
  }

  /**
   * Wer in der Zeit etwas geändert hat, dazu alle Gesperrten: Sonst ließe sich eine Sperre nicht mehr finden.
   * `plots` nennt alle veränderten Felder, auch wenn der Filter nur einige meint.
   */
  people(filter: Omit<RevertFilter, 'who'>, now: number): { people: (PersonSummary & { until: number })[]; plots: { plot: string; places: number }[] } {
    this.saveNow(now);
    const journal = this.store.journal(filter);
    const active = summary(journal, filter);
    const others = Object.keys(this.bans).filter((who) => this.banned(who, now) && !active.some((p) => p.who === who)).sort();
    const people = [...active, ...others.map((who) => ({ who, places: 0, last: 0, plot: '' }))].map((p) => ({ ...p, until: this.banned(p.who, now) ? this.bans[p.who]! : 0 }));
    return { people, plots: changedPlots(journal, { from: filter.from, to: filter.to }) };
  }

  /** `probe`: nur nachsehen, was geschähe. */
  revert(filter: RevertFilter, probe: boolean, now: number): RevertResult {
    this.saveNow(now);
    const plan = planRevert(this.store.journal(filter), (key) => this.world.valueOf(key), filter);
    const { commands, stuck } = this.world.restore(plan.changes);
    if (!probe && commands.length > 0) {
      for (const c of commands) this.queue.order(LEAD, c, now);
      this.saveNow(now);
    }
    return { places: plan.changes.length - stuck, kept: plan.kept + stuck };
  }

  /**
   * Ändert den gesicherten Stand außer der Reihe, etwa um einen Bauplatz zu entfernen; `null` von `change` lässt ihn, wie er ist.
   * `journal`: Protokollzeilen, die danach anders lauten. Alle Geräte müssen neu laden, und dieser Raum ist danach verbraucht:
   * Der Server öffnet ihn neu aus der Ablage.
   */
  edit(change: (entries: SavedWorksite, revision: number) => SavedWorksite | null, journal: () => readonly JournalRow[], now: number): boolean {
    for (const [line, { dev }] of [...this.lines]) {
      this.lines.delete(line);
      this.queue.leave(dev, now);
      say(line, { t: 'again' });
      line.close();
    }
    this.saveNow(now);
    const revision = this.revision + 1;
    const entries = change(this.saved, revision);
    if (!entries) return false;
    this.store.save({ revision, ...changedEntries(this.saved, entries), queue: this.queue.state, drop: [], journal: journal(), cut: revision });
    return true;
  }

  /** `until` in der Vergangenheit hebt die Sperre auf. */
  ban(who: string, until: number, now: number): void {
    if (until > now) this.bans[who] = until;
    else delete this.bans[who];
    this.store.bans(this.bans);
    for (const [line, at] of this.lines) if (at.who === who) say(line, { t: 'banned', until: until > now ? until : 0 });
  }
}

/** Absender der Rücknahme. Mitglieder haben Kennungen aus acht Hexziffern, keines kann so heißen. */
export const LEAD = 'leitung';
