/**
 * Schloss des Spielerausweises (Vorhaben #135, Schritt #138) – Logik ohne Anbieterbindung.
 *
 * Ein Spielercode aus vier Emoji hat nur 65 536 Möglichkeiten. Darum öffnet er den Pass nicht allein:
 * Der Browser rechnet aus Spielercode und **PIN oder Passwort** mit PBKDF2 zwei Werte, `auth` (der Beweis)
 * und `wrap` (der Schlüssel). Der Server kennt `wrap` nie. Er speichert nur
 *
 * - `HMAC(Pfeffer, auth)` – wer den Speicher kopiert, kann damit nichts durchprobieren, denn der Pfeffer liegt
 *   als Geheimnis (`PASS_PEPPER`) nur im Worker, nicht im Speicher;
 * - einen **Serveranteil** (zufällig, mit dem Pfeffer verschlüsselt), der erst bei richtigem `auth` herausgegeben wird.
 *   Der Inhalt ist im Browser mit `HKDF(wrap ‖ Serveranteil)` verschlüsselt: Ohne Server ist er nicht zu öffnen,
 *   ohne PIN auch nicht;
 * - einen **Fehlversuchszähler je Ausweis**: ab 5 Fehlern wachsende Wartezeit, ab 10 verdoppelt sie sich mit jedem
 *   Fehler bis höchstens 7 Tage (`waitAfterFails`). Dauerhaft sperrt das Schloss nie (sonst könnte jeder, der einen
 *   Spielercode kennt, den Ausweis bis zur Notfallkarte zusperren, SRV-A-3); die **Notfallkarte** (der Sicherungscode)
 *   setzt es sofort zurück.
 *
 * Die Notfallkarte beweist sich mit `recovery`, einem aus dem Sicherungscode abgeleiteten Wert; der Server
 * speichert auch davon nur den HMAC.
 */

/** Kennung eines Schlosses: 128 Bit als Hexadezimalzahl. */
export const LOCK_ID_PATTERN = /^[0-9a-f]{32}$/;
/** Beweis- und Notfallwerte: 32 Byte als Base64url. */
export const LOCK_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/** Höchstgröße des Inhalts (Base64), wie bei Sicherungen. */
export const LOCK_MAX_BYTES = 64 * 1024;
/** Unbenutzte Schlösser werden nach rund 13 Monaten gelöscht. */
export const LOCK_TTL_MS = 400 * 24 * 60 * 60 * 1000;
/** Ein Schloss, in das noch nie etwas geschrieben wurde, verfällt nach einem Tag. */
export const LOCK_EMPTY_TTL_MS = 24 * 60 * 60 * 1000;

/** Ab wann ein Schloss gelöscht werden darf. */
export const lockExpiresAt = (record: { data: string; at: number }): number => record.at + (record.data === '' ? LOCK_EMPTY_TTL_MS : LOCK_TTL_MS);
/** Ab so vielen Fehlern in Folge beginnt die Wartezeit. */
export const LOCK_FREE_TRIES = 5;
/** Ab so vielen Fehlern in Folge verdoppelt sich die Wartezeit mit jedem weiteren Fehler (bis `LOCK_MAX_WAIT_MS`). */
export const LOCK_MAX_FAILS = 10;
/** Wartezeit nach dem 5., 6., 7., 8. und 9. Fehler (ms): 1, 5, 15, 60, 60 Minuten. */
export const LOCK_WAITS_MS = [1, 5, 15, 60, 60].map((minutes) => minutes * 60 * 1000);
/** Längste Wartezeit (ms): 7 Tage, erreicht mit dem 18. Fehler in Folge. */
export const LOCK_MAX_WAIT_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * So lange (ms) nach dem letzten Fehler merkt sich das Schloss einen Angriff (ab `LOCK_MAX_FAILS` Fehlern): Öffnet der
 * Besitzer in dieser Zeit richtig, fällt der Zähler nur auf `LOCK_MAX_FAILS - 1` statt auf 0. Sonst bekäme ein Angreifer
 * nach jedem Öffnen des Besitzers wieder zehn schnelle Versuche.
 */
