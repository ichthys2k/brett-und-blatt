/*
 * Gemeinsamer Abbauberg (#2577, Schalter `abbauberge`) als Durable Object, eines je Berg. Regeln und Rechnung liegen in
 * `@brett-und-blatt/abbauberg`; hier nur Verbindungen, Speicher und Wecker.
 *
 * Stiche werden gesammelt und je Runde zusammen gerechnet und geschrieben, Boden und Konten in einem Vorgang. Antworten gehen erst
 * danach hinaus: Gutgeschrieben wird nie etwas, das nach einem Absturz wieder im Berg läge.
 */
import { DurableObject } from 'cloudflare:workers';
import { MessageBudget, senderKey } from '@brett-und-blatt/online';
import { SharedMine, accountExpired, mineMessage, readToMine, type AccountView, type FromMine, type MineAccount, type Stroke, type StrokeRefusal } from '@brett-und-blatt/abbauberg';
import { BUILT_RESET, changedEntries, type SavedWorksite } from '@brett-und-blatt/werkort';
import { MINE_WORLD, mineGround, sharedMine } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { buildSiteAccepts } from './attachments';
import { rewindLook, rewindPrepare, type RewindPoint } from './rewind';

const GROUND = 'boden:';
const ACCOUNT = 'konto:';
/** Kennung des Bergs, damit auch der Wecker weiß, wo er ist. */
const NAME = 'kennung';
const ACCOUNTS = 'konten';
/** Bis zu welchem `BUILT_RESET` dieser Berg geleert ist. */
const RESET = 'baureset';
const MAX_ACCOUNTS = 20_000;
/** Grenze des Durable Objects je Aufruf. */
const BATCH = 128;
const ROUND_MS = 250;
const DAY_MS = 86_400_000;

/** Antwort an den Betreiber. */
interface MineReport {
  error?: string;
  berg?: string;
  uebrig?: number;
  waechst?: number | null;
  konten?: number;
  verbunden?: number;
}

interface Attachment {
  /** Prüfwert des Schlüssels; fehlt bis `hallo`. */
  key?: string;
}

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text: string): Promise<string> => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const newSerial = (): string => hex(crypto.getRandomValues(new Uint8Array(8)));
const viewOf = (account: MineAccount | null): AccountView | null => account && { serial: account.serial, seq: account.seq, total: account.total };

