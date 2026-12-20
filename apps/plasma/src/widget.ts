import { click, compactBrezelbach, createBrezelbach, formatPretzels, liveStock, mergeBrezelbach, sanitizeBrezelbach, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { badgeFor, joinableRooms, newNotices, roomLabel, roomPath, sanitizeRooms, type Mode, type Notice, type RoomInfo } from '../../erweiterung/src/core';
import { PassSyncError, syncVillage, type Fetch, type MiniResponse } from '../../erweiterung/src/passSync';
import { toHex } from './bytes';
import { parseWidgetCode, type WidgetLink } from './code';
import { fingerprint, hashRandom, nobleCrypto, type RandomBytes } from './nobleCrypto';

/*
 * Reine Logik des Plasma-Widgets (#1028). Das QML (`package/contents/ui/main.qml`) hält nur einen `WidgetStore`, ruft diese
 * Funktionen und zeigt, was zurückkommt; Spielregeln kennt es nicht. Gespeichert wird der Stand als JSON in der
 * SQLite-Ablage von Qt (`LocalStorage`), der Verbindungscode in den Einstellungen des Widgets.
 */

export const CLIENT_ID = 'brezelbach-kde';

export interface WidgetStore {
  v: 1;
  /** Eigene Gerätekennung im Pass: `k` und 16 Hex-Zeichen (Erweiterung `e…`, Web-App `g…`). */
  deviceId: string;
  /** Fingerabdruck des verbundenen Passes; ein anderer Pass beginnt mit leerem Dorf. */
  pass: string | null;
  village: BrezelbachState;
  rev: number;
  /** Klicks seit dem letzten gelungenen Abgleich. */
  pending: number;
  rooms: RoomInfo[];
  /** Schon gemeldete Runden; `null` vor der ersten Abfrage (dann wird nichts gemeldet). */
  seen: string[] | null;
  board: number | null;
  boardNoticeAt: number;
  news: number;
  lastSync: number;
  error: string | null;
}

const DEVICE = /^k[0-9a-f]{16}$/;

export function newDeviceId(random: RandomBytes): string {
  return `k${toHex(random(8))}`;
}

function emptyStore(deviceId: string): WidgetStore {
  return { v: 1, deviceId, pass: null, village: createBrezelbach(), rev: 0, pending: 0, rooms: [], seen: null, board: null, boardNoticeAt: 0, news: 0, lastSync: 0, error: null };
}

const count = (value: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(max, Math.floor(value)) : 0);

/** Liest den gespeicherten Stand; Unbrauchbares wird ersetzt. `seed` würzt den Zufall für eine neue Gerätekennung. */
export function loadStore(json: string | null | undefined, seed: string): WidgetStore {
  let raw: Partial<WidgetStore> & Record<string, unknown> = {};
  try {
    const parsed: unknown = json ? JSON.parse(json) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) raw = parsed as typeof raw;
  } catch {
    // neu anfangen
  }
  const deviceId = typeof raw.deviceId === 'string' && DEVICE.test(raw.deviceId) ? raw.deviceId : newDeviceId(hashRandom(seed));
  const store = emptyStore(deviceId);
  if (typeof raw.pass === 'string' && /^[0-9a-f]{16}$/.test(raw.pass)) store.pass = raw.pass;
  store.village = sanitizeBrezelbach(raw.village);
  store.rev = count(raw.rev);
  store.pending = count(raw.pending, 1_000_000);
  store.rooms = sanitizeRooms(raw.rooms);
  store.seen = Array.isArray(raw.seen) ? raw.seen.filter((c): c is string => typeof c === 'string').slice(0, 200) : null;
  store.board = typeof raw.board === 'number' ? count(raw.board, 10_000) : null;
  store.boardNoticeAt = count(raw.boardNoticeAt);
  store.news = count(raw.news, 99);
  store.lastSync = count(raw.lastSync);
  store.error = typeof raw.error === 'string' ? raw.error.slice(0, 200) : null;
  return store;
}

export function saveStore(store: WidgetStore): string {
  return JSON.stringify({ ...store, village: compactBrezelbach(store.village) });
}

export function readLink(code: string | null | undefined): WidgetLink | null {
  return code ? parseWidgetCode(code) : null;
}

export function modeOf(link: WidgetLink | null): Mode {
  if (!link) return 'unconnected';
  return link.allowed ? 'ready' : 'blocked';
}