export const LOCK_MEMORY_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Anmeldung mit Spielname und vier Bildern (`profile: 'name'`): vier Bilder aus 36 (36⁴ = 1 679 616 Möglichkeiten). Sie öffnet
 * nur den Spielstand, darum sind die Wartezeiten kurz: zehn freie Versuche, dann 1, 5 und höchstens 15 Minuten. Ein Gerät, das
 * sich schon einmal richtig angemeldet hat, bekommt ein eigenes Geräte-Geheimnis und zählt für sich: Fremde Fehlversuche
 * sperren es nicht aus. Rechnung für den ungünstigsten Fall (ein Konto wird gezielt und ohne Pause beraten): etwa 96 Versuche
 * am Tag, in einem Jahr rund 2 % Trefferchance.
 */
export const NAME_FREE_TRIES = 10;
export const NAME_MAX_WAIT_MS = 15 * 60 * 1000;
/** Ab hier wartet auch ein bekanntes Gerät, und zwar immer genau eine Minute. */
export const DEVICE_WAIT_MS = 60 * 1000;
export const LOCK_MAX_DEVICES = 10;

export function nameWaitAfterFails(fails: number): number {
  if (fails < NAME_FREE_TRIES) return 0;
  return [1, 5][fails - NAME_FREE_TRIES] !== undefined ? [1, 5][fails - NAME_FREE_TRIES]! * 60 * 1000 : NAME_MAX_WAIT_MS;
}

export interface LockDevice {
  /** HMAC(Pfeffer, Geräte-Geheimnis). */
  mac: string;
  fails: number;
  until: number;
  at: number;
}

export interface LockRecord {
  /** Nur bei der Anmeldung mit Spielname: eigene Wartezeiten und bekannte Geräte. */
  profile?: 'name';
  devices?: LockDevice[];
  /** Fehlversuche von anderen Geräten seit dem letzten richtigen Öffnen; die richtige Person erfährt die Zahl. */
  missed?: number;
  /** Nur bei Spielnamen: wechselt mit jeder neuen Anmeldung (`newGen`). */
  gen?: string;
  /** HMAC(Pfeffer, auth), Base64url. */
  authMac: string;
  /** HMAC(Pfeffer, recovery), Base64url. */
  recoveryMac: string;
  /** Serveranteil, mit dem Pfeffer verschlüsselt (Base64). */
  shareEnc: string;
  /** Im Browser verschlüsselter Inhalt (Base64). */
  data: string;
  rev: number;
  /** Fehlversuche in Folge. */
  fails: number;
  /** Bis wann (ms) nicht geöffnet werden darf. */
  until: number;
  /** Letzter Zugriff (ms), für das Löschen. */
  at: number;
}

export type LockResult<T = object> =
  | ({ status: 200 } & T)
  | { status: 400; error: string }
  /** `left`: Versuche, bevor die Wartezeit sich verdoppelt; `waitMs`: Wartezeit bis zum nächsten Versuch (nur wenn > 0). */
  | { status: 401; fails: number; left: number; waitMs?: number; free?: number }
  /** Wartezeit läuft (`waitMs`). `locked` ist seit SRV-A-3 immer `false` (bleibt für ältere Clients). */
  | { status: 423; waitMs: number; locked: boolean }
  | { status: 409; current: { data: string; rev: number } | null }
  | { status: 503; error: 'pepper' };

