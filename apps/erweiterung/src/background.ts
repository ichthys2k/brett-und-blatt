import { click, createBrezelbach, liveStock, mergeBrezelbach, sanitizeBrezelbach, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import {
  BRIDGE_FROM_EXTENSION,
  CLIENT_ID,
  devSites,
  SITES,
  badgeColor,
  badgeFor,
  buildMenu,
  menuTarget,
  newDeviceId,
  newNotices,
  parsePageMessage,
  passFingerprint,
  sanitizeRooms,
  siteFor,
  tooltipFor,
  type ExtensionStatus,
  type Mode,
  type PageMessage,
  type RoomInfo,
  type Site,
} from './core';
import { PassSyncError, syncVillage } from './passSync';
import { webCrypto } from './webCrypto';

/*
 * Hintergrund der Erweiterung (#1027, Service Worker): Klick backt, Plakette und Tooltip zeigen den Vorrat,
 * Rechtsklick-Menü mit Brezelstube, Schwarzem Brett und offenen Runden, Meldungen. Der Dorfstand gleicht sich über den
 * Pass-Block `brezelbach` mit der Web-App ab; die Erweiterung ist dort ein eigenes Gerät mit eigenen Zählern.
 */

declare const __DEV__: boolean;
declare const __DEV_SERVER__: string;
const sites: readonly Site[] = __DEV__ ? [...SITES, ...devSites(__DEV_SERVER__)] : SITES;

interface Connection {
  passKey: string;
  pass: string;
  site: Site;
}

interface Stored {
  deviceId: string;
  connection: Connection | null;
  village: BrezelbachState;
  /** Zuletzt bekannter Stand des Blocks beim Server (0: unbekannt). */
  rev: number;
  /** Klicks seit dem letzten gelungenen Abgleich. */
  pending: number;
  allowed: boolean;
  favorites: string[];
  notify: boolean;
  rooms: RoomInfo[];
  /** Raumcodes, die schon da waren; `null` vor der ersten Abfrage. */
  seen: string[] | null;
  board: number | null;
  boardNoticeAt: number;
  /** Neuigkeiten seit dem letzten Blick (rote Plakette). */
  news: number;
  lastSync: number;
  error: string | null;
}

const KEY = 'stand';

function defaults(): Stored {
  return { deviceId: newDeviceId(), connection: null, village: createBrezelbach(), rev: 0, pending: 0, allowed: true, favorites: [], notify: true, rooms: [], seen: null, board: null, boardNoticeAt: 0, news: 0, lastSync: 0, error: null };
}

async function load(): Promise<Stored> {
  const raw = (await chrome.storage.local.get(KEY))[KEY] as Partial<Stored> | undefined;
  const base = defaults();
  if (!raw) {
    await chrome.storage.local.set({ [KEY]: base });
    return base;
  }
  return { ...base, ...raw, village: sanitizeBrezelbach(raw.village ?? null), rooms: sanitizeRooms(raw.rooms) };
}

// Alle Änderungen nacheinander, damit schnelle Klicks und ein laufender Abgleich sich nicht überschreiben.
let queue: Promise<unknown> = Promise.resolve();
function change<T>(task: (s: Stored) => Promise<T> | T): Promise<T> {
  const run = queue.then(async () => {
    const s = await load();
    const result = await task(s);
    await chrome.storage.local.set({ [KEY]: s });
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

const modeOf = (s: Stored): Mode => (!s.connection ? 'unconnected' : !s.allowed ? 'blocked' : 'ready');

function stockOf(s: Stored, now: number): { stock: number; rate: number } {
  // Nur hochgerechnet wie in der Kopfzeile (#850); gutgeschrieben wird weiter auf der Seite.
  const live = liveStock(s.village, s.deviceId, now);
  return { stock: live.base, rate: live.rate };
}

async function paint(s: Stored): Promise<void> {
  const mode = modeOf(s);
  const { stock, rate } = stockOf(s, Date.now());
  await chrome.action.setBadgeText({ text: badgeFor(mode, stock, s.news) });
  await chrome.action.setBadgeBackgroundColor({ color: badgeColor(mode, s.news) });
  await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  await chrome.action.setTitle({ title: tooltipFor(mode, stock, rate, { board: s.board, rooms: s.rooms.length }) });
}

async function rebuildMenu(s: Stored): Promise<void> {
  await chrome.contextMenus.removeAll();
  for (const item of buildMenu({ board: s.board, rooms: s.rooms, notify: s.notify, connected: s.connection !== null })) {
    chrome.contextMenus.create({ ...item, contexts: ['action'] });
  }
}

// ---------------------------------------------------------------- Tabs der Web-App

function siteOf(s: Stored): Site {
  return s.connection?.site ?? sites[0]!;
}

/** Öffnet eine Adresse der Web-App, in einem schon offenen Tab, wenn es einen gibt. */
async function openPath(site: Site, path: string): Promise<void> {
  const url = `${site.origin}${path}`;
  const [tab] = await chrome.tabs.query({ url: `${site.origin}/*` }).catch(() => [] as chrome.tabs.Tab[]);
  if (tab?.id !== undefined) {
    await chrome.tabs.update(tab.id, { url, active: true });
    await chrome.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
  } else await chrome.tabs.create({ url });
}

// ---------------------------------------------------------------- Abgleich

let syncTimer: ReturnType<typeof setTimeout> | null = null;

/** Abgleich in Kürze; mehrere Bitten ergeben einen. Fällt der Service Worker vorher in Schlaf, holt der Wecker es nach. */
function syncSoon(delayMs = 4000): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncNow(), delayMs);
  void chrome.alarms.create('abgleich-bald', { delayInMinutes: 1 });
}

async function syncNow(): Promise<void> {
  syncTimer = null;
  const snapshot = await load();
  const connection = snapshot.connection;
  if (!connection) return;
  try {
    const synced = await syncVillage({ passKey: connection.passKey, server: connection.site.server, local: snapshot.village, rev: snapshot.rev, dirty: snapshot.pending > 0, fetch: (url, init) => fetch(url, init), crypto: webCrypto });
    await change(async (s) => {
      if (s.connection?.passKey !== connection.passKey) return;
      // Klicks während des Abgleichs gehen nicht verloren: Die eigenen Zähler wachsen nur, das Zusammenführen nimmt je Zähler den größeren Wert.
      s.village = mergeBrezelbach(synced.state, s.village);
      s.rev = synced.rev;
      s.pending = Math.max(0, s.pending - snapshot.pending);
      if (s.pending > 0) syncSoon();
      s.lastSync = Date.now();
      s.error = null;
      await paint(s);
    });
  } catch (error) {
    await change((s) => {
      s.error = error instanceof PassSyncError ? error.message : 'Der Abgleich hat nicht geklappt.';
    });
  }
}

// ---------------------------------------------------------------- Brett und Runden

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function poll(): Promise<void> {
  const site = siteOf(await load());
  const [rooms, board] = await Promise.all([
    getJson(`${site.server}/rooms/open?client=${CLIENT_ID}`).then(sanitizeRooms).catch(() => null),
    getJson(`${site.server}/brett?client=${CLIENT_ID}`)
      .then((b) => (typeof (b as { count?: unknown }).count === 'number' ? (b as { count: number }).count : null))
      .catch(() => null),
  ]);
  const notices = await change(async (s) => {
    const result = newNotices({ rooms: rooms ?? s.rooms, seen: s.seen, favorites: s.favorites, board, previousBoard: s.board, lastBoardNotice: s.boardNoticeAt, now: Date.now() });
    const changed = JSON.stringify(rooms ?? s.rooms) !== JSON.stringify(s.rooms) || board !== s.board;
    if (rooms) s.rooms = rooms;
    s.board = board;
    s.seen = result.seen;
    s.boardNoticeAt = result.boardNoticeAt;
    const shown = s.notify ? result.notices : [];
    s.news = Math.min(99, s.news + shown.length);
    if (changed) await rebuildMenu(s);
    await paint(s);
    return shown;
  });
  for (const n of notices) {
    await chrome.notifications.create(n.id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/brezel-128.png'),
      title: n.title,
      message: n.message,
      ...(n.join ? { buttons: [{ title: '🚪 Mitspielen' }, { title: 'Später' }] } : {}),
    });
  }
}

// ---------------------------------------------------------------- Klick

let pressTimer: ReturnType<typeof setTimeout> | null = null;

/** Die Brezel zuckt kurz zusammen. */
async function press(): Promise<void> {
  await chrome.action.setIcon({ path: { '16': 'icons/brezel-klein-16.png', '32': 'icons/brezel-klein-32.png' } });
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = setTimeout(() => void chrome.action.setIcon({ path: { '16': 'icons/brezel-16.png', '32': 'icons/brezel-32.png' } }), 140);
}

function bake(): Promise<void> {
  return change(async (s) => {
    const mode = modeOf(s);
    if (mode !== 'ready') {
      await openPath(siteOf(s), '/#/brezelbach');
      return;
    }
    void press();
    s.village = click(s.village, s.deviceId, Date.now());
    s.pending += 1;
    s.news = 0;
    await paint(s);
    syncSoon();
  });
}

chrome.action.onClicked.addListener(() => void bake());

// ---------------------------------------------------------------- Menü, Meldungen, Tastenkürzel

async function openTarget(path: string): Promise<void> {
  await change(async (s) => {
    s.news = 0;
    await paint(s);
    await openPath(siteOf(s), path);
  });
}

chrome.contextMenus.onClicked.addListener((info) => {
  const target = menuTarget(String(info.menuItemId));
  if (!target) return;
  if ('path' in target) void openTarget(target.path);
  else
    void change(async (s) => {
      s.notify = info.checked ?? !s.notify;
      await rebuildMenu(s);
    });
});

function noticePath(id: string): string | null {
  if (id === 'brett') return '/#/brett';
  const target = menuTarget(id);
  return target && 'path' in target ? target.path : null;
}

chrome.notifications.onClicked.addListener((id) => {
  const path = noticePath(id);
  if (path) void openTarget(path);
  void chrome.notifications.clear(id);
});

chrome.notifications.onButtonClicked.addListener((id, index) => {
  const path = noticePath(id);
  if (index === 0 && path) void openTarget(path);
  void chrome.notifications.clear(id);
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'brezelstube') void openTarget('/#/brezelbach');
});

