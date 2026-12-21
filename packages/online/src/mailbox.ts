import { AVATARS } from './avatars';
import { parseRedeemCode, validRedeemKey, type RedeemCode } from './redeem';

/*
 * Backzeit-Briefkasten (Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9): Home Assistant wirft Backzeit-Gutscheine
 * für ein Kind in einen Briefkasten auf dem Spieleserver, die App des Kindes holt sie ab und löst sie über den vorhandenen
 * Weg (`POST /einloesen`) ein. So muss das Kind nicht jeden Gutschein einzeln scannen.
 *
 * - Kennung: 32 Hex-Zeichen (128 Bit Zufall), erzeugt von Home Assistant je Kind. Sie steckt im Verbinde-Link
 *   `…#/verbinden/<Kennung>` (QR-Code im Elternbereich). Kein Name, kein Pass beim Server.
 * - Geräte-Schlüssel: Beim Verbinden erzeugt die App 32 Hex-Zeichen Zufall; der Server merkt sich nur einen Hash davon.
 *   Das erste Verbinden gewinnt. Abholen und Lösen gehen nur mit diesem Schlüssel – ein Geschwisterkind, das den
 *   QR-Code später scannt, hört „schon verbunden“. Neu verbinden heißt: Home Assistant erzeugt eine neue Kennung.
 * - Einwerfen nimmt nur echt unterschriebene, noch nicht eingelöste Gutscheine an (niemand kann Müll einwerfen) und
 *   höchstens `MAILBOX_OPEN_MAX` offene. Eingelöste Gutscheine verschwinden beim nächsten Zugriff von selbst.
 * - Ein Briefkasten, auf den 13 Monate niemand zugreift, wird gelöscht (`MAILBOX_IDLE_MS`).
 *
 * **Briefkasten aus der Rettungskarte** (Abschnitt 9.7): Statt einer Zufallskennung kann ein Briefkasten aus dem
 * Rettungscode des Passes abgeleitet sein. Aus dem Code entsteht mit HKDF ein Geräte-Schlüssel
 * (`cardMailboxKey`), aus dem Schlüssel per SHA-256 die Kennung mit **40** Hex-Zeichen (`cardMailboxId`). Jedes Gerät
 * mit diesem Pass rechnet beides selbst aus und holt ab; die Eltern scannen die Rettungskarte einmal im Familienrat,
 * Home Assistant bekommt nur die Kennung. Der Server prüft beim Abholen, dass die Kennung zum Schlüssel passt – wer nur
 * die Kennung kennt (Home Assistant), kann einwerfen, aber nichts abholen, und aus der Kennung lässt sich weder
 * Schlüssel noch Rettungscode zurückrechnen. „Erstes Verbinden gewinnt“ gibt es hier nicht; `binden` lehnt der
 * Server für solche Kennungen ab.
 */

/** Höchstens so viele offene Gutscheine je Briefkasten. */
export const MAILBOX_OPEN_MAX = 50;
/** Nach so langer Zeit ohne Zugriff verschwindet ein Briefkasten (13 Monate). */
export const MAILBOX_IDLE_MS = 396 * 24 * 60 * 60 * 1000;
/** „Zuletzt benutzt“ wird höchstens so oft neu geschrieben (das Abholen läuft alle paar Minuten). */
export const MAILBOX_TOUCH_MS = 24 * 60 * 60 * 1000;

const ID_PATTERN = /^[0-9a-f]{32}$/;
const CARD_ID_PATTERN = /^[0-9a-f]{40}$/;

/**
 * Liest eine Briefkasten-Kennung (auch aus einem ganzen Link `…#/verbinden/<Kennung>`, mit Leerzeichen oder
 * Großbuchstaben). `null`, wenn es keine ist.
 */
