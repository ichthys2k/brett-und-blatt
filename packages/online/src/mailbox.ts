import { parseRedeemCode, type RedeemCode } from './redeem';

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

/** Fehler der Briefkasten-Endpunkte. */
export type MailboxError = 'aus' | 'body' | 'invalid' | 'used' | 'full' | 'bound' | 'key' | 'none' | 'rate' | 'origin';

/**
 * Antworten von `POST /briefkasten/<Kennung>/<binden|einwerfen|abholen|loesen>`:
 * - binden: `{ ok, again? }` oder `bound`
 * - einwerfen: `{ ok, open, bound, again? }` (`bound`: ist schon ein Gerät verbunden?)
 * - abholen: `{ ok, codes }` oder `key`/`none`
 * - loesen: `{ ok }` oder `key`/`none`
 */
export type MailboxReply = { ok: true; again?: true; open?: number; bound?: boolean; codes?: string[] } | { ok: false; error: MailboxError };

export const MAILBOX_ACTIONS = ['binden', 'einwerfen', 'abholen', 'loesen'] as const;
export type MailboxAction = (typeof MAILBOX_ACTIONS)[number];

/** Liest den Pfad `/briefkasten/<Kennung>/<Aktion>`; `null`, wenn er nicht passt. */
export function parseMailboxPath(pathname: string): { id: string; action: MailboxAction } | null {
  const match = /^\/briefkasten\/([0-9a-f]{32}|[0-9a-f]{40})\/([a-z]+)$/.exec(pathname);
  if (!match) return null;
  const action = match[2] as MailboxAction;
  return MAILBOX_ACTIONS.includes(action) ? { id: match[1]!, action } : null;
}
