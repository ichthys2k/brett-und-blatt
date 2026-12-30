import {
  checkPlayLogin,
  createPlayLogin,
  createSync,
  currentSyncCode,
  hasPlayLogin,
  LockTakenError,
  normalizePlayName,
  openPlayLogin,
  parsePassKey,
  playKeyring,
  playSecrets,
  removePlayLogin,
  savePlayLogin,
  syncPassBlocks,
  SyncError,
  type BlockKeyring,
  type LockSecrets,
  type PlayLogin,
  type PlayPass,
} from '@brett-und-blatt/ui/sync';
import { loadChildPasses } from './classPasses';
import { classAct, loadClasses } from './classes';
import { adoptClassPass } from './classLogin';
import { loadOrgs, orgAct } from './orgServer';
import { passBlock, passServer, passSyncSoon, saveOwnProfile } from './playerPass';
import { rawStorage } from './rawStorage';
import { storage } from './storage';

/*
 * Spielname und vier Bilder: der leichte Weg auf ein anderes Gerät. Er öffnet nur, was man zum Spielen braucht
 * (`PLAY_BLOCK_NAMES`); Löschen, Weitergeben, Konto und alles der Leitung bleiben bei der Rettungskarte. Kryptografie und
 * Server-Regeln: `packages/ui/src/sync/spielname.ts` und `packages/online/src/lock.ts`.
 */

/** Ist der aktive Pass nur zum Spielen geöffnet (Schlüssel einzelner Bereiche, kein Passschlüssel)? */
export const isPlayOnly = (): boolean => !parsePassKey(storage.loadPassKey()) && storage.loadPlayKeys() !== null;

/** Der Spielname dieses Passes, falls eingerichtet. */
export const playName = (): string | null => storage.loadPlayLogin()?.name ?? null;

/** Wer eine Klasse oder Gruppe leitet, darf sich nicht so einfach anmelden lassen: Seine Kennung trägt die Leitungsrechte. */
async function leadsSomething(): Promise<boolean> {
  if (loadChildPasses().length > 0) return true;
  for (const item of loadClasses()) {
    const reply = await classAct(item.code, 'view');
    if (!reply.ok && reply.status === 0) throw new SyncError('Keine Verbindung zum Spieleserver. Später noch einmal versuchen.');
    if (reply.view?.lead) return true;
  }
  for (const item of loadOrgs()) {
    const reply = await orgAct(item.code, 'view');
    if (!reply.ok && reply.status === 0) throw new SyncError('Keine Verbindung zum Spieleserver. Später noch einmal versuchen.');
    if ((reply.view?.me?.capabilities.length ?? 0) > 0) return true;
  }
  return false;
}

async function playPassOfThisDevice(passKey: string) {
  const profile = storage.loadProfile();
  return { token: storage.deviceToken(), name: profile?.name ?? '', avatar: profile?.avatar ?? '', keys: await playKeyring(passKey) };
}

/** Legt Spielname und Bilder für den aktiven Pass an. */
export async function setUpPlayName(input: string, pictures: string): Promise<void> {
  const name = normalizePlayName(input);
  if (!name) throw new SyncError('Der Spielname braucht 3 bis 20 Buchstaben oder Ziffern.');
  if (isPlayOnly()) throw new SyncError('Dafür braucht es die Rettungskarte.');
  if (await leadsSomething()) throw new SyncError('Du leitest eine Klasse oder Gruppe. Dein Pass braucht dafür weiter die Rettungskarte oder ein Konto.');
  // Wer ganz neu ist, braucht nur den Spielnamen: Er wird zugleich der Name im Spiel.
  if (!storage.loadProfile()) saveOwnProfile({ name: input.trim(), avatar: '🦊' });
  // Die Rettungskarte muss es geben: Nur mit ihr lässt sich die Anmeldung zurücksetzen oder entfernen.
  if (!currentSyncCode() && !(await createSync(passBlock))) throw new SyncError('Die Rettungskarte ließ sich nicht anlegen. Später noch einmal versuchen.');
  passSyncSoon(0);
  const passKey = parsePassKey(storage.loadPassKey()) ?? (await waitForPassKey());
  const secrets = await playSecrets(name, pictures);
  const pass = await playPassOfThisDevice(passKey);
  await createOrRenew(name, secrets, currentSyncCode()!, pass);
  const old = storage.loadPlayLogin();
  storage.savePlayLogin({ name: input.trim(), login: { playName: name, secrets }, sealed: snapshot(pass) });
  if (old && old.login.playName !== name) await removePlayLogin(passServer, old.login.playName, currentSyncCode()!).catch(() => undefined);
}