export function parseMailboxId(input: string): string | null {
  let text = String(input ?? '').trim();
  const marker = text.lastIndexOf('verbinden/');
  if (marker >= 0) text = text.slice(marker + 'verbinden/'.length);
  text = text.replace(/[\s/]+$/g, '').replace(/\s+/g, '').toLowerCase();
  return ID_PATTERN.test(text) ? text : null;
}

/** Ist das eine aus der Rettungskarte abgeleitete Kennung (40 Hex-Zeichen)? */
export function isCardMailboxId(id: unknown): id is string {
  return typeof id === 'string' && CARD_ID_PATTERN.test(id);
}

/** Ist das ein brauchbarer Geräte-Schlüssel (32 Hex-Zeichen Zufall)? */
export function validMailboxKey(key: unknown): key is string {
  return typeof key === 'string' && /^[0-9a-f]{32}$/.test(key);
}

const enc = new TextEncoder();

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Salt und Info der Ableitung aus dem Rettungscode; nie ändern, sonst passen Home Assistant und App nicht mehr zusammen. */
export const CARD_MAILBOX_SALT = 'brett-und-blatt/briefkasten/v1';
export const CARD_MAILBOX_INFO = 'geraete-schluessel';

/**
 * Geräte-Schlüssel eines Briefkastens aus der Rettungskarte: HKDF-SHA-256 über den Rettungscode (16 Zeichen,
 * Großbuchstaben, ohne Bindestriche), Salt `CARD_MAILBOX_SALT`, Info `CARD_MAILBOX_INFO`, 16 Byte → 32 Hex-Zeichen.
 * Der Familienrat (Repo `startseite`) rechnet dasselbe ohne Web Crypto nach (Prüfwert in `test/mailbox.test.ts`).
 */
export async function cardMailboxKey(rescueCode: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', enc.encode(rescueCode), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(CARD_MAILBOX_SALT), info: enc.encode(CARD_MAILBOX_INFO) }, base, 128);
  return toHex(new Uint8Array(bits));
}

/** Kennung (40 Hex-Zeichen) zu einem Geräte-Schlüssel aus der Rettungskarte: SHA-256 von `briefkasten-kennung:<Schlüssel>`. */
export async function cardMailboxId(key: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`briefkasten-kennung:${key}`)))).slice(0, 40);
}

/** Gehört der Schlüssel zu dieser Kennung aus der Rettungskarte? Für Zufallskennungen immer `false`. */
export async function ownsCardMailbox(id: string, key: string): Promise<boolean> {
  return isCardMailboxId(id) && validMailboxKey(key) && sameHex(await cardMailboxId(key), id);
}

/** SHA-256 (Hex) des Geräte-Schlüssels; nur dieser Hash liegt beim Server. */
export async function mailboxKeyHash(key: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`briefkasten:${key}`)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Was der Server je Briefkasten speichert. */
export interface MailboxState {
  /** Hash des Geräte-Schlüssels; fehlt, solange niemand verbunden ist. */
  keyHash?: string;
  /** Offene Gutschein-Codes (ganze Codes, `b1.…`). */
  codes: string[];
  /** Letzter Zugriff (ms), grob (siehe `MAILBOX_TOUCH_MS`). */
  touched: number;
  /** Passbild des verbundenen Passes (nur ein Emoji aus `AVATARS`), von der App gemeldet (#1575). */
  avatar?: string;
  /** Aussehen des Tierbegleiters (Fell, Muster, Zubehör) als Figurtext, von der App gemeldet; nur geprüfte Form (`sanitizeFigure`). */
  figure?: string;
  /** Brezelbach-Dorfstand, von der App gemeldet (#1576); `at` setzt der Server. */
  village?: MailboxVillage;
  /** Offene Lobe aus dem Familienrat (#1578), bis die App sie quittiert. */
  notes?: MailboxNote[];
  /** Quests von zu Hause (Q3, #1655), bis die App sie quittiert (`mailboxQuest.ts`). */
  quests?: MailboxQuest[];
  /** Von den Eltern bestätigte Quests (Kennungen), bis die App sie quittiert. */
  confirmed?: string[];
  /** Einstellungen, die nur die Eltern setzen und aufheben (zuletzt gesetzt gewinnt); bleiben stehen, bis die Eltern sie ändern. */
  settings?: MailboxSettings;
  /** Zähler der Quests von zu Hause, von der App gemeldet: nur Kennung und Zahl. */
  stand?: MailboxStand[];
}

