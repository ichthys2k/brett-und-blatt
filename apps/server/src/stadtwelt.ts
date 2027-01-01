/*
 * Gemeinsamer Stand je Stadt (#2577, Schalter `stadtwelt`) als Durable Object, eines je Klassenstadt, eines für die öffentliche und
 * eines je privater Welt mit Freunden (Schalter `freundeswelt`, Zugehörigkeit in `@brett-und-blatt/werkort/friends`).
 * Regeln, Rechnen und Rücknahme liegen in `CityRoom` (`@brett-und-blatt/werkort/live`); hier nur Verbindungen, Datenbank, Rechte
 * und Fristen. Plan docs/spiele/stadtwelt.md, Daten docs/datenschutz-stadtwelt.md (Entwurf).
 */
import { DurableObject } from 'cloudflare:workers';
import { MessageBudget, cleanPersonName, featuresFromEnv } from '@brett-und-blatt/online';
import { BUILT_RESET, JOURNAL_DAYS, JOURNAL_MAX, Journal, shownEntries, type JournalRow, type RevertFilter } from '@brett-und-blatt/werkort';
import { FRIEND_ACTIONS, FRIENDS_TTL_MS, friendAct, friendCreate, friendExpired, friendSeat, friendVisit, type FriendCircle, type FriendDeps, type FriendMeeting } from '@brett-und-blatt/werkort/friends';
import { BEAT_MS, CITY_MAX_LINES, CityRoom, readToRoom, type CitySaved, type CityStore, type Entry, type Line, type QueueState } from '@brett-und-blatt/werkort/live';
import { rewindLook, rewindPrepare, type RewindPoint } from './rewind';

export const CITY_ACTIONS: ReadonlySet<string> = new Set(['load', 'look', 'people', 'revert', 'ban', 'plots', 'unplot', 'report', 'forget', ...FRIEND_ACTIONS]);
/** Nur mit Betreiber-Schlüssel, für die öffentliche Stadt. */
const OPERATOR_ACTIONS: ReadonlySet<string> = new Set(['reports', 'settle']);
/** Aktionen einer Klasse, nach denen jemand nicht mehr dazugehört. */
export const CITY_LEAVE: ReadonlySet<string> = new Set(['leave', 'remove', 'dissolve']);

const DAY_MS = 86_400_000;
/** So lange bleibt eine Person der öffentlichen Stadt nach ihrem letzten Besuch bekannt, und so lange ihr Name. */
const PUBLIC_DAYS = 90;
const NAME_DAYS = JOURNAL_DAYS;
const HELLO_MS = 10_000;
/** So lange bleibt eine Stadt ohne Verbindung im Speicher: Kommt eine ganze Klasse auf einmal, soll sie nicht für jedes Kind neu aufgebaut werden. */
const KEEP_MS = 20_000;
/** Höchstens so viele Zeilen je Rücknahme, sonst reicht der Speicher nicht; die Leitung wählt dann einen kürzeren Zeitraum. */
const ROWS_MAX = 4000;
const BAN_MAX_MS = 30 * DAY_MS;
/** Gemeldete Stellen der öffentlichen Stadt: so viele Felder höchstens, so viele Meldungen je Person und Tag. */
const REPORTS_MAX = 200;
const REPORTS_EACH = 10;
const REPORT_DAYS = 30;
const PLOT = /^-?\d{1,3},-?\d{1,3}$/;
const PERSON = /^[0-9a-f]{8}$/;
const DEVICE = /^[0-9a-f]{16}$/;
/** Öffentlich ist der Schlüssel der ganze Ausweis: Kurze oder ausgedachte gelten nicht. */
const PUBLIC_KEY = /^[0-9a-f]{32,64}$/;

interface ClassSeats {
  cityMember(token: string): Promise<{ id: string; lead: boolean } | null>;
  cityMembers(): Promise<{ id: string; name: string }[] | null>;
}
interface CityEnv {
  ROOM_JURISDICTION?: string;
  FREIGABEN?: string;
  CLASSES: DurableObjectNamespace;
}
interface Seat {
  who: string;
  proof: string;
  lead: boolean;
}