/**
 * Legt die Anmeldung an. Ist der Name schon vergeben, gehört er vielleicht zu diesem Pass (neue Bilder, anderes Gerät mit der
 * Rettungskarte): Nur dann lässt er sich mit der Rettungskarte entfernen, und das Anlegen wird wiederholt.
 */
async function createOrRenew(name: string, secrets: LockSecrets, syncCode: string, pass: PlayPass): Promise<void> {
  try {
    return await createPlayLogin(passServer, name, secrets, syncCode, pass);
  } catch (error) {
    if (!(error instanceof LockTakenError)) throw error;
  }
  try {
    await removePlayLogin(passServer, name, syncCode);
  } catch {
    throw new SyncError('Diesen Spielnamen gibt es schon. Nimm zum Beispiel andere Ziffern.');
  }
  await createPlayLogin(passServer, name, secrets, syncCode, pass);
}

async function waitForPassKey(): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const key = parsePassKey(storage.loadPassKey());
    if (key) return key;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new SyncError('Der Pass ist noch nicht gesichert. Gleich noch einmal versuchen.');
}

/**
 * Schaltet die Anmeldung ab (nur mit der Rettungskarte). Ohne Angabe die von diesem Gerät; mit Name auch eine, die auf
 * einem anderen Gerät für diesen Pass eingerichtet wurde. Schon angemeldete Geräte bleiben angemeldet.
 */
export async function removePlayName(input?: string): Promise<void> {
  const stored = storage.loadPlayLogin();
  const code = currentSyncCode();
  const name = input === undefined ? stored?.login.playName : normalizePlayName(input);
  if (!name || !code) throw new SyncError('Dafür braucht es die Rettungskarte.');
  const own = stored?.login.playName === name;
  if (!own && !(await hasPlayLogin(passServer, name))) throw new SyncError('Diese Anmeldung gibt es nicht.');
  try {
    await removePlayLogin(passServer, name, code);
  } catch (error) {
    if (own) throw error;
    throw new SyncError('Diese Anmeldung gehört nicht zu diesem Pass, oder der Spieleserver ist gerade nicht erreichbar.');
  }
  if (own) storage.savePlayLogin(null);
}

const snapshot = (pass: { token: string; name: string; avatar: string }) => `${pass.token}\n${pass.name}\n${pass.avatar}`;

/** Haben sich Name oder Bild geändert, kommt das auch in die Anmeldung (nur vom Gerät mit dem ganzen Pass). */
export async function refreshPlayLogin(passKey: string): Promise<void> {
  const stored = storage.loadPlayLogin();
  const profile = storage.loadProfile();
  // Leitet der Pass inzwischen Klassenausweise, fällt die Anmeldung weg: Ihre Kennung trüge die Leitungsrechte.
  if (stored && loadChildPasses().length > 0) return removePlayName();
  if (!stored || !profile || stored.sealed === snapshot({ token: storage.deviceToken(), ...profile })) return;
  const pass = await playPassOfThisDevice(passKey);
  await savePlayLogin(passServer, stored.login, pass);
  storage.savePlayLogin({ ...stored, sealed: snapshot(pass) });
}

