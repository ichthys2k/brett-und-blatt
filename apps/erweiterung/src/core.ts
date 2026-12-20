import { formatPretzels, formatRate } from '@brett-und-blatt/brezelbach';
import { BRIDGE_FROM_EXTENSION, BRIDGE_FROM_PAGE, passFingerprint } from './names';

export { BRIDGE_FROM_EXTENSION, BRIDGE_FROM_PAGE, passFingerprint };

/*
 * Reine Logik der Browser-Erweiterung (#1027): Plakette, Tooltip, Rechtsklick-Menü, Meldungen und die Nachrichten der
 * Brücke zur Seite. Ohne `chrome.*`, damit sie sich ohne Browser prüfen lässt; `background.ts` verdrahtet sie.
 */

/** Seite und Spieleserver, die zusammengehören. Die Erweiterung nimmt den Server nie von der Seite entgegen. */
export interface Site {
  /** Herkunft der Web-App, z. B. `https://spiele.lipponer.de`. */
  origin: string;
  /** Spieleserver dieser Web-App. */
  server: string;
}

export const SITES: readonly Site[] = [{ origin: 'https://spiele.lipponer.de', server: 'https://brett-und-blatt.lipponer.workers.dev' }];

/** Nur für die Entwicklung (`pnpm --filter @brett-und-blatt/erweiterung dev`): Vite und der lokale Wrangler. */
export function devSites(server = 'http://127.0.0.1:8787'): Site[] {
  return ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'].map((origin) => ({ origin, server }));
}

export function siteFor(origin: string, sites: readonly Site[]): Site | null {
  return sites.find((s) => s.origin === origin) ?? null;
}

/** Kennung, mit der sich die Erweiterung bei `/rooms/open` ausweist, falls der Browser keinen `Origin` mitschickt. */
export const CLIENT_ID = 'brezelbach-erweiterung';

// ---------------------------------------------------------------- Plakette und Tooltip

const BADGE_UNITS: readonly [number, string][] = [
  [1e33, 'Qd'],
  [1e30, 'Q'],
  [1e27, 'Td'],
  [1e24, 'T'],
  [1e21, 'Bd'],
  [1e18, 'B'],
  [1e15, 'Rd'],
  [1e12, 'R'],
  [1e9, 'Md'],
  [1e6, 'M'],
  [1e3, 'k'],
];

/** Größte Länge der Plakette: Chrome zeigt etwa vier Zeichen. */
export const BADGE_MAX = 4;

const comma = (text: string) => text.replace('.', ',');

/**
 * Vorrat für die Plakette, höchstens vier Zeichen: „7“, „842“, „1,2k“, „12k“, „345k“, „1,2M“, „12Md“.
 * Bei Zahlen jenseits der Kurzwörter „∞“ – genau steht es im Tooltip.
 */
export function badgeText(value: number): string {
  if (!Number.isFinite(value) || value < 0) return value < 0 ? '0' : '';
  const n = Math.floor(value);
  if (n < 1000) return String(n);
  const candidates: string[] = [];
  for (let i = BADGE_UNITS.length - 1; i >= 0; i--) {
    const [size, unit] = BADGE_UNITS[i]!;
    const scaled = n / size;
    if (scaled < 1) continue;
    if (scaled < 10) candidates.push(comma((Math.floor(scaled * 10) / 10).toFixed(1)).replace(/,0$/, '') + unit);
    candidates.push(String(Math.floor(scaled)) + unit);
  }
  // Die kleinste Einheit mit der meisten Genauigkeit, die noch passt.
  const fitting = candidates.filter((c) => c.length <= BADGE_MAX);
  return fitting.length > 0 ? fitting.sort((a, b) => unitIndex(a) - unitIndex(b) || b.length - a.length)[0]! : '∞';
}

function unitIndex(text: string): number {
  const unit = text.replace(/^[\d,]+/, '');
  return BADGE_UNITS.length - BADGE_UNITS.findIndex(([, u]) => u === unit);
}

export type Mode = 'unconnected' | 'blocked' | 'ready';