/** Ein Quest-Angebot von zu Hause, wie es im Briefkasten liegt (geprüfte Form, `mailboxQuest.ts`). */
export interface MailboxQuest {
  /** Kennung der Quest (`[a-z0-9-]{3,24}`), von Home Assistant gewählt. */
  id: string;
  /** Vorlage aus dem Quest-Paket (`bestaetigt` oder eine Vorlage der eigenen Quests). */
  tpl: string;
  /** Soll (1 bis 500). */
  n: number;
  title: string;
  text: string;
  /** Name nach „von“, freiwillig (sonst leer). */
  from: string;
  /** Leer, `stempel:<Name>` oder `backzeit:<Minuten>`. */
  reward: string;
  /** Gemeinsames Ziel der ganzen Familie (Summe über alle Kinder bildet der Familienbildschirm). */
  coop: boolean;
  /** Eingang beim Server (ms). */
  at: number;
}

export interface MailboxSettings {
  /** Elternschalter „erst Aufgabe, dann spielen“ (Q3). `zeit`: Sekunden (Unix) der Eltern-Nachricht, nur Neueres überschreibt. */
  erstAufgabe?: { on: boolean; zeit: number };
}

/** Zähler einer Quest von zu Hause: nur Kennung und Zahl, nie ein Name oder eine Antwort. */
export interface MailboxStand {
  quest: string;
  n: number;
}

/** Höchstens so viele Quest-Zähler stehen im Briefkasten. */
export const STAND_MAX = 10;
export const STAND_N_MAX = 500;

/** Zähler aus einer Meldung der App; `null`, wenn nichts Brauchbares dabei ist. Doppelte Kennungen: der größere Zähler gilt. */
export function sanitizeStand(value: unknown): MailboxStand[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > STAND_MAX) return null;
  const out = new Map<string, number>();
  for (const item of value) {
    const e = (item ?? {}) as { quest?: unknown; n?: unknown };
    if (typeof e.quest !== 'string' || !/^[a-z0-9-]{3,24}$/.test(e.quest) || typeof e.n !== 'number' || !Number.isInteger(e.n) || e.n < 0 || e.n > STAND_N_MAX) return null;
    out.set(e.quest, Math.max(out.get(e.quest) ?? 0, e.n));
  }
  return [...out].map(([quest, n]) => ({ quest, n }));
}

export interface MailboxVillage {
  /** Brezeln im Vorrat. */
  pretzels: number;
  /** Ertrag in Brezeln je Minute. */
  perMinute: number;
  /** Zeitpunkt der Meldung (ms, vom Server). */
  at: number;
}

/** Ein Lob: kurzer Text und/oder ein Stempel, unterschrieben von Home Assistant. */
export interface MailboxNote {
  /** 16 Hex-Zeichen, von Home Assistant gewählt. */
  id: string;
  text: string;
  /** Stempel aus `NOTE_STAMPS` oder leer. */
  stamp: string;
  /** Eingang beim Server (ms). */
  at: number;
}

function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const emptyMailbox = (now: number): MailboxState => ({ codes: [], touched: now });

/** Hält „zuletzt benutzt“ grob aktuell. Liefert `null`, wenn nichts zu schreiben ist. */
export function touchMailbox(state: MailboxState, now: number): MailboxState | null {
  return now - state.touched >= MAILBOX_TOUCH_MS ? { ...state, touched: now } : null;
}

/** Ist der Briefkasten verwaist (13 Monate ohne Zugriff)? */
export const mailboxExpired = (state: MailboxState, now: number): boolean => now - state.touched > MAILBOX_IDLE_MS;