export class MineSite extends DurableObject<unknown> {
  private id = '';
  private mine: SharedMine | null = null;
  private saved: SavedWorksite = {};
  private count = 0;
  /** Gelesene Konten der Verbundenen; `null` = es gibt noch keins. */
  private readonly accounts = new Map<string, MineAccount | null>();
  private readonly budgets = new WeakMap<WebSocket, MessageBudget>();
  private readonly pending = new Map<WebSocket, { key: string; stroke: Stroke }>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(() => this.resetBuilt());
  }

  /** Einmal je Berg: Gegrabenes und die Konten dazu löschen (`BUILT_RESET`). */
  private async resetBuilt(): Promise<void> {
    const { storage } = this.ctx;
    if (((await storage.get<number>(RESET)) ?? 0) >= BUILT_RESET) return;
    const ground = [...(await storage.list({ prefix: GROUND })).keys()];
    const accounts = [...(await storage.list({ prefix: ACCOUNT })).keys()];
    const gone = [...ground, ...accounts];
    for (let i = 0; i < gone.length; i += BATCH) await storage.delete(gone.slice(i, i + BATCH));
    await storage.delete(ACCOUNTS);
    await storage.put(RESET, BUILT_RESET);
    if (gone.length > 0) console.log(JSON.stringify({ baureset: 'abbauberg', bloecke: ground.length, konten: accounts.length }));
  }

  /** Eins nach dem anderen: Jede Runde baut auf dem geschriebenen Stand der vorigen auf. */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(() => undefined);
    return done;
  }

  /** Der Berg, beim ersten Mal angelegt; `null`, wenn ihn ein neuerer Server geschrieben hat oder es ihn nicht gibt. */
  private async open(id?: string): Promise<SharedMine | null> {
    if (this.mine) return this.mine;
    const { storage } = this.ctx;
    this.id = id ?? (await storage.get<string>(NAME)) ?? '';
    const spec = sharedMine(this.id);
    if (!spec) return null;
    const saved = Object.fromEntries([...(await storage.list<string>({ prefix: GROUND }))].map(([key, text]) => [key.slice(GROUND.length), text]));
    this.count = (await storage.get<number>(ACCOUNTS)) ?? 0;
    const read = Object.keys(saved).length > 0 ? SharedMine.load(spec, MINE_WORLD, saved) : 'outdated';
    if (read === 'newer') return null;
    if (read === 'broken') console.error(JSON.stringify({ abbauberg: this.id, fehler: 'beschädigt, neu angelegt' }));
    this.saved = saved;
    if (typeof read !== 'string') return (this.mine = read);
    this.mine = SharedMine.fresh(spec, MINE_WORLD, mineGround());
    await this.write([]);
    return this.mine;
  }

  /** Schreibt Boden und genannte Konten, alles oder nichts, und stellt den Wecker. */
  private async write(keys: readonly string[]): Promise<void> {
    const mine = this.mine!;
    const entries = mine.entries();
    const { put, remove } = changedEntries(this.saved, entries);
    const rows: [string, unknown][] = [
      [NAME, this.id],
      [ACCOUNTS, this.count],
      ...put.map(([key, text]): [string, unknown] => [GROUND + key, text]),
      ...keys.map((key): [string, unknown] => [ACCOUNT + key, this.accounts.get(key)]),
    ];
    const gone = remove.map((key) => GROUND + key);
    await this.ctx.storage.transaction(async (txn) => {
      for (let i = 0; i < gone.length; i += BATCH) await txn.delete(gone.slice(i, i + BATCH));
      for (let i = 0; i < rows.length; i += BATCH) await txn.put(Object.fromEntries(rows.slice(i, i + BATCH)));
    });
    this.saved = entries;
    await this.plan();
  }

  private async plan(): Promise<void> {
    const due = this.mine?.due() ?? null;
    const daily = this.count > 0 ? Date.now() + DAY_MS : null;
    const next = Math.min(due ?? Infinity, daily ?? Infinity);
    const set = await this.ctx.storage.getAlarm();
    if (next !== Infinity && (set === null || set > next)) await this.ctx.storage.setAlarm(next);
  }

  override async alarm(): Promise<void> {
    await this.inTurn(async () => {
      if (!(await this.open())) return;
      await this.tidy();
      this.mine!.tend(Date.now());
      await this.write([]);
      this.tellGround();
    });
  }

  /** Löscht abgelaufene Konten und zählt die übrigen neu. */
  private async tidy(): Promise<void> {
    const now = Date.now();
    const all = await this.ctx.storage.list<MineAccount>({ prefix: ACCOUNT });
    const over = [...all].filter(([, account]) => accountExpired(account, now)).map(([key]) => key);
    for (let i = 0; i < over.length; i += BATCH) await this.ctx.storage.delete(over.slice(i, i + BATCH));
    for (const key of over) this.accounts.delete(key.slice(ACCOUNT.length));
    this.count = all.size - over.length;
  }

  private async account(key: string): Promise<MineAccount | null> {
    const known = this.accounts.get(key);
    if (known !== undefined) return known;
    const account = (await this.ctx.storage.get<MineAccount>(ACCOUNT + key)) ?? null;
    this.accounts.set(key, account);
    return account;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket.', { status: 426 });
    const id = new URL(request.url).pathname.split('/').pop() ?? '';
    if (!(await this.inTurn(() => this.open(id)))) return new Response('Gerade nicht erreichbar.', { status: 503, headers: { 'Retry-After': '60' } });
    // Je Absender nur ein Teil der Plätze; die Marke ist ein Hash und hängt nur an der offenen Verbindung.
    const source = `von:${(await sha256(`abbauberg|${senderKey(request.headers.get('CF-Connecting-IP'))}`)).slice(0, 24)}`;
    if (!buildSiteAccepts(this.ctx.getWebSockets().length, this.ctx.getWebSockets(source).length)) return new Response('Zu viele Verbindungen.', { status: 503, headers: { 'Retry-After': '30' } });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server, [source]);
    server.serializeAttachment({} satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  private keyOf(ws: WebSocket): string | undefined {
    return (ws.deserializeAttachment() as Attachment | null)?.key;
  }

  private tell(ws: WebSocket, message: FromMine | string): void {
    try {
      ws.send(typeof message === 'string' ? message : JSON.stringify(message));
    } catch {
      /* schon geschlossen */
    }
  }

  private tellGround(): void {
    const mine = this.mine!;
    const rows = mine.changes();
    if (rows.length === 0) return;
    const text = JSON.stringify({ t: 'boden', rows, left: mine.left, growing: mine.growing } satisfies FromMine);
    for (const ws of this.ctx.getWebSockets()) if (this.keyOf(ws)) this.tell(ws, text);
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    let budget = this.budgets.get(ws);
    if (!budget) this.budgets.set(ws, (budget = new MessageBudget(Date.now(), 30, 10)));
    if (!budget.take(Date.now())) return;
    const m = readToMine(message);
    if (!m) return;
    const key = this.keyOf(ws);
    if (m.t === 'stich') {
      // Ein Gerät wartet immer auf die Antwort; ein zweiter Stich in derselben Runde ist überzählig.
      if (!key || this.pending.has(ws)) return;
      const { t: _, ...stroke } = m;
      this.pending.set(ws, { key, stroke });
      this.schedule();
      return;
    }
    if (key) return;
    const hash = await sha256(m.key);
    await this.inTurn(async () => {
      const mine = await this.open();
      if (!mine || this.keyOf(ws)) return;
      const account = await this.account(hash);
      ws.serializeAttachment({ key: hash } satisfies Attachment);
      this.tell(ws, mineMessage(this.id, mine, viewOf(account)));
    });
  }

  private schedule(): void {
    this.timer ??= setTimeout(() => {
      this.timer = null;
      void this.inTurn(() => this.round());
    }, ROUND_MS);
  }

  /** Eine Runde: alle wartenden Stiche, ein Stück Rutschen, ein Schreibvorgang. */
  private async round(): Promise<void> {
    const mine = await this.open();
    if (!mine) return;
    const strokes = [...this.pending];
    this.pending.clear();
    const now = Date.now();
    const touched = new Set<string>();
    const answers: [WebSocket, FromMine][] = [];
    for (const [ws, { key, stroke }] of strokes) {
      const account = await this.account(key);
      const result: MineAccount | StrokeRefusal = !account && this.count >= MAX_ACCOUNTS ? 'full' : mine.dig(key, account, stroke, now, newSerial);
      const refused = typeof result === 'string' ? result : null;
      if (typeof result !== 'string' && result !== account) {
        if (!account) this.count++;
        this.accounts.set(key, result);
        touched.add(key);
      }
      answers.push([ws, { t: 'stich', seq: stroke.seq, refused, account: viewOf(typeof result === 'string' ? account : result) }]);
    }
    if (mine.tend(now) || touched.size > 0) await this.write([...touched]);
    this.tellGround();
    for (const [ws, answer] of answers) this.tell(ws, answer);
    if (mine.sliding > 0) this.schedule();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const key = this.keyOf(ws);
    if (key && !this.ctx.getWebSockets().some((other) => other !== ws && this.keyOf(other) === key) && ![...this.pending.values()].some((p) => p.key === key)) this.accounts.delete(key);
    try {
      ws.close(1000);
    } catch {
      /* schon zu */
    }
  }

  /** Löscht das Konto zu einem Schlüssel; geht auch bei ausgeschaltetem Schalter. */
  async forget(key: string): Promise<void> {
    const hash = await sha256(key);
    await this.inTurn(async () => {
      if (await this.ctx.storage.delete(ACCOUNT + hash)) this.count = Math.max(0, this.count - 1);
      this.accounts.delete(hash);
    });
  }

  /** Betreiber-Aufrufe; der Schlüssel ist schon geprüft. */
  async manage(id: string, action: unknown): Promise<{ status: number; body: MineReport }> {
    return this.inTurn<{ status: number; body: MineReport }>(async () => {
      const mine = await this.open(id);
      if (!mine) return { status: 503, body: { error: 'neuer' } };
      if (action === 'zuruecksetzen') {
        mine.reset();
        await this.write([]);
        this.tellGround();
      } else if (action !== 'stand') return { status: 400, body: { error: 'action' } };
      return { status: 200, body: { berg: id, uebrig: mine.left, waechst: mine.growing, konten: this.count, verbunden: this.ctx.getWebSockets().length } };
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
    for (const ws of this.ctx.getWebSockets()) ws.close(1012, 'Neustart');
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /**
   * Nach dem Zurückspulen: Die Zähler der Konten stünden unter dem, was die Geräte schon gebucht haben, und Neues käme nicht an.
   * Deshalb fangen alle mit einem neuen Konto an.
   */
  async rewindSettle(): Promise<boolean> {
    return this.inTurn(async () => {
      const keys = [...(await this.ctx.storage.list({ prefix: ACCOUNT })).keys()];
      for (let i = 0; i < keys.length; i += BATCH) await this.ctx.storage.delete(keys.slice(i, i + BATCH));
      this.accounts.clear();
      if ((await this.ctx.storage.get(NAME)) === undefined || !(await this.open())) return false;
      this.count = 0;
      await this.write([]);
      return true;
    });
  }
}
