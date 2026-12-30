import { open, seal } from './crypto';
import { call, hasPassLock, contentKeys, lockId, recoveryProof, stretchSecret, type LockSecrets, lockMessage } from './lock';
import { sanitizeKeyring, type BlockKeyring } from './pass';
import { PLAYER_EMOJIS } from './player';
import { SyncError } from './vault';

/**
 * Anmeldung mit **Spielname und vier Bildern**: der leichte Weg auf ein neues Gerät. Er ist ein Schloss wie beim
 * Spielerausweis (`lock.ts`), sein Inhalt aber enthält **nicht** den Passschlüssel, sondern nur Kennung, Name, Bild und die
 * Schlüssel der Blöcke zum Spielen (`PLAY_BLOCK_NAMES`). Alles Übrige braucht weiter die Rettungskarte.
 */

/** 36 Bilder: die 16 bekannten und 20 weitere. Vier daraus ergeben 1 679 616 Möglichkeiten. */
export const LOGIN_PICTURES: readonly string[] = [
  ...PLAYER_EMOJIS,
  '🐼', '🦁', '🐘', '🦒', '🐙', '🐝', '🦋', '🐌', '🐳', '🦉',
  '🍄', '🐟', '🍀', '🌙', '🔥', '⚽', '🎲', '🚲', '🏠', '👑',
];
export const LOGIN_PICTURE_COUNT = 4;

export const PLAY_NAME_MIN = 3;
export const PLAY_NAME_MAX = 20;

/** Vergleichsform eines Spielnamens („Mia#27“ = „mia27“) oder null, wenn er nicht geht. */
export function normalizePlayName(input: string): string | null {
  const name = input.normalize('NFKC').toLocaleLowerCase('de-DE').replace(/[\s_.#-]/g, '');
  const length = Array.from(name).length;
  return length >= PLAY_NAME_MIN && length <= PLAY_NAME_MAX && /^[\p{L}\p{N}]+$/u.test(name) ? name : null;
}

export function randomPictures(): string {
  // 252 ist das größte Vielfache von 36 im Byte: höhere Werte verwerfen, damit alle Bilder gleich häufig sind.
  const out: string[] = [];
  while (out.length < LOGIN_PICTURE_COUNT) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b! < 252) out.push(LOGIN_PICTURES[b! % LOGIN_PICTURES.length]!);
  }
  return out.join('');
}

export interface PlayPass {
  token: string;
  name: string;
  avatar: string;
  keys: BlockKeyring;
}

/** Was das Gerät behält, um sich als bekannt auszuweisen und das Schloss nachzuführen. */
export interface PlayLogin {
  playName: string;
  secrets: LockSecrets;
  /** Geräte-Geheimnis des Servers. */
  device?: string;
  /** Nummer der Anmeldung; ändert sie sich, meldet sich das Gerät ab (`checkPlayLogin`). */
  gen?: string;
}

type Server = () => string | null;

const lockName = (playName: string) => `spielname:${playName}`;

/** Vorschlag aus dem Namen im Pass und zwei Ziffern („Mia#27“); leer, wenn aus dem Namen keiner wird. */
export function suggestPlayName(profileName: string, random = Math.random()): string {
  const base = profileName.replace(/[^\p{L}\p{N} ]/gu, '').replace(/[\p{N} ]+$/u, '').trim().slice(0, 18).trim();
  const name = `${base}#${10 + Math.floor(random * 90)}`;
  return base && normalizePlayName(name) ? name : '';
}

export function playSecrets(playName: string, pictures: string): Promise<LockSecrets> {
  return stretchSecret(lockName(playName), pictures);
}

export function sanitizePlayPass(value: unknown): PlayPass | null {
  const { token, name, avatar, keys } = (value ?? {}) as Record<string, unknown>;
  const ring = sanitizeKeyring(keys);
  if (typeof token !== 'string' || !/^[\w-]{32,100}$/.test(token) || !ring) return null;
  return { token, name: typeof name === 'string' ? name.slice(0, 40) : '', avatar: typeof avatar === 'string' ? avatar.slice(0, 20) : '', keys: ring };
}

const sealPlay = async (secrets: LockSecrets, share: string, pass: PlayPass) => seal(await contentKeys(secrets, share), { v: 1, spiel: pass });