/** Verbinden: frei → `ok`, derselbe Schlüssel → `again`, ein anderer → `bound`. Rein. */
export function decideBind(state: MailboxState | undefined, keyHash: string): 'ok' | 'again' | 'bound' {
  if (!state?.keyHash) return 'ok';
  return sameHex(state.keyHash, keyHash) ? 'again' : 'bound';
}

/** Passt der Schlüssel zum Briefkasten? */
export const mailboxKeyMatches = (state: MailboxState | undefined, keyHash: string): boolean => !!state?.keyHash && sameHex(state.keyHash, keyHash);

/**
 * Abholen bzw. Lösen: Darf dieser Schlüssel den Briefkasten öffnen? `owner`: Der Schlüssel gehört nachweislich zur
 * Kennung (Briefkasten aus der Rettungskarte, `ownsCardMailbox`) – dann immer. Rein.
 */
export const mayOpenMailbox = (state: MailboxState | undefined, keyHash: string, owner: boolean): boolean => owner || mailboxKeyMatches(state, keyHash);

/** Wirft einen (schon geprüften) Code ein: neu → `ok`, liegt schon drin → `again`, voll → `full`. Rein. */
export function depositCode(state: MailboxState, code: RedeemCode, now: number): { outcome: 'ok' | 'again' | 'full'; state: MailboxState } {
  const full = `${code.signed}.${code.mac}`;
  if (state.codes.some((c) => parseRedeemCode(c)?.id === code.id)) return { outcome: 'again', state };
  if (state.codes.length >= MAILBOX_OPEN_MAX) return { outcome: 'full', state };
  return { outcome: 'ok', state: { ...state, codes: [...state.codes, full], touched: now } };
}

/** Entfernt eingelöste Codes (`redeemed` sagt je Kennung, ob sie schon eingelöst ist). */
export function dropRedeemed(state: MailboxState, redeemed: (id: string) => boolean): MailboxState {
  const codes = state.codes.filter((c) => {
    const parsed = parseRedeemCode(c);
    return parsed !== null && !redeemed(parsed.id);
  });
  return codes.length === state.codes.length ? state : { ...state, codes };
}

// --- Passbild, Dorfstand und Lob (#1575, #1576, #1578) -----------------------------------------------------------

const plainAvatar = (value: string): string => value.replace(/\uFE0F/g, '');
const AVATAR_SET = new Set<string>(AVATARS.map(plainAvatar));

/** Ein Passbild, wie es in `AVATARS` steht (Variantenzeichen egal), sonst `null`. */
export function sanitizeAvatar(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 16) return null;
  const plain = plainAvatar(value);
  return AVATAR_SET.has(plain) ? (AVATARS.find((a) => plainAvatar(a) === plain) ?? null) : null;
}

/** Längster Figurtext des Tierbegleiters (Zeichen). */
export const FIGURE_MAX = 160;
/** Plätze (Schlüssel) und Zeichen, die ein Figurtext enthalten darf; `tier` ist Pflicht. */
export const FIGURE_KEYS = ['tier', 'fell', 'muster', 'hut', 'brille', 'hals'] as const;
const FIGURE_PIECE = /^([a-z]{3,6}):([a-z0-9-]{1,24})$/;

/**
 * Aussehen des Tierbegleiters, z. B. `tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1`:
 * höchstens 160 Zeichen aus a–z, 0–9, `;`, `:` und `-`, jeder Teil `schluessel:wert` mit bekanntem Schlüssel (einmal),
 * `tier` zuerst und Pflicht. Alles andere gilt als ungültig (`null`); Normalform ist der Text selbst.
 */
