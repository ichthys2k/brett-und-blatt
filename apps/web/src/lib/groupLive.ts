/*
 * Gleichzeitiges Bauen an einem gemeinsamen Werkort, heute an dem einer Stadt (`cityWork.ts`, #2577): lädt den Stand, hält die Leitung zur
 * gemeinsamen Reihe offen und sichert, wenn der Server es diesem Gerät aufträgt. Gerechnet wird in `LiveReplica`.
 *
 * Weicht ein Gerät ab (Fingerabdruck) oder fehlt ihm ein Stück der Reihe, lädt es den Stand neu; Handgriffe, die noch nicht
 * angekommen sind, gehen danach hinaus.
 */
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { changedEntries, cityPrint, loadWorksite, saveWorksite, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { LiveReplica, type FromRoom, type LivePoint, type LiveWorld, type ToRoom } from '@brett-und-blatt/werkort/live';
import { GAME_SERVER } from './server';

export interface GroupAnswer {
  ok: boolean;
  status: number;
  value: Record<string, unknown>;
}

export const newToken = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Der Werkort, an dem alle bauen. */
const SHARED_SITE = 'gemeinsam';

const RETRY_MAX_MS = 20_000;
/** Jede Sekunde kommen mehrere Schläge; bleibt es so lange still, ist die Leitung tot. */
const SILENT_MS = 10_000;

/** `version`: Die anderen spielen mit einer anderen Fassung der App. `denied`: nicht (mehr) in der Gruppe. `broken`: Der Stand lässt sich nicht lesen. */
export type LiveState = 'connecting' | 'open' | 'lost' | 'version' | 'denied' | 'broken';

/** Was gerechnet wird. `snapshot` ist der ganze Werkort, mit der Uhrzeit der Reihe in den Fabriken. */
export interface LiveSite<C> extends LiveWorld<C> {
  snapshot(point: LivePoint, mine: boolean): Worksite;
  /** Dem Stand fehlt noch etwas, das nur ein Gerät anlegen darf: `snapshot` tut es bei `mine`, danach laden alle neu. */
  unfinished?(): boolean;
}

export interface GroupLiveOptions<C, S extends LiveSite<C>> {
  group: string;
  key: string;
  world: WorldVersions;
  /** Fassung aller Rechenregeln: Nur gleiche rechnen gleich. */
  version: string;
  first(): Worksite;
  build(worksite: Worksite, you: string, base: LivePoint, send: (c: C) => void): S;
  call(action: string, more: Record<string, unknown>): Promise<GroupAnswer | null>;
  /** Adresse der Leitung; ohne Angabe die der Gruppe. In einer Stadt (`/stadtwelt/…`) sichert der Server selbst. */
  path?: string;
  /** Bis dahin (Uhrzeit in Millisekunden) hat die Leitung das Bauen gesperrt; 0 = wieder frei. */
  onBanned?(until: number): void;
  /** Eine neue Rechnung ersetzt die bisherige. */
  onSite(site: S): void;
  onState?(state: LiveState): void;
  /** Alle, die gerade da sind, mit den Nummern dieses Geräts. */
  onOnline?(people: readonly string[]): void;
}

type StoredNews = Extract<FromRoom, { t: 'stored' }>;

interface Running<C, S> {
  site: S;
  replica: LiveReplica<C>;
}

export class GroupLive<C, S extends LiveSite<C> = LiveSite<C>> {
  private readonly dev = newToken().slice(0, 16);
  private run: Running<C, S> | null = null;
  /** Was beim Server liegt. */
  private stored: { revision: number; entries: SavedWorksite; worksite: Worksite } | null = null;
  /** Eigene Stände an den letzten Sicherungspunkten, bis feststeht, welcher beim Server liegt. */
  private marks: { point: LivePoint; worksite: Worksite }[] = [];
  /** Bestätigungen für Stellen, die dieses Gerät noch nicht gerechnet hat. */
  private readonly early = new Map<number, StoredNews>();
  private unsent: readonly { n: number; c: C }[] = [];
  private socket: WebSocket | null = null;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private silence: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  /** Letzter Eingriff des Servers außer der Reihe (`CityRoom.edit`), den die eigene Rechnung schon kennt; bei Gruppen nie. */
  private cut: number | undefined;

  /** Satz Ersatznummern, mit dem geladen wurde (`Numbers` in `@brett-und-blatt/werkort/live`). */
  private view: string | undefined;

  constructor(private readonly options: GroupLiveOptions<C, S>) {}

  open(): void {
    this.options.onState?.('connecting');
    void this.connect();
  }

  close(): void {
    this.closed = true;
    this.drop();
    clearTimeout(this.retry);
  }

  /** Einmal je Bild; `dt` in Sekunden. */
  frame(dt: number): void {
    this.run?.replica.frame(dt);
  }

  /** Rechnet sofort alles, was feststeht, etwa vor dem Verlassen. */
  catchUp(): void {
    this.run?.replica.catchUp();
  }

  /** Eigene Handgriffe, die noch unterwegs sind. */
  get waiting(): number {
    return this.run?.replica.waiting ?? 0;
  }

  get site(): S | null {
    return this.run?.site ?? null;
  }

  get point(): LivePoint | null {
    return this.run?.replica.point ?? null;
  }

  private drop(): void {
    clearTimeout(this.silence);
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }

  private end(state: LiveState): void {
    this.close();
    this.options.onState?.(state);
  }

  private later(): void {
    if (this.closed) return;
    this.options.onState?.('lost');
    clearTimeout(this.retry);
    this.retry = setTimeout(() => void this.connect(), Math.min(RETRY_MAX_MS, 500 * 2 ** this.tries++) * (0.75 + Math.random() * 0.5));
  }

  /** Vergisst die Rechnung und fängt beim Stand des Servers neu an. */
  private restart(lose = false): void {
    if (lose) this.unsent = [];
    else if (this.run) this.unsent = this.run.replica.unsent;
    this.run = null;
    this.stored = null;
    this.marks = [];
    this.early.clear();
    this.drop();
    this.later();
  }

  /** `true`, sobald ein Stand da ist. */
  private async load(): Promise<boolean> {
    const { call, first, world } = this.options;
    const answer = await call('siteLoad', { site: SHARED_SITE, dev: this.dev });
    if (!answer || this.closed) return false;
    if (answer.status === 404 && answer.value.error === 'site') {
      const worksite = first();
      const made = await call('siteSave', { site: SHARED_SITE, base: null, save: newToken(), put: saveWorksite(worksite), remove: [] });
      // War jemand schneller, liegt jetzt dessen Anfang da.
      if (made && !made.ok && made.status !== 409 && made.status < 500) this.end('broken');
      return made && !this.closed && (made.ok || made.status === 409) ? this.load() : false;
    }
    if (!answer.ok) {
      if (answer.status === 404 || answer.status === 403) this.end('denied');
      return false;
    }
    const entries = answer.value.entries as SavedWorksite;
    const read = loadWorksite(entries, world);
    if (!read.ok) {
      this.end(read.reason === 'newer' ? 'version' : 'broken');
      return false;
    }
    this.stored = { revision: answer.value.revision as number, entries, worksite: read.worksite };
    this.view = answer.value.view as string | undefined;
    return true;
  }

  private async connect(): Promise<void> {
    if (this.closed || !GAME_SERVER) return;
    if (!this.stored && !(await this.load())) return this.later();
    if (this.closed) return;
    const socket = new WebSocket(`${GAME_SERVER.replace(/^http/, 'ws')}${this.options.path ?? `/gruppen/${this.options.group}/runde`}`);
    this.socket = socket;
    const alive = () => {
      clearTimeout(this.silence);
      this.silence = setTimeout(() => lost(), SILENT_MS);
    };
    const lost = () => {
      if (this.socket !== socket) return;
      this.drop();
      this.later();
    };
    alive();
    socket.onopen = () => this.send({ t: 'hello', key: this.options.key, dev: this.dev, version: this.options.version, ...(this.run && this.cut !== undefined ? { cut: this.cut } : {}) });
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket || typeof data !== 'string') return;
      alive();
      this.receive(JSON.parse(data) as FromRoom<C>);
    };
    socket.onclose = lost;
    socket.onerror = lost;
  }

  private send(message: ToRoom): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private receive(m: FromRoom<C>): void {
    if (m.t === 'version' || m.t === 'denied') return this.end(m.t);
    if (m.t === 'beat') {
      if (this.run && !this.run.replica.receive(m.beat)) return this.restart();
      if (m.online) this.options.onOnline?.(m.online);
      return;
    }
    if (m.t === 'again') return this.restart(true);
    if (m.t === 'stored') return this.confirm(m);
    if (m.t === 'banned') return this.options.onBanned?.(m.until);
    // Der Server kennt die Nummern nicht mehr, etwa nach einem Neustart.
    if (m.view !== this.view) return this.restart();
    if (!this.run) {
      // Zwischen Laden und Verbinden hat jemand gesichert.
      if (m.revision !== this.stored!.revision) return this.restart();
      // Was von vor dem Eingriff noch wartet, träfe womöglich den falschen Bauplatz.
      if (this.cut !== undefined && m.cut !== this.cut) this.unsent = [];
      this.cut = m.cut;
      this.start(m.you, m.base);
    }
    if (!this.run!.replica.welcome(m.welcome)) return this.restart();
    if (m.revision !== this.stored?.revision) this.adopt(m.base.seq, m.revision);
    this.tries = 0;
    this.options.onOnline?.(m.online);
    this.options.onState?.('open');
  }

  private start(you: string, base: LivePoint): void {
    // Die Oberfläche zeigt nach dem Neuladen noch ein Bild lang die alte Rechnung; was dort noch kommt, gilt schon für die neue.
    const site = this.options.build(this.stored!.worksite, you, base, (c) => (this.run?.replica ?? replica).act(c));
    const replica = new LiveReplica<C>(site, this.dev, base, {
      send: (n, c) => this.send({ t: 'act', n, c }),
      save: (point, mine) => {
        const mark = { point, worksite: site.snapshot(point, mine) };
        this.marks = [...this.marks.slice(-3), mark];
        const news = this.early.get(point.seq);
        this.early.delete(point.seq);
        if (news) this.confirm(news);
        else if (mine) void this.store(mark);
      },
    });
    replica.resume(this.unsent);
    this.unsent = [];
    this.run = { site, replica };
    this.options.onSite(site);
  }

  private async store({ point, worksite }: { point: LivePoint; worksite: Worksite }): Promise<void> {
    const { stored } = this;
    if (!stored) return;
    const next = saveWorksite({ ...worksite, revision: stored.revision + 1 });
    const { put, remove } = changedEntries(stored.entries, next);
    // Kommt nichts an, trägt der Server die Sicherung bald dem nächsten Gerät auf.
    const answer = await this.options.call('siteSave', { site: SHARED_SITE, base: stored.revision, save: newToken(), put: Object.fromEntries(put), remove, live: point });
    // Eine Bestätigung ging verloren, etwa in einem Funkloch: Was beim Server liegt, ist nicht mehr bekannt.
    if (answer?.status === 409 && answer.value.error === 'revision' && this.stored === stored) this.restart();
  }

  /** Ein Stand liegt beim Server, von diesem oder einem anderen Gerät. */
  private confirm(news: StoredNews): void {
    const { seq, revision, print } = news;
    const mark = this.marks.find(({ point }) => point.seq === seq);
    if (mark && this.run?.site.unfinished?.()) return this.restart();
    if (!mark) {
      // Dieses Gerät ist noch nicht so weit.
      if (this.run && seq > this.run.replica.point.seq) this.early.set(seq, news);
      return;
    }
    const worksite = { ...mark.worksite, revision };
    const entries = saveWorksite(worksite);
    if (cityPrint(entries) !== print) {
      console.warn('Gruppe: Dieses Gerät wich ab und lädt den gemeinsamen Stand neu.');
      return this.restart();
    }
    this.stored = { revision, entries, worksite };
    this.marks = this.marks.filter(({ point }) => point.seq > seq);
  }

  /** Während eines Abbruchs wurde gesichert. Fehlt der eigene Stand von dort, lädt das Gerät neu, sobald es selbst sichern soll. */
  private adopt(seq: number, revision: number): void {
    const mark = this.marks.find(({ point }) => point.seq === seq);
    if (!mark) return;
    const worksite = { ...mark.worksite, revision };
    this.stored = { revision, entries: saveWorksite(worksite), worksite };
  }
}