/** Legt die Anmeldung an. Wirft `LockTakenError`, wenn es den Spielnamen schon gibt. */
export async function createPlayLogin(serverUrl: Server, playName: string, secrets: LockSecrets, syncCode: string, pass: PlayPass): Promise<void> {
  const id = await lockId(lockName(playName));
  const made = await call(serverUrl, id, 'anlegen', { auth: secrets.auth, recovery: await recoveryProof(syncCode), profile: 'name' });
  await call(serverUrl, id, 'speichern', { auth: secrets.auth, data: await sealPlay(secrets, String(made.share), pass), rev: 0 });
}

/** Die Meldungen des Schlosses in den Worten der Spielnamen-Anmeldung. */
function playError(error: unknown): unknown {
  if (!(error instanceof SyncError)) return error;
  if (error.message === lockMessage(404, {})) return new SyncError('Diesen Spielnamen gibt es nicht. Prüf die Schreibweise.');
  if (/Nächster Versuch|Zu viele Fehlversuche\./.test(error.message)) return new SyncError(`${error.message} Mit deiner Rettungskarte bist du sofort wieder drin.`);
  return error;
}

/** Meldet an. `device`: Geräte-Geheimnis von früher; die Antwort nennt das gültige. */
export async function openPlayLogin(serverUrl: Server, playName: string, secrets: LockSecrets, device?: string): Promise<{ pass: PlayPass; login: PlayLogin; missed: number }> {
  const opened = await call(serverUrl, await lockId(lockName(playName)), 'oeffnen', { auth: secrets.auth, ...(device ? { device } : {}) }).catch((error: unknown) => {
    throw playError(error);
  });
  let pass: PlayPass | null = null;
  try {
    const value = (await open(await contentKeys(secrets, String(opened.share)), String(opened.data))) as { spiel?: unknown };
    pass = sanitizePlayPass(value?.spiel);
  } catch {
    // fällt durch
  }
  if (!pass) throw new SyncError('Die Anmeldung lässt sich nicht öffnen.');
  const fresh = typeof opened.device === 'string' ? opened.device : device;
  const gen = typeof opened.gen === 'string' ? opened.gen : undefined;
  return { pass, login: { playName, secrets, ...(fresh ? { device: fresh } : {}), ...(gen ? { gen } : {}) }, missed: typeof opened.missed === 'number' ? opened.missed : 0 };
}

/** Schreibt Name, Bild und Schlüssel neu (auf dem Gerät mit dem ganzen Pass). */
export async function savePlayLogin(serverUrl: Server, login: PlayLogin, pass: PlayPass): Promise<void> {
  const id = await lockId(lockName(login.playName));
  const proof = { auth: login.secrets.auth, ...(login.device ? { device: login.device } : {}) };
  const opened = await call(serverUrl, id, 'oeffnen', proof);
  await call(serverUrl, id, 'speichern', { ...proof, data: await sealPlay(login.secrets, String(opened.share), pass), rev: Number(opened.rev) });
}

/** Gibt es zu diesem Spielnamen eine Anmeldung? */
export const hasPlayLogin = (serverUrl: Server, playName: string): Promise<boolean> => hasPassLock(serverUrl, lockName(playName));

/**
 * Gilt die Anmeldung dieses Geräts noch? Nur eine klare Antwort des Servers zählt als `revoked` (abgeschaltet oder neue
 * Bilder); ohne Netz, bei Fehlern oder ohne Nummer ist es `unknown`. Ohne Geheimnis und ohne Fehlversuch.
 */
export async function checkPlayLogin(serverUrl: Server, login: PlayLogin): Promise<'valid' | 'revoked' | 'unknown'> {
  const server = serverUrl();
  if (!server || !login.gen) return 'unknown';
  try {
    const res = await fetch(`${server}/schloss/${await lockId(lockName(login.playName))}?gen=${encodeURIComponent(login.gen)}`, { cache: 'no-store' });
    if (!res.ok) return 'unknown';
    const { exists, gen } = (await res.json()) as { exists?: unknown; gen?: unknown };
    if (exists === false) return 'revoked';
    if (exists !== true || typeof gen !== 'string') return 'unknown';
    return gen === login.gen ? 'valid' : 'revoked';
  } catch {
    return 'unknown';
  }
}

/** Entfernt die Anmeldung mit der Rettungskarte; der Spielname wird wieder frei. */
export async function removePlayLogin(serverUrl: Server, playName: string, syncCode: string): Promise<void> {
  await call(serverUrl, await lockId(lockName(playName)), 'loeschen', { recovery: await recoveryProof(syncCode) });
}