export function sanitizeFigure(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > FIGURE_MAX || !/^[a-z0-9;:-]+$/.test(value)) return null;
  const seen = new Set<string>();
  const pieces = value.split(';');
  if (pieces.length > FIGURE_KEYS.length) return null;
  for (const [index, piece] of pieces.entries()) {
    const match = FIGURE_PIECE.exec(piece);
    if (!match || !(FIGURE_KEYS as readonly string[]).includes(match[1]!) || seen.has(match[1]!) || (index === 0 && match[1] !== 'tier')) return null;
    seen.add(match[1]!);
  }
  return value;
}

/** Obergrenzen für den gemeldeten Dorfstand (darüber ist es kein echter Stand). */
export const VILLAGE_MAX_PRETZELS = 1e15;
export const VILLAGE_MAX_PER_MINUTE = 1e12;

/** Dorfstand aus einer Meldung; Zeitpunkt vom Server. `null`, wenn die Zahlen nicht passen. */
export function sanitizeVillage(value: unknown, now: number): MailboxVillage | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { brezeln?: unknown; proMinute?: unknown };
  const pretzels = typeof v.brezeln === 'number' && Number.isFinite(v.brezeln) ? Math.floor(v.brezeln) : NaN;
  const perMinute = typeof v.proMinute === 'number' && Number.isFinite(v.proMinute) ? Math.round(v.proMinute * 10) / 10 : NaN;
  if (!(pretzels >= 0 && pretzels <= VILLAGE_MAX_PRETZELS && perMinute >= 0 && perMinute <= VILLAGE_MAX_PER_MINUTE)) return null;
  return { pretzels, perMinute, at: now };
}

/** Übernimmt eine Meldung der App (Passbild und/oder Dorfstand). `null`: es ändert sich nichts. Rein. */
export function applyReport(state: MailboxState, report: { avatar?: string | null; figure?: string | null; village?: MailboxVillage | null; stand?: MailboxStand[] | null }, now: number): MailboxState | null {
  let next = state;
  if (report.stand && JSON.stringify(report.stand) !== JSON.stringify(state.stand)) next = { ...next, stand: report.stand };
  if (report.avatar && report.avatar !== state.avatar) next = { ...next, avatar: report.avatar };
  if (report.figure && report.figure !== state.figure) next = { ...next, figure: report.figure };
  if (report.village) next = { ...next, village: report.village };
  if (next === state) return null;
  return { ...next, touched: now };
}

/** Stempel, die ein Lob tragen kann (die App zeigt sie als Bild). */
export const NOTE_STAMPS = ['stern', 'herz', 'daumen', 'krone', 'pokal', 'regenbogen', 'rakete', 'sonne'] as const;
export type NoteStamp = (typeof NOTE_STAMPS)[number];
/** So sieht ein Stempel aus (App und Familienrat zeigen dasselbe). */
export const NOTE_STAMP_ICON: Record<NoteStamp, string> = { stern: '⭐', herz: '❤️', daumen: '👍', krone: '👑', pokal: '🏆', regenbogen: '🌈', rakete: '🚀', sonne: '☀️' };
/** Höchstens so lang ist der Text eines Lobs (Zeichen). */
export const NOTE_TEXT_MAX = 140;
/** Höchstens so viele Lobe warten in einem Briefkasten. */
export const NOTE_OPEN_MAX = 20;
/** Unterschrift eines Lobs: HMAC-SHA256 mit dem Backzeit-Schlüssel über diesen Vorspann + Kennung, Lob-Kennung, Stempel, Text. */
export const NOTE_DOMAIN = 'brett-und-blatt:lob:';

/** Text eines Lobs: ohne Steuerzeichen, Leerraum zusammengefasst, höchstens `NOTE_TEXT_MAX` Zeichen; sonst `null`. */
export function cleanNoteText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value.replace(/\n/g, ' '))) return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return Array.from(text).length <= NOTE_TEXT_MAX ? text : null;
}

/** Was unterschrieben wird: an die Kennung des Briefkastens gebunden, damit ein Lob nicht in einen anderen passt. */
export const noteSigned = (boxId: string, id: string, stamp: string, text: string): string => `${boxId}\n${id}\n${stamp}\n${text}`;