/** Farbe der Plakette: braun im Alltag, rot bei Neuigkeiten, grau ohne Verbindung. */
export function badgeColor(mode: Mode, news: number): string {
  if (mode !== 'ready') return '#8a8a8a';
  return news > 0 ? '#c62828' : '#8d5524';
}

/** Was auf der Plakette steht: der Vorrat, bei Neuigkeiten deren Zahl. */
export function badgeFor(mode: Mode, stock: number, news: number): string {
  if (mode === 'unconnected') return '?';
  if (mode === 'blocked') return '–';
  return news > 0 ? (news > 99 ? '99+' : String(news)) : badgeText(stock);
}

/** Tooltip am Symbol (eine Zeile je Angabe). */
export function tooltipFor(mode: Mode, stock: number, rate: number, extra: { board: number | null; rooms: number }): string {
  const lines = ['Mutschelland'];
  if (mode === 'unconnected') lines.push('Noch nicht verbunden – Klick öffnet die Mutschelstube zum Verbinden.');
  else if (mode === 'blocked') lines.push('In deiner Klasse ist Mutschelland gerade abgeschaltet.');
  else {
    lines.push(`${formatPretzels(stock)} Mutscheln · ${formatRate(rate)}`);
    lines.push('Klick: eine Mutschel backen');
  }
  const more: string[] = [];
  if (extra.board !== null && extra.board > 0) more.push(`${extra.board} ${extra.board === 1 ? 'Zettel' : 'Zettel'} am Schwarzen Brett`);
  if (extra.rooms > 0) more.push(`${extra.rooms} offene ${extra.rooms === 1 ? 'Runde' : 'Runden'}`);
  if (more.length > 0) lines.push(more.join(' · '));
  lines.push('Rechtsklick: Mutschelstube, Schwarzes Brett, offene Runden');
  return lines.join('\n');
}

// ---------------------------------------------------------------- Offene Runden

/** Was die Erweiterung von `/rooms/open` braucht (Teil von `OpenRoomListing`, `packages/online/src/protocol.ts`). */
export interface RoomInfo {
  code: string;
  gameId: string;
  gameName: string;
  gameEmoji: string;
  totalSeats: number;
  filledSeats: number;
  tournament?: boolean;
  running?: boolean;
}