const enc = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
}
function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(pepper: string, purpose: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${purpose}\n${value}`))));
}

async function pepperKey(pepper: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`brett-und-blatt/schloss-anteil/v1\n${pepper}`));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function sealShare(pepper: string, share: Uint8Array): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pepperKey(pepper), share as BufferSource));
  const out = new Uint8Array(12 + cipher.length);
  out.set(iv);
  out.set(cipher, 12);
  return toBase64(out);
}

async function openShare(pepper: string, sealed: string): Promise<string> {
  const bytes = fromBase64(sealed);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await pepperKey(pepper), bytes.slice(12));
  return toBase64Url(new Uint8Array(plain));
}

/** Vergleich in gleichbleibender Zeit. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const validSecret = (value: unknown): value is string => typeof value === 'string' && LOCK_SECRET_PATTERN.test(value);
const validData = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= LOCK_MAX_BYTES && /^[A-Za-z0-9+/=]+$/.test(value);

/**
 * Wartezeit nach dem n-ten Fehler in Folge (0 = keine): 1, 5, 15, 60, 60 Minuten, ab dem 10. Fehler 1 h · 2^(n−10),
 * höchstens 7 Tage.
 *
 * Rechnung für das schwächste Schloss, den Klassen-Login mit vier Emoji (16⁴ = 65 536 Möglichkeiten): Ein Angreifer hat
 * die ersten 10 Versuche nach gut 2 h, die nächsten 8 nach weiteren rund 11 Tagen, danach einen je Woche – in drei Monaten
 * etwa 30 Versuche (0,05 %), in einem Jahr etwa 70 (0,1 %). Öffnet der Besitzer täglich, kommen dank `LOCK_MEMORY_MS` je
 * Tag nur etwa 5 Versuche hinzu (drei Monate: rund 0,5 %, ein Jahr Schultage: gut 1 %). PINs aus sechs Zeichen (10⁶ bzw. 16⁶) liegen um
 * den Faktor 15 bzw. 256 darunter.
 */
export function waitAfterFails(fails: number): number {
  if (fails < LOCK_FREE_TRIES) return 0;
  if (fails < LOCK_MAX_FAILS) return LOCK_WAITS_MS[fails - LOCK_FREE_TRIES]!;
  return Math.min(LOCK_MAX_WAIT_MS, 60 * 60 * 1000 * 2 ** Math.min(fails - LOCK_MAX_FAILS, 30));
}

/**
 * Zähler nach richtigem Beweis: 0, außer das Schloss hatte mindestens `LOCK_MAX_FAILS` Fehler und der letzte liegt
 * weniger als `LOCK_MEMORY_MS` zurück. Der Zeitpunkt des letzten Fehlers ist `until − waitAfterFails(fails)`; Schlösser
 * aus der Zeit der Dauersperre (`until` 0) kennen ihn nicht und fallen auf 0.
 */
function failsAfterSuccess(record: { fails: number; until: number }, now: number): number {
  if (record.fails < LOCK_MAX_FAILS || record.until === 0) return 0;
  const lastFail = record.until - waitAfterFails(record.fails);
  return now - lastFail < LOCK_MEMORY_MS ? LOCK_MAX_FAILS - 1 : 0;
}

/** Neues Schloss. `body`: `{ auth, recovery }`. Antwort enthält den Serveranteil, damit der Browser den Inhalt verschlüsseln kann. */
/** Zufallsnummer einer Spielnamen-Anmeldung; angemeldete Geräte erkennen daran, ob sie noch gilt. Kein Geheimnis. */
const newGen = () => toBase64Url(crypto.getRandomValues(new Uint8Array(9)));

export async function createLock(body: unknown, pepper: string | undefined, now: number): Promise<LockResult<{ record: LockRecord; share: string }>> {
  if (!pepper) return { status: 503, error: 'pepper' };
  const { auth, recovery, profile } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (!validSecret(auth) || !validSecret(recovery)) return { status: 400, error: 'secret' };
  const share = crypto.getRandomValues(new Uint8Array(32));
  const record: LockRecord = {
    ...(profile === 'name' ? { profile: 'name' as const, devices: [], gen: newGen() } : {}),
    authMac: await hmac(pepper, 'auth', auth),
    recoveryMac: await hmac(pepper, 'recovery', recovery),
    shareEnc: await sealShare(pepper, share),
    data: '',
    rev: 0,
    fails: 0,
    until: 0,
    at: now,
  };
  return { status: 200, record, share: toBase64Url(share) };
}

/** Prüft `auth` gegen das Schloss und zählt Fehler. Liefert den neuen Datensatz (immer zu speichern) und das Ergebnis. */
async function check(record: LockRecord, auth: unknown, pepper: string, now: number, device?: unknown): Promise<{ record: LockRecord; ok: boolean; result?: LockResult }> {
  if (record.profile === 'name') return checkName(record, auth, pepper, now, device);
  // Keine Dauersperre mehr (SRV-A-3): Es zählt nur die Wartezeit, auch für Schlösser, die früher gesperrt wurden.
  if (now < record.until) return { record, ok: false, result: { status: 423, waitMs: record.until - now, locked: false } };
  if (!validSecret(auth)) return { record, ok: false, result: { status: 400, error: 'secret' } };
  if (same(await hmac(pepper, 'auth', auth), record.authMac)) return { record: { ...record, fails: failsAfterSuccess(record, now), until: 0, at: now }, ok: true };
  const fails = record.fails + 1;
  const wait = waitAfterFails(fails);
  const next = { ...record, fails, until: now + wait, at: now };
  return { record: next, ok: false, result: { status: 401, fails, left: Math.max(0, LOCK_MAX_FAILS - fails), ...(wait > 0 ? { waitMs: wait } : {}) } };
}

/** Wie `check`, für die Anmeldung mit Spielname: bekannte Geräte zählen für sich, fremde teilen sich den Zähler des Schlosses. */
async function checkName(record: LockRecord, auth: unknown, pepper: string, now: number, device: unknown): Promise<{ record: LockRecord; ok: boolean; result?: LockResult }> {
  const mac = validSecret(device) ? await hmac(pepper, 'device', device) : null;
  const known = mac ? record.devices?.find((d) => same(d.mac, mac)) : undefined;
  // Nach einer Woche ohne fremden Fehler beginnt das Zählen für neue Geräte von vorn.
  const stale = record.fails > 0 && now - (record.until - nameWaitAfterFails(record.fails)) > LOCK_MEMORY_MS;
  const fails = known ? known.fails : stale ? 0 : record.fails;
  const until = known ? known.until : record.until;
  if (now < until) return { record, ok: false, result: { status: 423, waitMs: until - now, locked: false } };
  if (!validSecret(auth)) return { record, ok: false, result: { status: 400, error: 'secret' } };
  const update = (nextFails: number, nextUntil: number): LockRecord =>
    known
      ? { ...record, devices: record.devices!.map((d) => (d === known ? { ...d, fails: nextFails, until: nextUntil, at: now } : d)), at: now }
      : { ...record, fails: nextFails, until: nextUntil, at: now };
  if (same(await hmac(pepper, 'auth', auth), record.authMac)) return { record: update(0, known ? 0 : now), ok: true };
  const nextFails = fails + 1;
  const wait = known ? (nextFails >= NAME_FREE_TRIES ? DEVICE_WAIT_MS : 0) : nameWaitAfterFails(nextFails);
  return {
    record: { ...update(nextFails, now + wait), ...(known ? {} : { missed: (record.missed ?? 0) + 1 }) },
    ok: false,
    result: { status: 401, fails: nextFails, left: Math.max(0, NAME_FREE_TRIES - nextFails), free: NAME_FREE_TRIES, ...(wait > 0 ? { waitMs: wait } : {}) },
  };
}

export interface LockOutcome<T = object> {
  /** Neuer Datensatz oder null (nichts ändern). */
  record: LockRecord | null;
  result: LockResult<T>;
}

/** Öffnen: bei richtigem `auth` kommen Serveranteil, Inhalt und `rev` heraus. */
export async function openLock(record: LockRecord, body: unknown, pepper: string | undefined, now: number): Promise<LockOutcome<{ share: string; data: string; rev: number; device?: string; missed?: number; gen?: string }>> {
  if (!pepper) return { record: null, result: { status: 503, error: 'pepper' } };
  const { auth, device } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const checked = await check(record, auth, pepper, now, device);
  if (!checked.ok) return { record: checked.record, result: checked.result as LockResult<{ share: string; data: string; rev: number }> };
  const share = await openShare(pepper, record.shareEnc);
  const missed = record.profile === 'name' ? (record.missed ?? 0) : 0;
  const opened = { status: 200 as const, share, data: record.data, rev: record.rev, ...(missed > 0 ? { missed } : {}), ...(record.gen ? { gen: record.gen } : {}) };
  if (record.profile !== 'name') return { record: checked.record, result: opened };
  checked.record = { ...checked.record, missed: 0 };
  // Ein neues Gerät bekommt sein Geheimnis erst jetzt, nach dem richtigen Beweis; das älteste fällt heraus.
  const mac = validSecret(device) ? await hmac(pepper, 'device', device) : null;
  if (mac && checked.record.devices?.some((d) => same(d.mac, mac))) return { record: checked.record, result: opened };
  const fresh = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const devices = [...(checked.record.devices ?? []), { mac: await hmac(pepper, 'device', fresh), fails: 0, until: 0, at: now }]
    .sort((x, y) => y.at - x.at)
    .slice(0, LOCK_MAX_DEVICES);
  return { record: { ...checked.record, devices }, result: { ...opened, device: fresh } };
}

/** Inhalt schreiben (nach richtigem `auth`), mit Nummer gegen gleichzeitiges Überschreiben. */
export async function saveLock(record: LockRecord, body: unknown, pepper: string | undefined, now: number): Promise<LockOutcome<{ rev: number }>> {
  if (!pepper) return { record: null, result: { status: 503, error: 'pepper' } };
  const { auth, data, rev, device } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const checked = await check(record, auth, pepper, now, device);
  if (!checked.ok) return { record: checked.record, result: checked.result as LockResult<{ rev: number }> };
  if (!validData(data) || typeof rev !== 'number' || !Number.isInteger(rev) || rev < 0) return { record: checked.record, result: { status: 400, error: 'data' } };
  if (rev !== record.rev) return { record: checked.record, result: { status: 409, current: { data: record.data, rev: record.rev } } };
  return { record: { ...checked.record, data, rev: rev + 1 }, result: { status: 200, rev: rev + 1 } };
}

/** PIN oder Passwort ändern: `auth` bestätigt das Alte, `newAuth` ersetzt es; der Browser schickt den neu verschlüsselten Inhalt mit. */
export async function changeLock(record: LockRecord, body: unknown, pepper: string | undefined, now: number): Promise<LockOutcome<{ rev: number }>> {
  if (!pepper) return { record: null, result: { status: 503, error: 'pepper' } };
  const { auth, newAuth, data } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const checked = await check(record, auth, pepper, now);
  if (!checked.ok) return { record: checked.record, result: checked.result as LockResult<{ rev: number }> };
  if (!validSecret(newAuth) || !validData(data)) return { record: checked.record, result: { status: 400, error: 'data' } };
  return { record: { ...checked.record, authMac: await hmac(pepper, 'auth', newAuth), data, rev: record.rev + 1 }, result: { status: 200, rev: record.rev + 1 } };
}

/**
 * Zurücksetzen mit der Notfallkarte: `recovery` beweist den Sicherungscode, `newAuth` und `data` ersetzen PIN und Inhalt,
 * Zähler und Wartezeit werden gelöscht. Der Serveranteil bleibt; der Browser holt ihn mit der Antwort.
 */
export async function resetLock(record: LockRecord, body: unknown, pepper: string | undefined, now: number): Promise<LockOutcome<{ share: string; rev: number }>> {
  if (!pepper) return { record: null, result: { status: 503, error: 'pepper' } };
  const { recovery, newAuth, data } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (!validSecret(recovery) || !validSecret(newAuth) || !validData(data)) return { record: null, result: { status: 400, error: 'secret' } };
  if (!same(await hmac(pepper, 'recovery', recovery), record.recoveryMac)) {
    // Die Notfallkarte ist lang und zufällig; Durchprobieren begrenzt der Absender-Zähler im Server.
    return { record: null, result: { status: 401, fails: record.fails, left: Math.max(0, LOCK_MAX_FAILS - record.fails) } };
  }
  const next: LockRecord = { ...record, authMac: await hmac(pepper, 'auth', newAuth), data, rev: record.rev + 1, fails: 0, until: 0, at: now, ...(record.profile === 'name' ? { devices: [], gen: newGen() } : {}) };
  return { record: next, result: { status: 200, share: await openShare(pepper, record.shareEnc), rev: next.rev } };
}

/** Schloss löschen (etwa wenn der Spielercode erneuert wird); nur mit `auth` oder `recovery`. */
export async function mayRemoveLock(record: LockRecord, body: unknown, pepper: string | undefined, now: number): Promise<LockOutcome> {
  if (!pepper) return { record: null, result: { status: 503, error: 'pepper' } };
  const { auth, recovery } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (validSecret(recovery) && same(await hmac(pepper, 'recovery', recovery), record.recoveryMac)) return { record: null, result: { status: 200 } };
  const checked = await check(record, auth, pepper, now);
  return { record: checked.record, result: checked.ok ? { status: 200 } : checked.result! };
}

export { validData as isValidLockData };
/** Bausteine für das Konto-Schloss (`account.ts`): gleicher Pfeffer, gleiche Verschlüsselung des Serveranteils. */
export { hmac as lockHmac, openShare as lockOpenShare, sealShare as lockSealShare, same as lockSame, toBase64Url as lockToBase64Url, validSecret as isValidLockSecret };