const hexBytes = (hex: string): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};

/** Unterschrift eines Lobs (32 Hex-Zeichen), wie Home Assistant sie berechnet. */
export async function noteMac(keyHex: string, boxId: string, id: string, stamp: string, text: string): Promise<string> {
  if (!validRedeemKey(keyHex)) throw new Error('Ungültiger Schlüssel');
  const key = await crypto.subtle.importKey('raw', hexBytes(keyHex.trim().toLowerCase()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(NOTE_DOMAIN + noteSigned(boxId, id, stamp, text))));
  return toHex(sig).slice(0, 32);
}

/**
 * Prüft ein eingeworfenes Lob `{ id, text, stempel, mac }` für diesen Briefkasten. Gibt es ohne `at` zurück oder `null`
 * (Form falsch, Unterschrift falsch, weder Text noch Stempel).
 */
export async function verifyNote(raw: unknown, boxId: string, keyHex: string): Promise<Omit<MailboxNote, 'at'> | null> {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as { id?: unknown; text?: unknown; stempel?: unknown; mac?: unknown };
  if (typeof n.id !== 'string' || !/^[0-9a-f]{16}$/.test(n.id) || typeof n.mac !== 'string' || !/^[0-9a-f]{32}$/.test(n.mac)) return null;
  const text = cleanNoteText(n.text ?? '');
  const stamp = n.stempel === undefined || n.stempel === '' ? '' : (NOTE_STAMPS as readonly unknown[]).includes(n.stempel) ? (n.stempel as string) : null;
  if (text === null || stamp === null || (!text && !stamp)) return null;
  // Unterschrieben ist der Text so, wie Home Assistant ihn geschickt hat; gespeichert wird er bereinigt (meist gleich).
  if (typeof n.text === 'string' && n.text !== text) return null;
  return sameHex(await noteMac(keyHex, boxId, n.id, stamp, text), n.mac) ? { id: n.id, text, stamp } : null;
}

/** Legt ein geprüftes Lob in den Briefkasten: neu → `ok`, schon da → `again`, voll → `full`. Rein. */
export function addNote(state: MailboxState, note: Omit<MailboxNote, 'at'>, now: number): { outcome: 'ok' | 'again' | 'full'; state: MailboxState } {
  const notes = state.notes ?? [];
  if (notes.some((n) => n.id === note.id)) return { outcome: 'again', state };
  if (notes.length >= NOTE_OPEN_MAX) return { outcome: 'full', state };
  return { outcome: 'ok', state: { ...state, notes: [...notes, { ...note, at: now }], touched: now } };
}

/** Entfernt quittierte Lobe. `null`: es ändert sich nichts. Rein. */
export function ackNotes(state: MailboxState, ids: readonly string[]): MailboxState | null {
  const notes = state.notes ?? [];
  const rest = notes.filter((n) => !ids.includes(n.id));
  if (rest.length === notes.length) return null;
  const { notes: _drop, ...without } = state;
  return rest.length ? { ...state, notes: rest } : without;
}

/** Was `lesen` verrät: Passbild, Zahl offener Gutscheine und Dorfstand – nichts zum Abholen. */
export interface MailboxView {
  open: number;
  avatar?: string;
  figure?: string;
  village?: MailboxVillage;
  stand?: MailboxStand[];
  /** Elternschalter, wie die Eltern ihn zuletzt gesetzt haben (für die Anzeige im Familienrat). */
  erstAufgabe?: boolean;
}

export function mailboxView(state: MailboxState): MailboxView {
  return { open: state.codes.length, ...(state.avatar ? { avatar: state.avatar } : {}), ...(state.figure ? { figure: state.figure } : {}), ...(state.village ? { village: state.village } : {}), ...(state.stand?.length ? { stand: state.stand } : {}), ...(state.settings?.erstAufgabe ? { erstAufgabe: state.settings.erstAufgabe.on } : {}) };
}

