/*
 * Gruppenstand des Aufbauspiels (#2577, Schalter `aufbau-gruppen`) als Durable Object, eines je Gruppe. Rechte und Ablauf liegen in
 * `@brett-und-blatt/werkort/group`; hier nur Speicher, Wecker und Zurückspulen.
 */
import { DurableObject } from 'cloudflare:workers';
import { MessageBudget, cleanPersonName } from '@brett-und-blatt/online';
import { WORK_SITES } from '@brett-und-blatt/fabrik';
import { plantSitesFrom } from '@brett-und-blatt/fabrik-gelaende/plots';
import { HOME_PLANT } from '@brett-und-blatt/werkort';
import { SHARED_SITE, groupAct, groupCard, groupCreate, groupDue, groupPeople, groupSeat, groupTidy, type GroupCard, type GroupDeps, type GroupMeeting, type GroupRecord, type GroupReply, type GroupStorage } from '@brett-und-blatt/werkort/group';
import { BEAT_MS, LiveRoom, readToRoom, type Entry, type Line, type QueueState, type RoomStore } from '@brett-und-blatt/werkort/live';
import { rewindLook, rewindPrepare, type RewindPoint } from './rewind';

const RECORD = 'gruppe';
const sitePrefix = (site: string): string => `ort:${site}:`;
/** Grenze des Durable Objects je Aufruf. */
const BATCH = 128;

/**
 * Fassungen von Landschaft und Gestein, die dieser Server kennt. Steigt eine in der App, muss sie hier mitsteigen, sonst weist der
 * Server neuere Stände ab.
 */
const WORLD = { ground: 10, strata: 9 };

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const deps: GroupDeps = {
  now: () => Date.now(),
  hash: async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))),
  random: (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes))),
  cleanName: cleanPersonName,
  world: WORLD,
  // Selbst angelegte Bauplätze stehen samt ihren Angaben im Stand der Fabrik.
  plantSites: (plant, saved) => (plant === HOME_PLANT ? WORK_SITES : plantSitesFrom(plant, saved)),
};

function groupStorage(storage: DurableObjectStorage): GroupStorage {
  return {
    get: () => storage.get<GroupRecord>(RECORD),
    async site(site) {
      const prefix = sitePrefix(site);
      return Object.fromEntries([...(await storage.list<string>({ prefix }))].map(([key, text]) => [key.slice(prefix.length), text]));
    },
    async write({ record, site, put = [], remove = [], dropSites = [] }) {
      if (record === null) return storage.deleteAll();
      await storage.transaction(async (txn) => {
        const gone = remove.map((key) => sitePrefix(site!) + key);
        for (const dropped of dropSites) gone.push(...(await txn.list({ prefix: sitePrefix(dropped) })).keys());
        for (let i = 0; i < gone.length; i += BATCH) await txn.delete(gone.slice(i, i + BATCH));
        for (let i = 0; i < put.length; i += BATCH) await txn.put(Object.fromEntries(put.slice(i, i + BATCH).map(([key, text]) => [sitePrefix(site!) + key, text])));
        await txn.put(RECORD, record);
      });
    },
  };
}

const LIVE_STATE = 'reihe';
const LIVE_ENTRY = 'zug:';
const entryKey = (seq: number): string => LIVE_ENTRY + String(seq).padStart(12, '0');
/** Acht Personen mit je einigen Geräten, dazu Leitungen, die sich noch nicht vorgestellt haben. */
const MAX_LINES = 32;
const HELLO_MS = 10_000;

function roomStore(storage: DurableObjectStorage): RoomStore {
  return {
    async load() {
      const state = await storage.get<QueueState>(LIVE_STATE);
      return state ? { state, log: [...(await storage.list<Entry<unknown>>({ prefix: LIVE_ENTRY })).values()] } : null;
    },
    async commit(state, add, drop) {
      await storage.transaction(async (txn) => {
        for (let i = 0; i < drop.length; i += BATCH) await txn.delete(drop.slice(i, i + BATCH).map(entryKey));
        for (let i = 0; i < add.length; i += BATCH) await txn.put(Object.fromEntries(add.slice(i, i + BATCH).map((entry) => [entryKey(entry.seq), entry])));
        await txn.put(LIVE_STATE, state);
      });
    },
  };
}

export class WorkGroup extends DurableObject<unknown> {
  private queue: Promise<unknown> = Promise.resolve();
  /** Nur solange jemand baut; danach steht alles im Speicher. */
  private room: LiveRoom | null = null;
  private meeting: GroupMeeting | null = null;
  private lines = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Eins nach dem anderen: Zwischen Lesen und Schreiben darf keine zweite Sicherung kommen. */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private async plan(): Promise<boolean> {
    const record = await this.ctx.storage.get<GroupRecord>(RECORD);
    if (!record) return false;
    const due = groupDue(record);
    if ((await this.ctx.storage.getAlarm()) !== due) await this.ctx.storage.setAlarm(due);
    return true;
  }