/** Raumcodes sind vier Emoji (`ROOM_EMOJIS`), Turniercodes Buchstaben; beides ohne Leer- und Trennzeichen. */
const ROOM_CODE = /^[^\s/?#&]{1,32}$/u;

/** Prüft die Antwort des Servers; Unbrauchbares fällt weg. */
export function sanitizeRooms(value: unknown): RoomInfo[] {
  if (!Array.isArray(value)) return [];
  const rooms: RoomInfo[] = [];
  for (const raw of value) {
    const r = raw as Partial<RoomInfo> | null;
    if (!r || typeof r.code !== 'string' || !ROOM_CODE.test(r.code) || typeof r.gameId !== 'string' || typeof r.gameName !== 'string') continue;
    rooms.push({
      code: r.code,
      gameId: r.gameId.slice(0, 40),
      gameName: r.gameName.slice(0, 60),
      gameEmoji: typeof r.gameEmoji === 'string' ? r.gameEmoji.slice(0, 8) : '🎲',
      totalSeats: Number.isFinite(r.totalSeats) ? Number(r.totalSeats) : 0,
      filledSeats: Number.isFinite(r.filledSeats) ? Number(r.filledSeats) : 0,
      ...(r.tournament ? { tournament: true } : {}),
      ...(r.running ? { running: true } : {}),
    });
  }
  return rooms;
}

/** Runden, denen man beitreten kann: nicht voll; laufende Partien nur, wenn noch ein Platz frei ist (Anfrage #299). */
export function joinableRooms(rooms: readonly RoomInfo[]): RoomInfo[] {
  return rooms.filter((r) => r.tournament || r.totalSeats === 0 || r.filledSeats < r.totalSeats);
}

/** Zeile im Menü: „🃏 Skat · 2/3“, Turniere „🏆 Turnier: Herbstpokal“. */
export function roomLabel(room: RoomInfo): string {
  if (room.tournament) return `🏆 Turnier: ${room.gameName}`;
  const seats = room.totalSeats > 0 ? ` · ${room.filledSeats}/${room.totalSeats}` : '';
  return `${room.gameEmoji} ${room.gameName}${seats}${room.running ? ' · läuft' : ''}`;
}

/** Adresse in der Web-App, um einer Runde beizutreten. */
export function roomPath(room: Pick<RoomInfo, 'code' | 'tournament'>): string {
  const code = encodeURIComponent(room.code);
  return room.tournament ? `/#/turnier/${code}` : `/#/raum/${code}`;
}

// ---------------------------------------------------------------- Rechtsklick-Menü

export interface MenuItem {
  id: string;
  title: string;
  parentId?: string;
  type?: 'normal' | 'checkbox' | 'separator';
  checked?: boolean;
  enabled?: boolean;
}

/** Chrome erlaubt im Menü am Symbol höchstens sechs Einträge oben. */
export const MENU_TOP_LIMIT = 6;
/** Mehr Runden passen nicht sinnvoll in ein Untermenü. */
export const MENU_ROOMS_LIMIT = 12;

/** Baut das Rechtsklick-Menü am Symbol. */
export function buildMenu(input: { board: number | null; rooms: readonly RoomInfo[]; notify: boolean; connected: boolean }): MenuItem[] {
  const rooms = joinableRooms(input.rooms);
  const items: MenuItem[] = [
    { id: 'brezelstube', title: input.connected ? '🥨 Mutschelstube öffnen' : '🥨 Mutschelstube öffnen und verbinden' },
    { id: 'brett', title: input.board !== null && input.board > 0 ? `📌 Schwarzes Brett (${input.board} Zettel)` : '📌 Schwarzes Brett' },
    { id: 'runden', title: rooms.length > 0 ? `🚪 Offene Runden (${rooms.length})` : '🚪 Offene Runden' },
  ];
  if (rooms.length === 0) items.push({ id: 'runden-leer', parentId: 'runden', title: 'Gerade keine offene Runde', enabled: false });
  for (const room of rooms.slice(0, MENU_ROOMS_LIMIT)) items.push({ id: `raum:${room.tournament ? 't' : 'r'}:${room.code}`, parentId: 'runden', title: roomLabel(room) });
  if (rooms.length > MENU_ROOMS_LIMIT) items.push({ id: 'runden-alle', parentId: 'runden', title: `… alle ${rooms.length} Runden ansehen` });
  items.push({ id: 'meldungen', title: '🔔 Meldungen zu Runden und Zetteln', type: 'checkbox', checked: input.notify });
  items.push({ id: 'startseite', title: '🎲 Brett & Blatt öffnen' });
  return items;
}

/** Was ein Klick im Menü bedeutet: eine Adresse der Web-App oder ein Schalter. */
export function menuTarget(id: string): { path: string } | { toggle: 'notify' } | null {
  if (id === 'brezelstube') return { path: '/#/brezelbach' };
  if (id === 'brett') return { path: '/#/brett' };
  if (id === 'runden' || id === 'runden-alle') return { path: '/#/online' };
  if (id === 'startseite') return { path: '/' };
  if (id === 'meldungen') return { toggle: 'notify' };
  const room = /^raum:([rt]):(.+)$/u.exec(id);
  if (room && ROOM_CODE.test(room[2]!)) return { path: roomPath({ code: room[2]!, tournament: room[1] === 't' }) };
  return null;
}

// ---------------------------------------------------------------- Meldungen

export interface Notice {
  id: string;
  title: string;
  message: string;
  /** Mit Knöpfen „Mitspielen“ und „Später“. */
  join?: boolean;
}

/** Höchstens eine Meldung zum Schwarzen Brett in diesem Abstand. */
export const BOARD_NOTICE_GAP_MS = 10 * 60 * 1000;

/**
 * Was ist seit der letzten Abfrage neu? `seen` sind die Raumcodes, die schon gemeldet oder beim Start vorgefunden
 * wurden. Mit Lieblingsspielen meldet sie nur deren Runden. `previousBoard` ist `null` bei der ersten Abfrage: Dann
 * wird nichts gemeldet, nur gemerkt.
 */
export function newNotices(input: {
  rooms: readonly RoomInfo[];
  seen: readonly string[] | null;
  favorites: readonly string[];
  board: number | null;
  previousBoard: number | null;
  lastBoardNotice: number;
  now: number;
}): { notices: Notice[]; seen: string[]; boardNoticeAt: number } {
  const notices: Notice[] = [];
  const open = joinableRooms(input.rooms);
  if (input.seen !== null) {
    const known = new Set(input.seen);
    for (const room of open) {
      if (known.has(room.code)) continue;
      if (input.favorites.length > 0 && !room.tournament && !input.favorites.includes(room.gameId)) continue;
      notices.push({
        id: `raum:${room.tournament ? 't' : 'r'}:${room.code}`,
        title: room.tournament ? 'Neues Turnier' : `Neue Runde: ${room.gameName}`,
        message: room.tournament ? `„${room.gameName}“ nimmt Anmeldungen an.` : `${room.gameEmoji} ${room.gameName} sucht Mitspieler (${room.filledSeats}/${room.totalSeats}).`,
        join: true,
      });
    }
  }
  let boardNoticeAt = input.lastBoardNotice;
  if (input.previousBoard !== null && input.board !== null && input.board > input.previousBoard && input.now - input.lastBoardNotice >= BOARD_NOTICE_GAP_MS) {
    notices.push({ id: 'brett', title: 'Schwarzes Brett', message: input.board - input.previousBoard === 1 ? 'Ein neuer Zettel: Jemand sucht Mitspieler.' : `${input.board - input.previousBoard} neue Zettel: Leute suchen Mitspieler.` });
    boardNoticeAt = input.now;
  }
  // Gemerkt werden nur Runden, die es noch gibt – so bleibt die Liste klein.
  const seen = open.map((r) => r.code);
  return { notices: notices.slice(0, 3), seen, boardNoticeAt };
}

// ---------------------------------------------------------------- Brücke zur Seite


const PASS_KEY = /^[A-Za-z0-9_-]{43}$/;
const GAME_ID = /^[a-z0-9-]{1,40}$/;

/** Was die Seite der Erweiterung sagen darf. */
export type PageMessage =
  | { type: 'connect'; passKey: string; allowed: boolean; favorites: string[] }
  | { type: 'update'; allowed: boolean; favorites: string[] }
  | { type: 'disconnect' }
  | { type: 'ask' };

export function parsePageMessage(value: unknown): PageMessage | null {
  const m = value as Record<string, unknown> | null;
  if (!m || typeof m !== 'object' || m.source !== BRIDGE_FROM_PAGE) return null;
  const favorites = Array.isArray(m.favorites) ? m.favorites.filter((id): id is string => typeof id === 'string' && GAME_ID.test(id)).slice(0, 60) : [];
  const allowed = m.allowed !== false;
  if (m.type === 'connect' && typeof m.passKey === 'string' && PASS_KEY.test(m.passKey)) return { type: 'connect', passKey: m.passKey, allowed, favorites };
  if (m.type === 'update') return { type: 'update', allowed, favorites };
  if (m.type === 'disconnect') return { type: 'disconnect' };
  if (m.type === 'ask') return { type: 'ask' };
  return null;
}

/** Antwort der Erweiterung an die Seite: Ist sie da, und mit welchem Pass ist sie verbunden? */
export interface ExtensionStatus {
  source: typeof BRIDGE_FROM_EXTENSION;
  type: 'status';
  version: string;
  /** Fingerabdruck des verbundenen Passes (`passFingerprint`) oder `null`. */
  pass: string | null;
  /** Zeitpunkt des letzten gelungenen Abgleichs (ms) oder 0. */
  lastSync: number;
  error: string | null;
}

/** Neue Kennung für die Zähler dieses Browsers (wie `deviceCounterId` der Web-App, mit `e` für Erweiterung). */
export function newDeviceId(): string {
  return `e${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}