/** Passt den Stand an den Verbindungscode an: Ein anderer Pass (oder keiner) beginnt mit leerem Dorf. */
export function connect(store: WidgetStore, link: WidgetLink | null): WidgetStore {
  const pass = link ? fingerprint(link.passKey) : null;
  if (pass === store.pass) return store;
  return { ...emptyStore(store.deviceId), pass, rooms: store.rooms, board: store.board, seen: store.seen };
}

/** Eine Brezel backen (nur verbunden und erlaubt). */
export function bake(store: WidgetStore, link: WidgetLink | null, now: number): WidgetStore {
  if (modeOf(link) !== 'ready' || store.pass === null) return store;
  return { ...store, village: click(store.village, store.deviceId, now), pending: store.pending + 1, news: 0 };
}

export function stockOf(store: WidgetStore, now: number): { stock: number; rate: number } {
  // Neu gerechnet zum Zeitpunkt `now`: `base` ist schon der Vorrat samt laufender Produktion.
  const live = liveStock(store.village, store.deviceId, now);
  return { stock: Math.max(0, live.base), rate: live.rate };
}

function formatRate(rate: number): string {
  return rate > 0 ? `${formatPretzels(rate, true)} pro Sekunde` : 'noch kein Ertrag pro Sekunde';
}

export interface RoomRow {
  label: string;
  url: string;
}

export interface Display {
  mode: Mode;
  /** Kurz neben der Brezel in der Leiste. */
  short: string;
  /** Rot hervorheben: Neuigkeiten seit dem letzten Klick. */
  alert: boolean;
  stock: string;
  rate: string;
  tooltipMain: string;
  tooltipSub: string;
  status: string;
  board: string;
  rooms: RoomRow[];
}

function syncStatus(store: WidgetStore): string {
  if (store.error) return store.error;
  if (store.lastSync <= 0) return 'noch nicht abgeglichen';
  const d = new Date(store.lastSync);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `zuletzt abgeglichen ${pad(d.getHours())}:${pad(d.getMinutes())} Uhr`;
}

export function display(store: WidgetStore, link: WidgetLink | null, now: number): Display {
  const mode = modeOf(link);
  const { stock, rate } = stockOf(store, now);
  const rooms = joinableRooms(store.rooms).slice(0, 12).map((r) => ({ label: roomLabel(r), url: `${(link?.origin ?? 'https://spiele.lipponer.de')}${roomPath(r)}` }));
  const board = store.board === null ? 'Schwarzes Brett: unbekannt' : store.board === 0 ? 'Schwarzes Brett: keine Zettel' : `Schwarzes Brett: ${store.board} Zettel`;
  const sub: string[] = [];
  if (mode === 'unconnected') sub.push('Noch nicht verbunden – Rechtsklick › Mutschelland einrichten.');
  else if (mode === 'blocked') sub.push('In deiner Klasse ist Mutschelland gerade abgeschaltet.');
  else sub.push(`${formatRate(rate)}`, 'Klick: eine Mutschel backen · Mittelklick: Mutschelstube');
  if (store.board) sub.push(`${store.board} Zettel am Schwarzen Brett`);
  if (rooms.length) sub.push(`${rooms.length} offene ${rooms.length === 1 ? 'Runde' : 'Runden'}`);
  return {
    mode,
    short: badgeFor(mode, stock, store.news),
    alert: mode === 'ready' && store.news > 0,
    stock: formatPretzels(stock),
    rate: formatRate(rate),
    tooltipMain: mode === 'ready' ? `${formatPretzels(stock)} Mutscheln` : 'Mutschelland',
    tooltipSub: sub.join('\n'),
    status: mode === 'unconnected' ? 'nicht verbunden' : syncStatus(store),
    board,
    rooms,
  };
}

// ---------------------------------------------------------------- Netz

/** Das Nötigste von `XMLHttpRequest`, wie QML es mitbringt. */
export interface XhrLike {
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  send(body?: string): void;
  onreadystatechange: (() => void) | null;
  readonly readyState: number;
  readonly status: number;
  readonly responseText: string;
}
export type XhrFactory = () => XhrLike;

function request(xhr: XhrFactory, method: string, url: string, headers: Record<string, string>, body?: string): Promise<MiniResponse> {
  return new Promise((resolve, reject) => {
    const x = xhr();
    x.onreadystatechange = () => {
      if (x.readyState !== 4) return;
      if (x.status === 0) return reject(new Error('offline'));
      const text = x.responseText;
      resolve({ status: x.status, ok: x.status >= 200 && x.status < 300, json: () => new Promise((ok) => ok(JSON.parse(text || '{}'))) });
    };
    x.open(method, url);
    for (const [name, value] of Object.entries(headers)) x.setRequestHeader(name, value);
    x.send(body);
  });
}

