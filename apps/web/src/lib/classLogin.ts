/*
 * Klassen-Login (#733, Plan `docs/spiele/pass-anmeldung.md`, Abschnitt 6): Das Gerät kennt die Klasse, das Kind tippt sein
 * Gesicht an und gibt seine vier Emoji ein – und bekommt den ganzen Pass. Die Leitung richtet das Schloss je Kind ein
 * (`setupChildLogin` in `classPasses.ts`); hier ist die Seite des Kindes.
 *
 * Das Schloss ist ein gewöhnliches PIN-Schloss (`/schloss/…`) unter dem Namen `klasse:<Code>:<Anmeldekennung>`: Der Server
 * zählt Fehlversuche je Kind: nach fünf heißt es warten, ab zehn immer länger (bis sieben Tage, SRV-A-3); sofort hilft die
 * Rettungskarte (Rettungscode) oder die Leitung mit „Neue Emoji“.
 */
import { PLAYER_EMOJIS, PLAYER_SALT, SyncError, fetchRemote, keysFromCode, open, openPassLock, parseCode, stretchSecret, type PlayerPass } from '@brett-und-blatt/ui/sync';
import { classData } from './classes';
import { classLockName } from './classPassesCore';
import { passBook } from './passes';
import { passServer, switchPass, syncPassEntry } from './playerPass';

export const LOGIN_EMOJIS = PLAYER_EMOJIS;

/** Klassen, die sich dieses Gerät merkt (Gerät, nicht Pass: Alle Kinder an einem Klassengerät sehen sie). */
const DEVICE_CLASSES_KEY = 'brett-und-blatt:geraet-klassen';
const MAX_DEVICE_CLASSES = 10;

export interface DeviceClass {
  code: string;
  name: string;
  at: number;
  /** Schule statt Klasse (#744): Das Gerät kennt dann alle Klassen der Schule. */
  school?: boolean;
}

export function loadDeviceClasses(): DeviceClass[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(DEVICE_CLASSES_KEY) ?? '[]') as unknown;
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      const v = (item ?? {}) as Record<string, unknown>;
      return typeof v.code === 'string' && v.code.length <= 40 && typeof v.name === 'string' ? [{ code: v.code, name: v.name.slice(0, 40), at: typeof v.at === 'number' ? v.at : 0, ...(v.school === true ? { school: true } : {}) }] : [];
    });
  } catch {
    return [];
  }
}

export function rememberDeviceClass(code: string, name: string, school = false): void {
  const list = [{ code, name, at: Date.now(), ...(school ? { school: true } : {}) }, ...loadDeviceClasses().filter((item) => item.code !== code)].slice(0, MAX_DEVICE_CLASSES);
  try {
    window.localStorage.setItem(DEVICE_CLASSES_KEY, JSON.stringify(list));
  } catch {
    // ohne Speicher gilt die Klasse nur bis zum Neuladen
  }
}

export function forgetDeviceClass(code: string): void {
  try {
    window.localStorage.setItem(DEVICE_CLASSES_KEY, JSON.stringify(loadDeviceClasses().filter((item) => item.code !== code)));
  } catch {
    // ignorieren
  }
}