export interface OpenedPlayName {
  /** Fehlversuche von anderen Geräten seit dem letzten Mal. */
  missed: number;
  /** Legt den Pass auf das Gerät und lädt neu; `false`: kein Platz. */
  adopt: () => boolean;
}

/** Meldet mit Spielname und Bildern an. */
export async function openPlayName(input: string, pictures: string): Promise<OpenedPlayName> {
  const name = normalizePlayName(input);
  if (!name) throw new SyncError('Diesen Spielnamen kann es nicht geben.');
  const secrets = await playSecrets(name, pictures);
  const stored = storage.loadPlayDevice(name);
  const { pass, login, missed } = await openPlayLogin(passServer, name, secrets, stored ?? undefined);
  if (login.device) storage.savePlayDevice(name, login.device);
  return {
    missed,
    adopt: () => adoptPlayPass(pass, login, input.trim()),
  };
}

function adoptPlayPass(pass: { token: string; name: string; avatar: string; keys: BlockKeyring }, login: PlayLogin, shown: string): boolean {
  return adoptClassPass(
    { token: pass.token, name: pass.name, avatar: pass.avatar, code: null },
    {
      'brett-und-blatt:spiel-schluessel': JSON.stringify(pass.keys),
      'brett-und-blatt:spielname': JSON.stringify({ name: shown, login, sealed: snapshot(pass) }),
      'brett-und-blatt:konto-angebot': JSON.stringify({ state: 'nie' }),
    },
  );
}

/**
 * Was beim Abmelden vom Gerät geht: die Kennung, die Schlüssel, die Anmeldung, Name und die Freunde samt Lob. Alles davon
 * liegt gesichert beim Pass. Spielstände bleiben liegen, auch die, die es nur auf diesem Gerät gibt.
 */
const SIGN_OUT_KEYS = [
  'brett-und-blatt:geraet',
  'brett-und-blatt:spiel-schluessel',
  'brett-und-blatt:spielname',
  'brett-und-blatt:profil',
  'brett-und-blatt:freunde',
  'brett-und-blatt:lob',
  'brett-und-blatt:anwesenheit',
  'brett-und-blatt:party',
  'brett-und-blatt:party-schluessel',
];

let checking = false;

/**
 * Nur auf Geräten, die mit den Bildern angemeldet wurden: Wurde die Anmeldung abgeschaltet oder gibt es neue Bilder, wird
 * der Stand gesichert und das Gerät abgemeldet. Antwortet der Server nicht klar oder gelingt das Sichern nicht ganz,
 * bleibt alles, wie es ist. Liefert, ob abgemeldet wurde.
 */
export async function signOutIfRevoked(): Promise<boolean> {
  const stored = storage.loadPlayLogin();
  const ring = storage.loadPlayKeys();
  if (checking || !isPlayOnly() || !stored || !ring) return false;
  checking = true;
  try {
    if ((await checkPlayLogin(passServer, stored.login)) !== 'revoked') return false;
    const token = storage.deviceToken();
    const synced = await syncPassBlocks(ring, passServer, { stillValid: () => storage.deviceToken() === token });
    if (synced.aborted || synced.tooLarge.length > 0 || Object.keys(synced.failed).length > 0) return false;
    // Inzwischen kann der Pass gewechselt oder mit der Rettungskarte geöffnet worden sein.
    if (!isPlayOnly() || storage.deviceToken() !== token) return false;
    for (const key of SIGN_OUT_KEYS) rawStorage.remove(key);
    return true;
  } catch {
    return false;
  } finally {
    checking = false;
  }
}

/** Prüft beim Start, beim Zurückkommen in die App und alle fünf Minuten; nach dem Abmelden lädt die Seite neu. */
export function watchPlayLogin(): () => void {
  const check = () => {
    if (document.visibilityState !== 'visible') return;
    void signOutIfRevoked().then((out) => {
      if (!out) return;
      window.location.hash = '#/pass/holen';
      window.location.reload();
    });
  };
  check();
  const timer = setInterval(check, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}