const proofOf = async (city: string, id: string): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${city}|${id}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Das Kürzel in Stand und Protokoll; Geräte bekommen dafür Ersatznummern (`Numbers`). Es ist kurz genug, um einen passenden Schlüssel auszurechnen; deshalb zählt immer der ganze Prüfwert. */
const short = (proof: string): string => proof.slice(0, 8);
const personOf = async (city: string, id: string): Promise<string> => short(await proofOf(city, id));

/** Die Welt lädt erst, wer in einer Stadt baut: Sonst startete der Server für alle Räume langsamer. */
const loadGround = () => import('@brett-und-blatt/fabrik-gelaende/stadt');

/** 16 zufällige Bytes als Hexadezimalzahl. */
const randomHex = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

const isFriends = (city: string): boolean => city.startsWith('freunde:');

/** So bald folgt der Schlag auf einen Handgriff, damit man nicht auf ihn warten muss … */
const SOON_MS = 20;
/** … aber nur in kleiner Runde: Jeder Schlag mit Neuem kostet eine geschriebene Zeile. */
const SOON_LINES = 8;

export class CityTooMuch extends Error {}

/** Nur, was noch gilt. */
const running = (bans: Record<string, number>) => Object.fromEntries(Object.entries(bans).filter(([, until]) => until > Date.now()));

function cityStore(storage: DurableObjectStorage): CityStore {
  const { sql } = storage;
  const head = (key: string): unknown => {
    const row = [...sql.exec<{ text: string }>('SELECT text FROM kopf WHERE schluessel = ?', key)][0];
    return row ? (JSON.parse(row.text) as unknown) : null;
  };
  const setHead = (key: string, value: unknown) => void sql.exec('INSERT OR REPLACE INTO kopf VALUES (?, ?)', key, JSON.stringify(value));
  return {
    load(): CitySaved | null {
      const revision = head('fassung') as number | null;
      if (revision === null) return null;
      const entries = Object.fromEntries([...sql.exec<{ schluessel: string; text: string }>('SELECT schluessel, text FROM stand')].map((r) => [r.schluessel, r.text]));
      const queue = head('reihe') as QueueState;
      const log = [...sql.exec<{ text: string }>('SELECT text FROM reihe ORDER BY bis')].flatMap((r) => JSON.parse(r.text) as Entry<unknown>[]).filter(({ seq }) => seq > queue.base.seq);
      return { revision, entries, queue, log, bans: (head('sperren') as Record<string, number> | null) ?? {}, cut: (head('schnitt') as number | null) ?? 0 };
    },
    append(queue, entries) {
      storage.transactionSync(() => {
        // Eine Zeile je Schlag: Geschriebene Zeilen kosten, und bei einer ganzen Klasse kommen über hundert Handgriffe je Sekunde.
        const last = entries.at(-1);
        if (last) sql.exec('INSERT OR REPLACE INTO reihe VALUES (?, ?)', last.seq, JSON.stringify(entries));
        setHead('reihe', queue);
      });
    },
    save({ revision, put, remove, queue, journal, cut }) {
      storage.transactionSync(() => {
        for (const key of remove) sql.exec('DELETE FROM stand WHERE schluessel = ?', key);
        for (const [key, text] of put) sql.exec('INSERT OR REPLACE INTO stand VALUES (?, ?)', key, text);
        sql.exec('DELETE FROM reihe WHERE bis <= ?', queue.base.seq);
        for (const { id, who, from, to, plot, changes } of journal) {
          if (changes.length === 0) sql.exec('DELETE FROM protokoll WHERE nr = ?', id);
          else sql.exec('INSERT OR REPLACE INTO protokoll VALUES (?, ?, ?, ?, ?, ?)', id, who, from, to, plot, JSON.stringify(changes));
        }
        // Nummern nie zweimal vergeben, auch wenn die letzte Zeile wieder verschwunden ist.
        const last = journal.at(-1)?.id;
        if (last !== undefined) setHead('protokoll', Math.max(last, (head('protokoll') as number | null) ?? 0));
        setHead('fassung', revision);
        if (cut !== undefined) setHead('schnitt', cut);
        setHead('reihe', queue);
      });
    },
    bans: (bans) => setHead('sperren', running(bans)),
    journal({ who, from, to }: RevertFilter): JournalRow[] {
      const rows = [...sql.exec<{ nr: number; wer: string; von: number; bis: number; feld: string; stellen: string }>(
        `SELECT * FROM protokoll WHERE bis >= ? AND von <= ?${who === undefined ? '' : ' AND wer = ?'} ORDER BY nr LIMIT ${ROWS_MAX + 1}`, from, to, ...(who === undefined ? [] : [who]),
      )];
      if (rows.length > ROWS_MAX) throw new CityTooMuch();
      return rows.map((r) => ({ id: r.nr, who: r.wer, from: r.von, to: r.bis, plot: r.feld, changes: JSON.parse(r.stellen) as JournalRow['changes'] }));
    },
  };
}