/** Adresse für Klassengeräte und Karten: öffnet die Gesichterliste. */
export function classLoginLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/anmelden/${encodeURIComponent(code)}`;
}

export interface LoginFace {
  login: string;
  name: string;
  avatar: string;
}

/** Gesichterliste der Klasse; `null`, wenn es die Klasse nicht gibt oder der Server nicht antwortet. */
export async function loadLoginFaces(code: string): Promise<{ name: string; members: LoginFace[] } | null> {
  const data = await classData<{ name?: string; members?: LoginFace[] }>(code, 'loginList');
  if (!data || typeof data.name !== 'string' || !Array.isArray(data.members)) return null;
  return { name: data.name, members: data.members.filter((m) => typeof m.login === 'string' && typeof m.name === 'string') };
}

/** Öffnet den Pass eines Kindes mit seinen vier Emoji. Wirft `SyncError` mit verständlicher Meldung (falsch, warten, gesperrt). */
export async function openClassLogin(code: string, login: string, emoji: string): Promise<PlayerPass> {
  const name = classLockName(code, login);
  const { pass } = await openPassLock(passServer, name, await stretchSecret(name, emoji));
  return pass;
}

/** Was aus einem geöffneten Ausweis auf das Gerät kommt; der Rest folgt über den Passschlüssel beim Abgleich. */
export function passData(pass: PlayerPass): Record<string, string> {
  return {
    'brett-und-blatt:profil': JSON.stringify({ name: pass.name, avatar: pass.avatar }),
    'brett-und-blatt:geraet': JSON.stringify(pass.token),
    ...(pass.code ? { 'brett-und-blatt:spielercode': JSON.stringify(pass.code) } : {}),
    ...(pass.passKey ? { 'brett-und-blatt:passschluessel': JSON.stringify(pass.passKey) } : {}),
    // Nach der ersten Anmeldung auf diesem Gerät: Schulkonto verknüpfen anbieten (#731).
    'brett-und-blatt:konto-angebot': JSON.stringify({ state: 'offen' }),
  };
}

/**
 * Legt den geöffneten Pass auf dieses Gerät (oder findet ihn wieder) und wechselt hinein. Die Seite lädt danach neu.
 * `false`: Auf dem Gerät ist kein Platz für weitere Pässe.
 */
export function adoptClassPass(pass: PlayerPass, extra: Record<string, string> = {}): boolean {
  // Der bisherige Pass dieses Geräts bekommt zuerst seinen Eintrag, sonst gälte das Gerät als leer und er wiche dem neuen.
  syncPassEntry();
  const result = passBook.importPass({ entry: { name: pass.name, avatar: pass.avatar, hasCode: true }, data: { ...passData(pass), ...extra } });
  if (!result) return false;
  if (!result.activated && passBook.activeId() !== result.id) {
    // `switchPass` lädt die Seite neu.
    switchPass(result.id);
    return true;
  }
  window.location.hash = '#/';
  window.location.reload();
  return true;
}

/** Adresse für den QR-Code einer Rettungs- bzw. Klassenkarte (#734): öffnet den ganzen Pass auf dem Gerät, das ihn scannt. */
export function rescueLink(syncCode: string): string {
  return `${window.location.origin}${window.location.pathname}#/rettung/${encodeURIComponent(syncCode)}`;
}

export class NoRescuePassError extends SyncError {}

/** Öffnet den Ausweis hinter einem Rettungscode, ohne ihn schon auf das Gerät zu legen. */
export async function openRescue(input: string): Promise<{ code: string; pass: PlayerPass }> {
  const code = parseCode(input);
  if (!code) throw new SyncError('Das ist kein Rettungscode.');
  const keys = await keysFromCode(code, PLAYER_SALT);
  const remote = await fetchRemote(passServer, keys.id);
  if (!remote) throw new NoRescuePassError('Zu diesem Rettungscode gibt es keinen Pass.');
  let value: unknown;
  try {
    value = await open(keys, remote.data);
  } catch {
    throw new SyncError('Die Rettungskarte ließ sich nicht öffnen.');
  }
  const player = (value as { player?: Partial<PlayerPass> } | null)?.player;
  if (!player || typeof player.token !== 'string' || player.token.length < 32) throw new SyncError('Die Rettungskarte ließ sich nicht öffnen.');
  const pass: PlayerPass = { token: player.token, name: typeof player.name === 'string' ? player.name : '', avatar: typeof player.avatar === 'string' ? player.avatar : '', code: typeof player.code === 'string' ? player.code : null, ...(typeof player.passKey === 'string' ? { passKey: player.passKey } : {}) };
  return { code, pass };
}

/** Legt einen mit der Rettungskarte geöffneten Pass auf das Gerät, samt Verbindung zur Sicherung (neuer Pass, nichts wird überschrieben). */
export function adoptRescuedPass(code: string, pass: PlayerPass): boolean {
  return adoptClassPass(pass, { 'brett-und-blatt:farbensortierer:sicherung': JSON.stringify({ code, lastSync: 0, passkeys: [] }) });
}

/** „Lehrkraft fragen“ (#735): meldet der Klasse, dass dieses Gerät den Pass des Kindes über den Kopplungsvorgang empfangen möchte. */
export async function askTeacher(code: string, login: string, pairing: string): Promise<void> {
  const reply = await classData<{ ok?: boolean; error?: string }>(code, 'askLogin', { login, pairing });
  if (!reply?.ok) throw new SyncError('Die Lehrkraft ließ sich gerade nicht fragen. Bitte noch einmal versuchen.');
}

/** Klassen einer Schule für Schulgeräte (#744); `null`, wenn es die Schule nicht gibt oder der Server nicht antwortet. */
export async function loadSchoolClasses(org: string): Promise<{ name: string; classes: { code: string; name: string }[] } | null> {
  const server = passServer();
  if (!server) return null;
  try {
    const response = await fetch(`${server}/org/${encodeURIComponent(org)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'classList' }) });
    if (!response.ok) return null;
    const data = (await response.json()) as { name?: unknown; classes?: unknown };
    if (typeof data.name !== 'string' || !Array.isArray(data.classes)) return null;
    return { name: data.name, classes: data.classes.filter((c): c is { code: string; name: string } => typeof c?.code === 'string' && typeof c?.name === 'string') };
  } catch {
    return null;
  }
}