/** `?client=` hängt an jede Anfrage: Ohne `Origin` erkennt der Server das Widget daran (offenes Protokoll #334). */
function withClient(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}client=${CLIENT_ID}`;
}

export function xhrFetch(xhr: XhrFactory): Fetch {
  return (url, init) => request(xhr, init.method, withClient(url), init.headers, init.body);
}

export interface SyncResult {
  village: BrezelbachState;
  rev: number;
  /** So viele Klicks waren beim Start des Abgleichs offen. */
  pending: number;
  pass: string | null;
}

/** Gleicht das Dorf mit dem Pass ab. Lehnt mit einem lesbaren Text ab. */
export async function sync(store: WidgetStore, link: WidgetLink, xhr: XhrFactory): Promise<SyncResult> {
  try {
    const result = await syncVillage({
      passKey: link.passKey,
      server: link.server,
      local: store.village,
      rev: store.rev,
      dirty: store.pending > 0,
      fetch: xhrFetch(xhr),
      crypto: nobleCrypto(hashRandom(`${store.deviceId}/${Date.now()}`)),
    });
    return { village: result.state, rev: result.rev, pending: store.pending, pass: store.pass };
  } catch (error) {
    throw error instanceof PassSyncError ? error.message : 'Der Abgleich hat nicht geklappt.';
  }
}

/** Übernimmt einen gelungenen Abgleich in den aktuellen Stand; Klicks während des Abgleichs bleiben erhalten. */
export function applySync(store: WidgetStore, result: SyncResult, now: number): WidgetStore {
  if (store.pass !== result.pass) return store;
  return { ...store, village: mergeBrezelbach(result.village, store.village), rev: result.rev, pending: Math.max(0, store.pending - result.pending), lastSync: now, error: null };
}

export function syncFailed(store: WidgetStore, message: unknown): WidgetStore {
  return { ...store, error: typeof message === 'string' ? message.slice(0, 200) : 'Der Abgleich hat nicht geklappt.' };
}

export interface PollResult {
  rooms: RoomInfo[] | null;
  board: number | null;
}

async function getJson(xhr: XhrFactory, url: string): Promise<unknown> {
  const res = await request(xhr, 'GET', withClient(url), {});
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** Fragt offene Runden und das Schwarze Brett ab (beides ohne Pass). */
export async function poll(server: string, xhr: XhrFactory): Promise<PollResult> {
  const [rooms, board] = await Promise.all([
    getJson(xhr, `${server}/rooms/open`).then(sanitizeRooms, () => null),
    getJson(xhr, `${server}/brett`).then(
      (b) => (typeof (b as { count?: unknown }).count === 'number' ? count((b as { count: number }).count, 10_000) : null),
      () => null,
    ),
  ]);
  return { rooms, board };
}

export interface NoticeRow extends Notice {
  /** Bei Runden: Adresse zum Beitreten. */
  url: string | null;
}

/** Übernimmt eine Abfrage; `notices` sind die Meldungen, die das Widget zeigen soll (leer, wenn Meldungen aus sind). */
export function applyPoll(store: WidgetStore, link: WidgetLink | null, result: PollResult, now: number, notify: boolean): { store: WidgetStore; notices: NoticeRow[] } {
  const rooms = result.rooms ?? store.rooms;
  const found = newNotices({ rooms, seen: store.seen, favorites: link?.favorites ?? [], board: result.board, previousBoard: store.board, lastBoardNotice: store.boardNoticeAt, now });
  const origin = link?.origin ?? 'https://spiele.lipponer.de';
  const notices = notify && link ? found.notices.map((n) => ({ ...n, url: n.id.startsWith('raum:') ? `${origin}${roomPath({ code: n.id.slice(7), tournament: n.id.startsWith('raum:t:') })}` : `${origin}/#/brett` })) : [];
  return {
    store: { ...store, rooms, board: result.board, seen: found.seen, boardNoticeAt: found.boardNoticeAt, news: Math.min(99, store.news + notices.length) },
    notices,
  };
}

export function pageUrl(link: WidgetLink | null, path: string): string {
  return `${link?.origin ?? 'https://spiele.lipponer.de'}${path}`;
}

export { formatPretzels };