  async create(json: string): Promise<{ status: number; body: string } | 'taken'> {
    return this.inTurn(async () => {
      const reply = await groupCreate(groupStorage(this.ctx.storage), JSON.parse(json) as Record<string, unknown>, deps);
      return reply === 'taken' ? reply : this.answer(reply);
    });
  }

  /** Für die Liste einer Klasse oder Lobby; `null`: gibt es nicht (mehr). */
  async card(): Promise<GroupCard | null> {
    const record = await this.ctx.storage.get<GroupRecord>(RECORD);
    return record ? groupCard(record) : null;
  }

  /** `vouched`: Eine Klasse oder Lobby hat die Person geprüft (`kreisgruppen.ts`). */
  async act(json: string, vouched = false): Promise<{ status: number; body: string }> {
    return this.inTurn(async () => {
      const { storage } = this.ctx;
      const body = JSON.parse(json) as Record<string, unknown>;
      const before = await storage.get<GroupRecord>(RECORD);
      const room = before && (body.site === SHARED_SITE || body.action === 'leave' || body.action === 'remove') ? await this.openRoom(before) : null;
      const reply = await groupAct(groupStorage(storage), body, { ...deps, vouched, meeting: { get: () => this.meeting, set: (place) => void (this.meeting = place) }, ...(room ? { live: room } : {}) });
      const after = await storage.get<GroupRecord>(RECORD);
      if (!after) this.closeRoom();
      else if (room) await this.partWith(room, before!, after);
      return this.answer(reply);
    });
  }

  private async answer({ status, value }: GroupReply): Promise<{ status: number; body: string }> {
    await this.plan();
    return { status, body: JSON.stringify(value) };
  }

  /** `null`: Hier hat noch niemand gemeinsam gebaut. */
  private async openRoom(record: GroupRecord): Promise<LiveRoom | null> {
    const site = record.sites[SHARED_SITE];
    if (!site) return null;
    return (this.room ??= await LiveRoom.open(roomStore(this.ctx.storage), site.live, Date.now()));
  }

  /** Wer herausgenommen wurde, baut nicht mehr mit; wer ganz weg ist, verschwindet samt Beutel. */
  private async partWith(room: LiveRoom, before: GroupRecord, after: GroupRecord): Promise<void> {
    const [was, is] = [groupPeople(before), groupPeople(after)];
    for (const who of was.active) if (!is.active.includes(who)) room.dismiss(who, Date.now());
    for (const who of was.kept) if (!is.kept.includes(who)) await room.forget(who, Date.now());
  }

  private closeRoom(): void {
    this.room?.closeAll();
    this.room = null;
  }

  /** `/gruppen/<Kennung>/runde`: gleichzeitiges Bauen am gemeinsamen Werkort. */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket.', { status: 426 });
    if (!(await this.ctx.storage.get(RECORD))) return new Response('Gibt es nicht.', { status: 404 });
    if (this.lines >= MAX_LINES) return new Response('Zu viele Verbindungen.', { status: 503, headers: { 'Retry-After': '30' } });
    const [client, ws] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    // Ohne Ruhezustand: Solange jemand baut, läuft ohnehin der Schlag, und nach einem Neustart verbinden sich alle neu.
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
        if (m.t === 'act') return this.room?.act(line, m.n, m.c, Date.now());
        const record = await this.ctx.storage.get<GroupRecord>(RECORD);
        const seat = record ? await groupSeat(record, m.key, deps) : null;
        const room = seat && seat.revision !== null ? await this.openRoom(record!) : null;
        if (!room) {
          line.send(JSON.stringify({ t: 'denied' }));
          return end();
        }
        room.hello(line, seat!.who, m, seat!.revision!, Date.now());
        this.schedule();
      });
    });
    ws.addEventListener('close', end);
    ws.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }

  private schedule(): void {
    this.timer ??= setTimeout(() => {
      this.timer = null;
      void this.inTurn(async () => {
        const { room } = this;
        if (!room) return;
        // Auch der letzte Schlag schreibt: Dann steht die Uhr, bis wieder jemand kommt.
        await room.beat(Date.now());
        if (room.size > 0) this.schedule();
        else this.room = null;
      });
    }, BEAT_MS);
  }

  override async alarm(): Promise<void> {
    await this.inTurn(async () => {
      const before = await this.ctx.storage.get<GroupRecord>(RECORD);
      const after = await groupTidy(groupStorage(this.ctx.storage), Date.now());
      if (before && !after) this.closeRoom();
      else if (after && after.members.length < before!.members.length) {
        const room = await this.openRoom(after);
        if (room) await this.partWith(room, before!, after);
      }
      await this.plan();
    });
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

  /** Nach dem Zurückspulen den Wecker wieder stellen; `false`, wenn der Speicher leer ist. */
  rewindSettle(): Promise<boolean> {
    return this.inTurn(() => this.plan());
  }
}