// ---------------------------------------------------------------- Brücke zur Seite

async function status(s: Stored): Promise<ExtensionStatus> {
  return { source: BRIDGE_FROM_EXTENSION, type: 'status', version: chrome.runtime.getManifest().version, pass: s.connection?.pass ?? null, lastSync: s.lastSync, error: s.error };
}

async function handlePage(message: PageMessage, site: Site): Promise<ExtensionStatus> {
  const result = await change(async (s) => {
    if (message.type === 'connect') {
      const pass = await passFingerprint(message.passKey);
      if (s.connection?.pass !== pass) {
        // Anderer Pass: anderes Dorf. Die Zähler dieses Browsers fangen für den neuen Pass bei null an.
        s.village = createBrezelbach();
        s.rev = 0;
        s.pending = 0;
        s.lastSync = 0;
      }
      s.connection = { passKey: message.passKey, pass, site };
      s.allowed = message.allowed;
      s.favorites = message.favorites;
      s.error = null;
    } else if (message.type === 'update') {
      if (s.connection && s.connection.site.origin === site.origin) {
        s.allowed = message.allowed;
        s.favorites = message.favorites;
      }
    } else if (message.type === 'disconnect') {
      s.connection = null;
      s.village = createBrezelbach();
      s.rev = 0;
      s.pending = 0;
      s.lastSync = 0;
      s.error = null;
    }
    await paint(s);
    await rebuildMenu(s);
    return { status: await status(s), sync: message.type === 'connect' };
  });
  if (result.sync) {
    await syncNow();
    return status(await load());
  }
  return result.status;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Nur die Brücke (Inhaltsskript) auf einer eingetragenen Seite darf etwas sagen.
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : '');
  const site = siteFor(origin, sites);
  const parsed = parsePageMessage(message);
  if (!site || !parsed || !sender.tab) return;
  void handlePage(parsed, site).then(sendResponse, () => sendResponse(null));
  return true;
});

// ---------------------------------------------------------------- Start und Wecker

async function start(): Promise<void> {
  await chrome.alarms.create('takt', { periodInMinutes: 0.5 });
  await chrome.alarms.create('abfrage', { periodInMinutes: 1 });
  await chrome.alarms.create('abgleich', { periodInMinutes: 5 });
  const s = await load();
  await rebuildMenu(s);
  await paint(s);
  void poll();
  void syncNow();
}

chrome.runtime.onInstalled.addListener((details) => {
  void start();
  // Beim ersten Mal: Brezelstube öffnen, dort steht, wie man die Brezel anheftet und verbindet.
  if (details.reason === 'install') void load().then((s) => openPath(siteOf(s), '/#/brezelbach'));
});
chrome.runtime.onStartup.addListener(() => void start());

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'takt') void load().then(paint);
  else if (alarm.name === 'abfrage') void poll();
  else if (alarm.name === 'abgleich' || alarm.name === 'abgleich-bald') void syncNow();
});

// Nur in der lokalen Testfassung: Prüfhaken für `scripts/probe.mjs`, denn einen Klick in die Symbolleiste kann kein Testskript auslösen.
if (__DEV__) Object.assign(globalThis, { bubProbe: { bake, poll, syncNow, load } });