export class CityWork extends DurableObject<CityEnv> {
  private room: CityRoom<unknown> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private lines = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private idle: ReturnType<typeof setTimeout> | undefined;
  /** Der anstehende Schlag ist schon vorgezogen. */
  private hurried = false;
  /** Wer heute wo gemeldet hat: nur im Speicher, damit niemand die Zahl hochtreibt. Abgelegt wird keine meldende Person. */
  private readonly reported = new Set<string>();
  /** Wo sich die Freunde gerade sehen: nur im Speicher. */
  private meeting: FriendMeeting | null = null;

  constructor(ctx: DurableObjectState, env: CityEnv) {
    super(ctx, env);
    this.resetBuilt();
  }

  /**
   * Einmal je Stadt: alles Gebaute löschen (`BUILT_RESET`), samt Protokoll und Meldungen. Name, Freundeskreis, Leute und
   * Sperren bleiben. Steht im Konstruktor, damit kein Zugriff den alten Stand noch sieht.
   */
  private resetBuilt(): void {
    const { sql } = this.ctx.storage;
    if ([...sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'kopf'")].length === 0) return;
    const row = [...sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'baureset'")][0];
    if (row && Number(row.text) >= BUILT_RESET) return;
    this.tables();
    this.ctx.storage.transactionSync(() => {
      const entries = [...sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM stand')][0]!.n;
      for (const table of ['stand', 'reihe', 'protokoll', 'meldungen']) sql.exec(`DELETE FROM ${table}`);
      sql.exec("DELETE FROM kopf WHERE schluessel IN ('fassung', 'reihe', 'schnitt', 'protokoll')");
      sql.exec("INSERT OR REPLACE INTO kopf VALUES ('baureset', ?)", String(BUILT_RESET));
      console.log(JSON.stringify({ baureset: 'stadt', eintraege: entries }));
    });
  }

  /** Erst, wenn jemand baut: Nach dem Abgleich mit einer Klasse ohne gemeinsame Stadt bleibt nichts liegen. */
  private tables(): void {
    const { sql } = this.ctx.storage;
    sql.exec('CREATE TABLE IF NOT EXISTS kopf (schluessel TEXT PRIMARY KEY, text TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS stand (schluessel TEXT PRIMARY KEY, text TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS reihe (bis INTEGER PRIMARY KEY, text TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS protokoll (nr INTEGER PRIMARY KEY, wer TEXT NOT NULL, von INTEGER NOT NULL, bis INTEGER NOT NULL, feld TEXT NOT NULL, stellen TEXT NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS protokoll_wer ON protokoll (wer, bis)');
    sql.exec('CREATE INDEX IF NOT EXISTS protokoll_bis ON protokoll (bis)');
    sql.exec('CREATE TABLE IF NOT EXISTS leute (wer TEXT PRIMARY KEY, zuletzt INTEGER NOT NULL, name TEXT NOT NULL, pruefwert TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS meldungen (feld TEXT PRIMARY KEY, zahl INTEGER NOT NULL, zuletzt INTEGER NOT NULL)');
    // Eine neu angelegte Stadt ist schon leer; eine ältere hat der Konstruktor vorher geleert.
    sql.exec("INSERT OR IGNORE INTO kopf VALUES ('baureset', ?)", String(BUILT_RESET));
  }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private get city(): string | null {
    if ([...this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'kopf'")].length === 0) return null;
    const row = [...this.ctx.storage.sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'stadt'")][0];
    return row ? (JSON.parse(row.text) as string) : null;
  }

  private get circle(): FriendCircle | null {
    if (this.city === null) return null;
    const row = [...this.ctx.storage.sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'kreis'")][0];
    return row ? (JSON.parse(row.text) as FriendCircle) : null;
  }

  private setCircle(circle: FriendCircle): void {
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO kopf VALUES ('kreis', ?)", JSON.stringify(circle));
  }

  private friendDeps(city: string): FriendDeps {
    return {
      now: Date.now(),
      proof: (text) => proofOf(city, text),
      random: randomHex,
      cleanName: cleanPersonName,
      meeting: { get: () => this.meeting, set: (place) => void (this.meeting = place) },
    };
  }

  /** Legt eine private Welt an; `taken`, wenn es unter dieser Kennung schon eine gibt. */
  async create(city: string, json: string): Promise<{ status: number; body: string } | 'taken'> {
    return this.inTurn(async () => {
      if (this.city !== null) return 'taken';
      const { status, value, circle } = await friendCreate(JSON.parse(json) as Record<string, unknown>, this.friendDeps(city));
      if (circle) {
        this.tables();
        this.ctx.storage.sql.exec("INSERT OR REPLACE INTO kopf VALUES ('stadt', ?)", JSON.stringify(city));
        this.setCircle(circle);
        await this.plan();
      }
      return { status, body: JSON.stringify(value) };
    });
  }

  private async friends(city: string, body: Record<string, unknown>): Promise<[number, unknown]> {
    const before = this.circle;
    if (!before) return [403, { error: 'denied' }];
    const { status, value, circle, gone } = await friendAct(before, body, this.friendDeps(city));
    if (circle === null) await this.wipe();
    else if (circle) {
      this.setCircle(circle);
      // Hat noch niemand gebaut, gibt es auch keinen Beutel; dafür soll nicht erst die Welt entstehen.
      const built = this.room !== null || [...this.ctx.storage.sql.exec("SELECT 1 FROM kopf WHERE schluessel = 'fassung'")].length > 0;
      if (gone && built) await this.forget(city, gone, Date.now());
      // Wer die Leitung bekommt, könnte eine eigene Sperre sonst nicht aufheben.
      if (built && circle.lead !== before.lead) (await this.open(city)).ban(circle.lead, 0, Date.now());
    }
    return [status, value];
  }

  private classSeats(city: string): ClassSeats | null {
    if (!city.startsWith('klasse:')) return null;
    const { CLASSES } = this.env;
    const namespace = this.env.ROOM_JURISDICTION === 'none' ? CLASSES : CLASSES.jurisdiction('eu');
    return namespace.get(namespace.idFromName(city.slice('klasse:'.length))) as unknown as ClassSeats;
  }

  /** Wer ist das? In der Klasse und unter Freunden zählt die Mitgliedschaft, öffentlich der Schlüssel des Geräts. */
  private async seat(city: string, key: string): Promise<Seat | null> {
    if (isFriends(city)) {
      const proof = await proofOf(city, key);
      const { circle } = this;
      if (!circle || !friendSeat(circle, proof)) return null;
      const visited = friendVisit(circle, Date.now());
      if (visited) this.setCircle(visited);
      await this.plan();
      return { who: short(proof), proof, lead: circle.lead === short(proof) };
    }
    const seats = this.classSeats(city);
    if (!seats) return PUBLIC_KEY.test(key) ? this.checked(await proofOf(city, key), false) : null;
    const member = await seats.cityMember(key);
    return member && this.checked(await proofOf(city, member.id), member.lead);
  }

  /** `null`: Unter diesem Kürzel ist schon jemand anders da. */
  private checked(proof: string, lead: boolean): Seat | null {
    const who = short(proof);
    const known = this.city === null ? undefined : [...this.ctx.storage.sql.exec<{ pruefwert: string }>('SELECT pruefwert FROM leute WHERE wer = ?', who)][0];
    return known && known.pruefwert !== proof ? null : { who, proof, lead };
  }

  private async open(city: string): Promise<CityRoom<unknown>> {
    if (this.room) return this.room;
    const { CITY_RULES, buildCity, firstCity } = await loadGround();
    this.tables();
    const { storage } = this.ctx;
    const lastRow = [...storage.sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'protokoll'")][0];
    const journal = new Journal((lastRow ? (JSON.parse(lastRow.text) as number) : 0) + 1);
    this.room = CityRoom.open<unknown>(cityStore(storage), {
      version: CITY_RULES,
      // Zählt nur beim Anlegen, und nur der Schalter für alle, nicht die Testliste einzelner Klassen.
      first: () => firstCity(crypto.randomUUID(), featuresFromEnv(this.env.FREIGABEN).has('stadt-anlieferung')),
      // Auch hier nur der Schalter für alle.
      build: (entries, base) => buildCity(entries, base, journal, city === 'offen', !isFriends(city), featuresFromEnv(this.env.FREIGABEN).has('stadt-gleisplan')),
      random: randomHex,
    }, Date.now());
    storage.sql.exec("INSERT OR REPLACE INTO kopf VALUES ('stadt', ?)", JSON.stringify(city));
    return this.room;
  }

  /** Ohne Verbindung hält nach `KEEP_MS` niemand die Stadt im Speicher fest. */
  private rest(): void {
    clearTimeout(this.idle);
    if (this.room === null || this.lines > 0 || this.timer !== null) return;
    this.idle = setTimeout(() => void this.inTurn(async () => {
      if (this.lines === 0 && this.timer === null) this.room = null;
    }), KEEP_MS);
  }

  /** Wer da war, damit beim Verlassen alles verschwindet. In der Klasse ohne Zeitpunkt und Namen: Beides braucht hier niemand. */
  private note(city: string, { who, proof }: Seat, name: unknown): void {
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO leute VALUES (?, ?, ?, ?)', who, city === 'offen' ? Date.now() : 0, city === 'offen' ? (cleanPersonName(typeof name === 'string' ? name : '') ?? '') : '', proof);
  }

  private async plan(): Promise<void> {
    const due = await this.ctx.storage.getAlarm();
    if (due === null || due > Date.now() + DAY_MS) await this.ctx.storage.setAlarm(Date.now() + DAY_MS);
  }

  /** `operator`: Der Worker hat den Betreiber-Schlüssel geprüft. */
  async act(city: string, json: string, operator = false): Promise<{ status: number; body: string }> {
    return this.inTurn(async () => {
      const reply = (status: number, value: unknown) => ({ status, body: JSON.stringify(value) });
      const body = JSON.parse(json) as Record<string, unknown>;
      if (FRIEND_ACTIONS.has(String(body.action))) {
        if (!isFriends(city) || operator) return reply(400, { error: 'action' });
        try {
          return reply(...(await this.friends(city, body)));
        } finally {
          this.rest();
        }
      }
      if (body.action === 'look') return reply(...(await this.look(city, body)));
      const seat = operator ? { who: '', proof: '', lead: true } : await this.seat(city, String(body.key));
      if (!seat) return reply(403, { error: 'denied' });
      const now = Date.now();
      const time = (v: unknown, other: number): number => (Number.isSafeInteger(v) ? (v as number) : other);
      const filter: Omit<RevertFilter, 'who'> = { from: time(body.from, now - DAY_MS), to: time(body.to, now), ...(Array.isArray(body.plots) && body.plots.length > 0 ? { plots: body.plots.slice(0, 200).map(String) } : {}) };
      if (OPERATOR_ACTIONS.has(String(body.action)) && !operator) return reply(403, { error: 'lead' });
      if (body.action !== 'load' && body.action !== 'forget' && body.action !== 'report') {
        if (!seat.lead) return reply(403, { error: 'lead' });
        // Nachsehen legt keine Stadt an, in der noch niemand gebaut hat.
        if (this.city === null) return body.action === 'people' || body.action === 'plots' || body.action === 'reports' ? reply(200, { people: [], areas: [], plots: [], reports: [], you: seat.who }) : reply(409, { error: 'empty' });
      }
      try {
        if (typeof body.place === 'string') {
          const { placeName } = await loadGround();
          filter.plots = (plot) => placeName(plot) === body.place;
        }
        switch (body.action) {
          case 'load': {
            const room = await this.open(city);
            await this.plan();
            return reply(200, room.standFor(seat.who, typeof body.dev === 'string' && DEVICE.test(body.dev) ? body.dev : undefined));
          }
          // Nur für die Leitung: mit den Kennungen aus dem Protokoll, um zurückzunehmen und zu sperren.
          case 'people': {
            const { people, plots } = (await this.open(city)).people(filter, now);
            const [names, { cityAreas, placeName }] = await Promise.all([this.names(city), loadGround()]);
            return reply(200, { you: seat.who, people: people.map(({ plot, ...p }) => ({ ...p, name: names.get(p.who) ?? null, place: plot ? placeName(plot) : null })), areas: cityAreas(plots) });
          }
          case 'revert':
            if (typeof body.who !== 'string' || !(PERSON.test(body.who) || body.who === 'leitung' || body.who === '')) return reply(400, { error: 'body' });
            return reply(200, (await this.open(city)).revert({ ...filter, who: body.who }, body.probe !== false, now));
          case 'ban':
            if (typeof body.who !== 'string' || !PERSON.test(body.who)) return reply(400, { error: 'body' });
            (await this.open(city)).ban(body.who, Math.min(time(body.until, 0), now + BAN_MAX_MS), now);
            return reply(200, { ok: true });
          case 'plots': {
            const { cityPlots } = await loadGround();
            return reply(200, { plots: cityPlots((await this.open(city)).current(now)) });
          }
          case 'unplot':
            return reply(...(await this.unplot(city, body.id, now)));
          case 'report':
            if (city !== 'offen' || operator || typeof body.plot !== 'string' || !PLOT.test(body.plot)) return reply(400, { error: 'body' });
            if (this.city !== null) this.report(seat.who, body.plot, now);
            return reply(200, { ok: true });
          case 'reports': {
            this.tables();
            const { placeName } = await loadGround();
            const rows = [...this.ctx.storage.sql.exec<{ feld: string; zahl: number; zuletzt: number }>('SELECT * FROM meldungen ORDER BY zuletzt DESC')];
            return reply(200, { reports: rows.map(({ feld, zahl, zuletzt }) => ({ plot: feld, count: zahl, last: zuletzt, place: placeName(feld) })) });
          }
          case 'settle':
            if (typeof body.plot !== 'string') return reply(400, { error: 'body' });
            this.tables();
            this.ctx.storage.sql.exec('DELETE FROM meldungen WHERE feld = ?', body.plot);
            return reply(200, { ok: true });
          case 'forget':
            // In der Klasse geht das mit dem Verlassen der Klasse.
            if (city !== 'offen' || operator) return reply(400, { error: 'action' });
            if (this.city === null) return reply(200, { ok: true });
            await this.forget(city, seat.who, now);
            return reply(200, { ok: true });
          default:
            return reply(400, { error: 'action' });
        }
      } catch (error) {
        if (error instanceof CityTooMuch) return reply(413, { error: 'range' });
        throw error;
      } finally {
        this.rest();
      }
    });
  }

  /**
   * Zum Ansehen beim gewöhnlichen Stadtbesuch: der gesicherte Stand ohne alles, was zu einer Person gehört. Rechnet nichts, legt
   * keine Stadt an und merkt sich niemanden. `have`: Fassung, die das Gerät schon zeigt. Fassung 0: Hier hat noch niemand gebaut.
   */
  private async look(city: string, { key, have }: Record<string, unknown>): Promise<[number, unknown]> {
    if (isFriends(city)) return [400, { error: 'action' }];
    const seats = this.classSeats(city);
    if (seats && !(await seats.cityMember(String(key)))) return [403, { error: 'denied' }];
    const { sql } = this.ctx.storage;
    const row = this.city === null ? undefined : [...sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'fassung'")][0];
    const revision = row ? (JSON.parse(row.text) as number) : 0;
    if (revision === 0 || revision === have) return [200, { revision }];
    const entries = Object.fromEntries([...sql.exec<{ schluessel: string; text: string }>('SELECT schluessel, text FROM stand')].map((r) => [r.schluessel, r.text]));
    return [200, { revision, entries: shownEntries(entries) }];
  }

  /** Eine Leitung entfernt einen Bauplatz samt Bauten; danach laden alle Geräte neu. */
  private async unplot(city: string, id: unknown, now: number): Promise<[number, unknown]> {
    const { cityPlots, cityWithoutPlot, ofPlot } = await loadGround();
    const room = await this.open(city);
    if (typeof id !== 'number' || !cityPlots(room.current(now)).some((p) => p.id === id)) return [404, { error: 'plot' }];
    const gone = ofPlot(id);
    const done = room.edit((entries, revision) => cityWithoutPlot(entries, id, revision), () => this.scrubbed(gone), now);
    // Der alte Raum kennt den Platz noch.
    this.room = null;
    return done ? [200, { ok: true }] : [500, { error: 'broken' }];
  }

  /** Protokollzeilen ohne die Stellen, die es nicht mehr gibt: Auf einem neuen Platz an derselben Stelle meinten sie etwas anderes. */
  private scrubbed(gone: (key: string) => boolean): JournalRow[] {
    const rows: JournalRow[] = [];
    for (const r of this.ctx.storage.sql.exec<{ nr: number; wer: string; von: number; bis: number; feld: string; stellen: string }>(`SELECT * FROM protokoll WHERE stellen LIKE '%"haus:%' OR stellen LIKE '%"stelle:%' OR stellen LIKE '%"bahn:%' OR stellen LIKE '%"linie:%' OR stellen LIKE '%"gleis:%' ORDER BY nr`)) {
      const all = JSON.parse(r.stellen) as JournalRow['changes'];
      const changes = all.filter(([key]) => !gone(key));
      if (changes.length < all.length) rows.push({ id: r.nr, who: r.wer, from: r.von, to: r.bis, plot: r.feld, changes });
    }
    return rows;
  }

  private report(who: string, plot: string, now: number): void {
    const key = `${who}|${plot}`;
    if (this.reported.has(key) || [...this.reported].filter((k) => k.startsWith(`${who}|`)).length >= REPORTS_EACH) return;
    this.tables();
    const { sql } = this.ctx.storage;
    const known = [...sql.exec('SELECT 1 FROM meldungen WHERE feld = ?', plot)].length > 0;
    if (!known && [...sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM meldungen')][0]!.n >= REPORTS_MAX) return;
    this.reported.add(key);
    sql.exec('INSERT INTO meldungen VALUES (?, 1, ?) ON CONFLICT (feld) DO UPDATE SET zahl = zahl + 1, zuletzt = excluded.zuletzt', plot, now);
  }

  private async names(city: string): Promise<Map<string, string>> {
    if (isFriends(city)) return new Map(this.circle?.members.map(({ who, name }) => [who, name]));
    const seats = this.classSeats(city);
    if (!seats) return new Map([...this.ctx.storage.sql.exec<{ wer: string; name: string }>("SELECT wer, name FROM leute WHERE name != ''")].map((r) => [r.wer, r.name]));
    return new Map(await Promise.all(((await seats.cityMembers()) ?? []).map(async ({ id, name }) => [await personOf(city, id), name] as const)));
  }

  /** Beutel, Sperre und Name verschwinden sofort; das Protokoll läuft nach seiner Frist ab. */
  private async forget(city: string, who: string, now: number): Promise<void> {
    (await this.open(city)).forget(who, now);
    this.ctx.storage.sql.exec('DELETE FROM leute WHERE wer = ?', who);
  }

  /** Gleicht mit der Klasse ab: Wer nicht mehr dazugehört, verschwindet, mit der Klasse die ganze Stadt. */
  async sync(): Promise<void> {
    await this.inTurn(async () => {
      const { city } = this;
      const seats = city === null ? null : this.classSeats(city);
      if (!city || !seats) return;
      const members = await seats.cityMembers();
      if (!members) return this.wipe();
      const here = new Set(await Promise.all(members.map(({ id }) => personOf(city, id))));
      const gone = [...this.ctx.storage.sql.exec<{ wer: string }>('SELECT wer FROM leute')].filter(({ wer }) => !here.has(wer));
      for (const { wer } of gone) await this.forget(city, wer, Date.now());
      this.rest();
    });
  }

  private async wipe(): Promise<void> {
    this.room?.closeAll();
    this.room = null;
    this.meeting = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  override async alarm(): Promise<void> {
    await this.sync();
    await this.inTurn(async () => {
      const { city } = this;
      if (!city) return;
      const { sql } = this.ctx.storage;
      const now = Date.now();
      const { circle } = this;
      if (circle && friendExpired(circle, now)) return this.wipe();
      sql.exec('DELETE FROM protokoll WHERE bis < ?', now - JOURNAL_DAYS * DAY_MS);
      sql.exec('DELETE FROM protokoll WHERE nr <= (SELECT nr FROM protokoll ORDER BY nr DESC LIMIT 1 OFFSET ?)', JOURNAL_MAX);
      const bans = [...sql.exec<{ text: string }>("SELECT text FROM kopf WHERE schluessel = 'sperren'")][0];
      if (bans) sql.exec("UPDATE kopf SET text = ? WHERE schluessel = 'sperren'", JSON.stringify(running(JSON.parse(bans.text) as Record<string, number>)));
      this.reported.clear();
      this.tables();
      sql.exec('DELETE FROM meldungen WHERE zuletzt < ?', now - REPORT_DAYS * DAY_MS);
      if (city === 'offen') {
        sql.exec("UPDATE leute SET name = '' WHERE zuletzt < ?", now - NAME_DAYS * DAY_MS);
        for (const { wer } of [...sql.exec<{ wer: string }>('SELECT wer FROM leute WHERE zuletzt < ?', now - PUBLIC_DAYS * DAY_MS)]) await this.forget(city, wer, now);
      }
      this.rest();
      // Eine verlassene private Welt hat nach 30 Tagen nichts mehr aufzuräumen und schläft bis zu ihrer Frist.
      const idle = circle !== null && now - circle.usedAt > (JOURNAL_DAYS + 2) * DAY_MS;
      await this.ctx.storage.setAlarm(idle ? circle.usedAt + FRIENDS_TTL_MS : now + DAY_MS);
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket.', { status: 426 });
    const city = request.headers.get('X-Stadt');
    if (!city) return new Response('Gibt es nicht.', { status: 404 });
    if (this.lines >= CITY_MAX_LINES) return new Response('Zu viele Verbindungen.', { status: 503, headers: { 'Retry-After': '30' } });
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    // Ohne Ruhezustand, wie bei den Gruppen (`gruppe.ts`): Solange jemand baut, läuft ohnehin der Schlag.
    ws.accept();
    this.lines++;
    let open = true;
    const line: Line = { send: (text) => ws.send(text), close: () => end() };
    const end = () => {
      if (!open) return;
      open = false;
      this.lines--;
      clearTimeout(waiting);
      try {
        ws.close(1000);
      } catch {
        /* schon zu */
      }
      void this.inTurn(async () => this.room?.gone(line, Date.now()));
    };
    let greeted = false;
    const waiting = setTimeout(() => !greeted && end(), HELLO_MS);
    const budget = new MessageBudget(Date.now(), 60, 20);
    ws.addEventListener('message', ({ data }) => {
      const m = open ? readToRoom(data) : null;
      if (!m || !budget.take(Date.now()) || (m.t === 'hello') === greeted) return end();
      greeted = true;
      void this.inTurn(async () => {
        if (!open) return;
        if (m.t === 'act') {
          this.room?.act(line, m.n, m.c, Date.now());
          return this.hurry();
        }
        const seat = await this.seat(city, m.key);
        if (!seat) {
          line.send(JSON.stringify({ t: 'denied' }));
          return end();
        }
        const room = await this.open(city);
        this.note(city, seat, m.name);
        room.hello(line, seat.who, m, Date.now());
        await this.plan();
        this.schedule();
      }).catch((error: unknown) => {
        console.error('Stadtwelt', error);
        end();
      });
    });
    ws.addEventListener('close', end);
    ws.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }

  private hurry(): void {
    if (this.hurried || !this.room || this.room.size > SOON_LINES) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.hurried = true;
    this.schedule(SOON_MS);
  }

  private schedule(ms = BEAT_MS): void {
    this.timer ??= setTimeout(() => {
      this.timer = null;
      this.hurried = false;
      void this.inTurn(async () => {
        const { room } = this;
        if (!room) return;
        // Auch der letzte Schlag schreibt und sichert: Danach steht die Uhr, bis wieder jemand kommt.
        room.beat(Date.now());
        if (room.size > 0) this.schedule();
        else this.rest();
      }).catch((error: unknown) => {
        // Nicht mit einem halb gerechneten Stand weitermachen: Alle verbinden sich neu, geladen wird die letzte Sicherung.
        console.error('Stadtwelt', error);
        this.ctx.abort('Die Rechnung der Stadt ist gescheitert');
      });
    }, ms);
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  async rewindSettle(): Promise<boolean> {
    // Wer inzwischen die Klasse verlassen hat, kommt durch das Zurückspulen nicht wieder.
    await this.sync();
    return this.inTurn(async () => {
      if (!this.city) return false;
      await this.plan();
      return true;
    });
  }
}