/** Fehler der Briefkasten-Endpunkte. */
export type MailboxError = 'aus' | 'body' | 'invalid' | 'used' | 'full' | 'bound' | 'key' | 'none' | 'rate' | 'origin';

/**
 * Antworten von `POST /briefkasten/<Kennung>/<binden|einwerfen|abholen|loesen>`:
 * - binden: `{ ok, again? }` oder `bound`
 * - einwerfen: `{ ok, open, bound, again? }` (`bound`: ist schon ein Gerät verbunden?)
 * - abholen: `{ ok, codes }` oder `key`/`none`
 * - loesen: `{ ok }` oder `key`/`none`
 * - melden (App, Schlüssel): `{ bild?, figur?, dorf?: { mutscheln, proMinute } }` → `{ ok }` oder `key`/`none`
 * - lesen (Home Assistant, ohne Schlüssel): `{ ok, open, bild?, figur?, dorf?: { mutscheln, proMinute, stand } }` oder `none`
 * - lob (Home Assistant, unterschrieben): `{ lob: { id, text, stempel, mac } }` → `{ ok, again? }` oder `invalid`/`full`
 * - quittieren (App, Schlüssel): `{ lob?: [id, …], quests?: [id, …], bestaetigt?: [id, …] }` → `{ ok }`; `abholen` liefert zusätzlich `lob: [{ id, text, stempel, at }]`
 * - quest, bestaetigen, einstellung (Home Assistant, unterschrieben; Q3 #1655, `mailboxQuest.ts`): Quest von zu Hause, Bestätigung, Elternschalter
 * - melden kann zusätzlich `{ stand: [{ quest, n }] }` (nur Zähler); lesen liefert sie als `zaehler`
 */
export type MailboxReply =
  | {
      ok: true;
      again?: true;
      open?: number;
      bound?: boolean;
      codes?: string[];
      lob?: { id: string; text: string; stempel: string; at: number }[];
      bild?: string;
      figur?: string;
      dorf?: { brezeln: number; proMinute: number; stand: string };
      /** Quests von zu Hause (nur `abholen`): `{ id, vorlage, soll, titel, text, von, belohnung, koop }`. */
      quests?: MailboxQuestWire[];
      /** Bestätigte Quests (nur `abholen`): Kennungen. */
      bestaetigt?: string[];
      /** Einstellungen der Eltern (nur `abholen`, wenn gesetzt). */
      einstellungen?: { erstAufgabe?: boolean };
      /** Zähler der Quests von zu Hause (nur `lesen`): `{ quest, n }`. */
      zaehler?: MailboxStand[];
      /** Elternschalter, wie zuletzt gesetzt (nur `lesen`, wenn je gesetzt). */
      erstAufgabe?: boolean;
    }
  | { ok: false; error: MailboxError };

/** Ein Quest-Angebot in den Antworten und Anfragen (Schlüssel auf Deutsch wie beim Lob). */
export interface MailboxQuestWire {
  id: string;
  vorlage: string;
  soll: number;
  titel: string;
  text: string;
  von: string;
  belohnung: string;
  koop: boolean;
}

export const MAILBOX_ACTIONS = ['binden', 'einwerfen', 'abholen', 'loesen', 'melden', 'lesen', 'lob', 'quittieren', 'quest', 'bestaetigen', 'einstellung'] as const;
export type MailboxAction = (typeof MAILBOX_ACTIONS)[number];

/** Liest den Pfad `/briefkasten/<Kennung>/<Aktion>`; `null`, wenn er nicht passt. */
export function parseMailboxPath(pathname: string): { id: string; action: MailboxAction } | null {
  const match = /^\/briefkasten\/([0-9a-f]{32}|[0-9a-f]{40})\/([a-z]+)$/.exec(pathname);
  if (!match) return null;
  const action = match[2] as MailboxAction;
  return MAILBOX_ACTIONS.includes(action) ? { id: match[1]!, action } : null;
}
