import {
  changePassLock,
  connectSync,
  createPassLock,
  createSync,
  hasPassLock,
  openPassLock,
  parseSecret,
  resetPassLock,
  savePassLock,
  stretchSecret,
  createPlayerLock,
  disconnectSync,
  parseCode,
  parsePassKey,
  randomPassKey,
  syncNow,
  syncPassBlocks,
  currentSyncCode,
  openPlayerLock,
  parsePlayerCode,
  PLAYER_SALT,
  playerBlock,
  mergeRemoved,
  survivesRemoval,
  revokePlayerLock,
  SyncDeletedError,
  SyncError,
  syncState,
  updatePlayerLock,
  type PassSyncResult,
  type PlayerPass,
} from '@brett-und-blatt/ui/sync';
import { askAlert } from '@brett-und-blatt/ui';
import { cleanCrest } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { afterLogin, afterProgress, parseOffer } from './accountOffer';
import { PLAYER_CODE_GONE, playerCodeAccepted } from './playerCodeSunset';
import { syncClassesOnStart, updateClassesAfterProfileChange } from './classes';
import { GAME_SERVER } from './online';
import { passBook, PassStorageError } from './passes';
import { tabStale } from './passGuard';
import { rawStorage } from './rawStorage';
import { announcePassLeft } from './passLeave';
import { deletionPending } from './passDeleteState';
import { storage, type Profile } from './storage';

/** Spielerausweis dieses Geräts (W-052); die Logik liegt in `@brett-und-blatt/ui/sync`. */
export const passServer = () => GAME_SERVER || null;

function readPass(): PlayerPass {
  const profile = storage.loadProfile();
  const passKey = parsePassKey(storage.loadPassKey());
  return { token: storage.deviceToken(), name: profile?.name ?? '', avatar: profile?.avatar ?? '', ...(profile?.at ? { namedAt: profile.at } : {}), code: storage.loadPlayerCode(), tournaments: storage.loadTournaments(), ...(storage.loadRemovedTournaments().length > 0 ? { removed: storage.loadRemovedTournaments() } : {}), ...(passKey ? { passKey } : {}) };
}

function writePass(pass: PlayerPass): void {
  storage.setDeviceToken(pass.token);
  storage.savePlayerCode(pass.code);
  if (pass.passKey) {
    storage.savePassKey(pass.passKey);
    // Der Schlüssel ist da – der Pass ist jetzt ganz auf diesem Gerät (#730).
    storage.savePassPartial(false);
  }
  // Was nur dieses Gerät kennt, bleibt; hinzu kommt, was der Ausweis mitbringt.
  // Löschvermerke zuerst: Was auf einem Gerät entfernt wurde, verschwindet auch hier (außer es wurde danach neu gemerkt).
  const removed = mergeRemoved(storage.loadRemovedTournaments(), pass.removed);
  storage.saveRemovedTournaments(removed);
  for (const item of storage.loadTournaments()) if (!survivesRemoval(item, removed)) storage.forgetTournament(item.code);
  // Noch einmal: `forgetTournament` setzt selbst einen Löschvermerk mit „jetzt“, hier gilt aber der gemergte Stand.
  storage.saveRemovedTournaments(removed);
  const known = storage.loadTournaments();
  for (const item of [...(pass.tournaments ?? [])].reverse()) if (!known.some((k) => k.code === item.code) && survivesRemoval(item, removed)) storage.rememberTournament({ ...item, at: item.at ?? 1 });
  if (pass.name && pass.avatar) storage.saveProfile({ name: pass.name, avatar: pass.avatar, ...(pass.namedAt ? { at: pass.namedAt } : {}) });
}

/**
 * Für welchen Pass der laufende Abgleich begonnen hat (`undefined`: es läuft keiner) und ob dieses Fenster gerade den Pass
 * wechselt. Nach einem Wechsel – hier oder in einem anderen Reiter – liegen unter den gewohnten Schlüsseln die Daten eines
 * anderen Passes; ein noch laufender Abgleich darf sie weder lesen noch überschreiben.
 */
let syncingFor: string | null | undefined;
let passLeaving = false;
// Begann der Abgleich ohne Pass, ist ein inzwischen angelegter Eintrag kein Wechsel.
const passStillValid = (): boolean => !tabStale() && !passLeaving && !deletionPending() && !deletedElsewhere && (syncingFor === undefined || syncingFor === null || passBook.activeId() === syncingFor);
const guardPass = (): void => {
  if (!passStillValid()) throw new SyncError('Der Pass wurde gewechselt.');
};

export const passBlock = playerBlock(PLAYER_SALT, passServer, {
  read: () => (guardPass(), readPass()),
  write: (pass) => (guardPass(), writePass(pass)),
});

// ---------------------------------------------------------------- Anderswo gelöscht (#2574)

/** Dieser Pass wurde auf einem anderen Gerät überall gelöscht: nichts mehr hochladen, und die Person fragen. Nie selbst entfernen. */
let deletedElsewhere = false;
const deletedListeners = new Set<() => void>();

export function notePassDeleted(): void {
  if (deletedElsewhere || deletionPending()) return;
  deletedElsewhere = true;
  for (const listener of deletedListeners) listener();
}

export function usePassDeletedElsewhere(): boolean {
  return useSyncExternalStore(
    (listener) => {
      deletedListeners.add(listener);
      return () => void deletedListeners.delete(listener);
    },
    () => deletedElsewhere,
    () => false,
  );
}

// ---------------------------------------------------------------- Was nicht gesichert ist

/** Lesbare Namen der Pass-Blöcke für den Hinweis „nicht gesichert“; Unbekanntes steht mit seinem Blocknamen da. */
const BLOCK_LABELS: Record<string, string> = {
  einstellungen: 'Einstellungen',
  klassen: 'Klassenausweise',
  klassenliste: 'Klassen',
  gruppenliste: 'Gruppen',
  bibliothek: 'Eigene Sammlung',
  lernen: 'Lernstand',
  paketarchive: 'Lernpakete',
  klassenpakete: 'Klassenpakete',
  partiebuch: 'Partiebuch',
  chronik: 'Chronik',
  pokale: 'Pokale',
  album: 'Album',
  brezelbach: 'Brezelbach',
  quests: 'Quests',
  arbeitsblaetter: 'Arbeitsblätter',
  stunden: 'Unterrichtsstunden',
  inventar: 'Inventar',
  freunde: 'Freunde',
};

export interface PassSyncProblems {
  /** Teile des Passes, die für die Sicherung zu groß sind und deshalb nur auf diesem Gerät liegen (lesbare Namen). */
  tooLarge: string[];
}

const NO_PROBLEMS: PassSyncProblems = { tooLarge: [] };
let syncProblems = NO_PROBLEMS;
const problemListeners = new Set<() => void>();

/** Hält fest, was der letzte Abgleich nicht sichern konnte. Ein abgebrochener Abgleich sagt nichts über die übrigen Blöcke. */
export function notePassSyncResult(result: PassSyncResult): void {
  const failed = Object.keys(result.failed);
  if (failed.length > 0) console.warn('Pass: Diese Blöcke ließen sich nicht abgleichen.', result.failed);
  if (result.deleted) notePassDeleted();
  if (result.aborted) return;
  const tooLarge = result.tooLarge.map((name) => BLOCK_LABELS[name] ?? name);
  if (tooLarge.join('\n') === syncProblems.tooLarge.join('\n')) return;
  syncProblems = tooLarge.length > 0 ? { tooLarge } : NO_PROBLEMS;
  for (const listener of problemListeners) listener();
}

export const passSyncProblems = (): PassSyncProblems => syncProblems;

/** Was der letzte Abgleich nicht sichern konnte, für die Anzeige beim Stand der Sicherung. */
export function usePassSyncProblems(): PassSyncProblems {
  return useSyncExternalStore(
    (listener) => {
      problemListeners.add(listener);
      return () => problemListeners.delete(listener);
    },
    () => syncProblems,
    () => NO_PROBLEMS,
  );
}

/** Satz für den Hinweis, oder null, wenn alles gesichert ist. */
export function passSyncProblemText(problems: PassSyncProblems): string | null {
  if (problems.tooLarge.length === 0) return null;
  return `Nicht gesichert: ${problems.tooLarge.join(', ')}. Diese Daten sind für die Sicherung zu groß geworden und liegen nur auf diesem Gerät. Auf einem anderen Gerät oder nach einem Verlust des Geräts würden sie fehlen.`;
}

/**
 * Vorhandene Ausweise bekommen beim ersten Mal einen Passschlüssel (#137). Ohne Spielercode und ohne
 * Rettungscode gibt es keinen Ausweis, der ihn tragen könnte – dann bleibt es beim Nichts.
 */
function ensurePassKey(): string | null {
  const existing = parsePassKey(storage.loadPassKey());
  if (existing) return existing;
  // Nur zum Spielen angemeldet (Spielname und Bilder): Es gibt Schlüssel einzelner Bereiche, nie einen neuen Passschlüssel.
  if (storage.loadPlayKeys()) return null;
  // Nur über den Spielercode übernommen (#730): Der echte Schlüssel liegt beim anderen Gerät. Ein eigener neuer würde
  // die Blöcke abspalten; bis der echte kommt (Rettungscode, PIN, Konto), wird hier nur aufgezeichnet.
  if (storage.loadPassPartial()) return null;
  if (!storage.loadPlayerCode() && !currentSyncCode()) return null;
  const key = randomPassKey();
  storage.savePassKey(key);
  return key;
}

let passTimer: ReturnType<typeof setTimeout> | null = null;
/** Läuft gerade ein Abgleich? Ein neuer Anlass währenddessen merkt sich nur „danach noch einmal“ (WEB-L-11). */
let passSyncRunning = false;
let passSyncAgain = false;

/**
 * Abgleich in Kürze: erst der Ausweis (bringt womöglich den gemeinsamen Passschlüssel), dann alle Blöcke des Passes.
 * Mehrere Anlässe kurz hintereinander ergeben einen Abgleich; Fehler bleiben still, der nächste Anlass versucht es wieder.
 */
export function passSyncSoon(delayMs = 1500): void {
  if (typeof window === 'undefined' || !passServer() || deletionPending() || deletedElsewhere) return;
  if (passTimer) clearTimeout(passTimer);
  passTimer = setTimeout(() => {
    passTimer = null;
    if (passSyncRunning) {
      passSyncAgain = true;
      return;
    }
    passSyncRunning = true;
    syncingFor = passBook.activeId();
    void (async () => {
      await syncNow(passBlock);
      if (syncState().deleted) notePassDeleted();
      if (!passStillValid()) return;
      const key = ensurePassKey();
      if (!key) {
        const ring = storage.loadPlayKeys();
        if (ring) notePassSyncResult(await syncPassBlocks(ring, passServer, { stillValid: passStillValid }));
        return;
      }
      // Der Ausweis trägt den Schlüssel zu den anderen Geräten, ein neu erzeugter muss also dorthin.
      const pass = readPass();
      if (pass.code) await updatePlayerLock(passServer, pass.code, pass).catch(warnSync('Ausweis-Schloss aktualisieren'));
      await syncNow(passBlock);
      if (!passStillValid()) return;
      notePassSyncResult(await syncPassBlocks(storage.loadPassKey() ?? key, passServer, { stillValid: passStillValid }));
      // Neuer Name oder neues Bild: auch in die Anmeldung mit Spielname (erst hier geladen, sonst hingen beide Module aneinander).
      if (passStillValid() && storage.loadPlayLogin()) await (await import('./playName')).refreshPlayLogin(key).catch(warnSync('Spielname nachführen'));
    })()
      .catch(warnSync('Pass abgleichen'))
      .finally(() => {
        passSyncRunning = false;
        const valid = passStillValid();
        syncingFor = undefined;
        // Hat der Pass gewechselt, lädt dieses Fenster gleich neu oder zeigt noch den alten Pass: nichts mehr anstoßen.
        if (!valid) return;
        void syncClassesOnStart();
        if (passSyncAgain) {
          passSyncAgain = false;
          passSyncSoon(delayMs);
        }
      });
  }, delayMs);
}

/** Sicherungsfehler bleiben für Spieler still (der nächste Anlass versucht es wieder), stehen aber in der Konsole (WEB-L-12). */
const warnSync = (what: string) => (error: unknown) => {
  if (error instanceof SyncDeletedError) notePassDeleted();
  console.warn(`Pass: ${what} ist gescheitert.`, error);
};

/** Ergebnis von `hasPassLock` je Spielercode in dieser Sitzung (#749). */
const lockChecked = new Map<string, boolean>();

/** Nach jeder Änderung: Schloss und Sicherung auf den neuen Stand bringen. Scheitert still, das nächste Mal klappt es. */
export function passChanged(): void {
  syncPassEntry();
  // Während der Löschung darf nichts Gelöschtes wieder entstehen (#2574).
  if (deletionPending() || deletedElsewhere) return;
  const pass = readPass();
  const secrets = storage.loadLockSecrets();
  if (pass.code && secrets) void savePassLock(passServer, pass.code, secrets, pass).catch(warnSync('Schloss sichern'));
  else if (pass.code) {
    // Gibt es das Schloss schon (dieses Gerät kam über den Rettungscode), darf der Ausweis nicht ohne PIN daneben liegen.
    const code = pass.code;
    // Einmal je Sitzung nachsehen (#749): „kein Schloss“ zählt beim Server als Fehlversuch.
    const checked = lockChecked.get(code);
    const exists = checked !== undefined ? Promise.resolve(checked) : hasPassLock(passServer, code).then((found) => (lockChecked.set(code, found), found));
    void exists.then((found) => (found ? undefined : updatePlayerLock(passServer, code, pass))).catch(warnSync('Schloss prüfen'));
  }
  passSyncSoon();
}

/** Name, Bild und Code-Stand des aktiven Passes auf diesem Gerät. */
export function currentPassInfo(): { name: string; avatar: string; hasCode: boolean; crest?: string } {
  const profile = storage.loadProfile();
  const crest = cleanCrest(storage.loadCrestText());
  return { name: profile?.name ?? '', avatar: profile?.avatar ?? '', hasCode: !!storage.loadPlayerCode() || !!currentSyncCode(), ...(crest ? { crest } : {}) };
}

/** Hält den Eintrag des aktiven Passes in der Passliste des Geräts aktuell (#139). */
export function syncPassEntry(): void {
  if (tabStale()) return;
  passBook.touch(currentPassInfo());
}

/** Wechselt zu einem anderen Pass des Geräts; die Seite lädt danach neu und spielt als dieser Pass. */
export function switchPass(id: string): void {
  const guest = passBook.activeIsGuest() && passBook.activeId() !== id;
  if (!leaveFor(() => passBook.switchTo(id, currentPassInfo()))) return;
  announcePassLeft(guest);
  window.location.hash = '#/';
  window.location.reload();
}

/**
 * Führt einen Passwechsel aus. Währenddessen und bis zum Neuladen ruht der Abgleich. Gibt der Gerätespeicher den Wechsel
 * nicht her, bleibt der vorige Pass vollständig aktiv und die Person erfährt es.
 */
function leaveFor<T>(change: () => T): T | null {
  passLeaving = true;
  try {
    const result = change();
    if (!result) passLeaving = false;
    return result;
  } catch (error) {
    passLeaving = false;
    if (!(error instanceof PassStorageError)) throw error;
    void askAlert({
      title: 'Der Wechsel hat nicht geklappt',
      text: 'Auf diesem Gerät ist kein Speicherplatz mehr frei (oder der Speicher ist gesperrt). Der Pass wurde nicht gewechselt, es ist nichts verloren gegangen. Bitte Platz schaffen, zum Beispiel alte Lernpakete löschen, und es noch einmal versuchen.',
    });
    return null;
  }
}

/** Legt einen neuen, leeren Pass (oder einen Gast) an und wechselt dorthin. */
export function newPass(options: { guest?: boolean; profile?: Profile } = {}): void {
  const guest = passBook.activeIsGuest();
  if (!leaveFor(() => passBook.createNew(currentPassInfo(), options))) return;
  announcePassLeft(guest);
  // Mit Namen (jemand anderes an diesem Gerät): gleich eintragen und auf der Seite bleiben. Das Fenster ist schon gesperrt, daher direkt.
  if (options.profile) rawStorage.set('brett-und-blatt:profil', JSON.stringify({ name: options.profile.name, avatar: options.profile.avatar, at: Date.now() }));
  else window.location.hash = options.guest ? '#/' : '#/online';
  window.location.reload();
}

const freshToken = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Verschmolzene Pässe trennen (nur auf bewussten Wunsch): Dieser Eintrag teilt sich die Kennung mit einem anderen und bekommt eine eigene. */
export function separatePass(id: string, name: string): void {
  const wasActive = passBook.activeId() === id;
  if (!leaveFor(() => passBook.separate(id, name, freshToken()))) return;
  if (!wasActive) {
    passLeaving = false;
    return;
  }
  announcePassLeft(true);
  window.location.reload();
}

/** Zwei Personen in einem Pass: Der bisherige bleibt für die andere, diese bekommt daneben einen eigenen mit Kopie der Stände. */
export function splitOffPass(name: string): boolean {
  const id = leaveFor(() => passBook.copyBeside(currentPassInfo(), name, freshToken()));
  if (!id) return false;
  passLeaving = false;
  switchPass(id);
  return true;
}

/** Entfernt einen Pass von diesem Gerät. */
export function removePass(id: string): void {
  const wasActive = passBook.activeId() === id;
  if (wasActive) passLeaving = true;
  passBook.remove(id);
  if (wasActive) {
    announcePassLeft(true);
    window.location.hash = '#/';
    window.location.reload();
  }
}

/** Speichert das eigene Profil und bringt Schloss und Sicherung auf den neuen Stand (#136). Der einzige Weg, das eigene Profil zu ändern. */
export function saveOwnProfile(profile: Profile): void {
  const old = storage.loadProfile();
  const changed = old?.name !== profile.name || old?.avatar !== profile.avatar;
  const at = changed ? Date.now() : old?.at;
  storage.saveProfile({ name: profile.name, avatar: profile.avatar, ...(at ? { at } : {}) });
  syncPassEntry();
  passChanged();
  updateClassesAfterProfileChange();
}

export async function createPlayerCode(): Promise<void> {
  storage.savePlayerCode(await createPlayerLock(passServer, readPass()));
  passChanged();
}

/** Neuer Code statt des alten, etwa wenn er in falsche Hände geraten ist. */
export async function renewPlayerCode(): Promise<void> {
  const old = storage.loadPlayerCode();
  await createPlayerCode();
  if (old) await revokePlayerLock(passServer, old);
}

/**
 * Übernimmt einen Ausweis über Spielercode oder Rettungscode. false: Eingabe ist keins von beiden oder der Abgleich scheiterte.
 * 'secret': Der Spielercode gehört zu einem Ausweis mit PIN oder Passwort – dann weiter mit `adoptLocked`.
 */
export async function adoptCode(input: string): Promise<boolean | 'secret'> {
  const code = parsePlayerCode(input);
  if (code) {
    if (!playerCodeAccepted()) throw new SyncError(PLAYER_CODE_GONE);
    if (await hasPassLock(passServer, code)) return 'secret';
    const pass = await openPlayerLock(passServer, code);
    // Ein Schloss ohne PIN gibt nie den Passschlüssel heraus. Ein Schlüssel des bisherigen Passes darf nicht bleiben
    // (er gehört zu einer anderen Person); der Pass gilt als nur teilweise übernommen, bis der echte kommt (#730).
    if (!pass.passKey) {
      storage.savePassKey(null);
      storage.savePassPartial(true);
    }
    writePass(pass);
    if (pass.passKey) offerAccountLink();
    passSyncSoon();
    return true;
  }
  const ok = await connectSync(passBlock, input);
  if (ok) offerAccountLink();
  return ok;
}

/** Nach einer Anmeldung auf diesem Gerät: „Mit deinem Schulkonto verknüpfen?“ anbieten (#731), außer der Pass hat abgelehnt. */
export function offerAccountLink(): void {
  storage.saveAccountOffer(afterLogin(parseOffer(storage.loadAccountOffer())));
}

/** Nach dem ersten gewerteten Fortschritt (#1081): Angebot öffnen, falls noch nie gefragt wurde. */
export function offerAccountAfterProgress(): void {
  const current = parseOffer(storage.loadAccountOffer());
  if (!current) storage.saveAccountOffer(afterProgress(current));
}

/**
 * Wer online mitmacht (Turnier angelegt oder beigetreten, Klasse angelegt oder geöffnet), hat etwas, das auf anderen
 * Geräten fehlen würde (#1081): das Angebot öffnet sich einmal, falls noch nie gefragt wurde. Ein Gast bekommt keins.
 * Es erscheint später auf der Startseite, nie mitten in der Handlung.
 */
export function offerAccountOnOnlineUse(): void {
  if (passBook.activeIsGuest()) return;
  offerAccountAfterProgress();
}

/** Öffnet einen Ausweis mit PIN oder Passwort. */
export async function adoptLocked(input: string, rawSecret: string): Promise<void> {
  const code = parsePlayerCode(input);
  if (code && !playerCodeAccepted()) throw new SyncError(PLAYER_CODE_GONE);
  const secret = parseSecret(rawSecret);
  if (!code || !secret) throw new SyncError('PIN: sechs Ziffern oder sechs Bilder. Passwort: mindestens 8 Zeichen.');
  const secrets = await stretchSecret(code, secret.value);
  const { pass } = await openPassLock(passServer, code, secrets);
  writePass(pass);
  storage.saveLockSecrets(secrets);
  offerAccountLink();
  passSyncSoon();
}

/** Wurde der Pass nur über den Spielercode übernommen, ohne Stempel, Pokale und Einstellungen (#730)? */
export const isPartialPass = (): boolean => storage.loadPassPartial();

/** Hat dieses Gerät ein Schloss mit PIN oder Passwort für seinen Ausweis? */
export const hasLock = (): boolean => storage.loadLockSecrets() !== null;

function checkedSecret(raw: string) {
  const secret = parseSecret(raw);
  if (!secret) throw new SyncError('PIN: sechs Ziffern oder sechs Bilder. Passwort: mindestens 8 Zeichen.');
  return secret;
}

/**
 * Schützt den Ausweis mit PIN oder Passwort. Dazu braucht es die Rettungskarte (Rettungscode); gibt es noch keine, wird sie angelegt.
 * Danach öffnet der Spielercode allein nichts mehr: Der bisherige PIN-lose Ausweis unter dem Code wird ungültig gemacht.
 */
export async function setSecret(raw: string): Promise<void> {
  const secret = checkedSecret(raw);
  if (!storage.loadPlayerCode()) await createPlayerCode();
  const code = storage.loadPlayerCode()!;
  if (!currentSyncCode() && !(await createSync(passBlock))) throw new SyncError('Die Rettungskarte (Rettungscode) ließ sich nicht anlegen. Später noch einmal versuchen.');
  const key = ensurePassKey();
  if (!key) throw new SyncError('Der Passschlüssel fehlt.');
  const syncCode = currentSyncCode()!;
  const secrets = await stretchSecret(code, secret.value);
  // Gab es das Schloss schon (anderes Gerät), setzt die Rettungskarte, die dieses Gerät kennt, eine neue PIN.
  if (await hasPassLock(passServer, code)) await resetPassLock(passServer, code, syncCode, secrets, readPass());
  else await createPassLock(passServer, code, secrets, syncCode, readPass());
  await revokePlayerLock(passServer, code).catch(() => undefined);
  storage.saveLockSecrets(secrets);
  passSyncSoon();
}

/** Ändert PIN oder Passwort. */
export async function changeSecret(oldRaw: string, newRaw: string): Promise<void> {
  const code = storage.loadPlayerCode();
  if (!code) throw new SyncError('Es gibt noch keinen Spielercode.');
  const [oldSecret, newSecret] = [checkedSecret(oldRaw), checkedSecret(newRaw)];
  const secrets = await stretchSecret(code, newSecret.value);
  await changePassLock(passServer, code, await stretchSecret(code, oldSecret.value), secrets, readPass());
  storage.saveLockSecrets(secrets);
}

/** Vergessene oder gesperrte PIN: Die Rettungskarte (Rettungscode) setzt eine neue. */
export async function resetSecret(cardInput: string, newRaw: string): Promise<void> {
  const code = storage.loadPlayerCode();
  const syncCode = parseCode(cardInput);
  if (!code) throw new SyncError('Es gibt noch keinen Spielercode.');
  if (!syncCode) throw new SyncError('Der Rettungscode hat 16 Zeichen (Buchstaben und Ziffern 2–9). Bitte genau abschreiben.');
  const secrets = await stretchSecret(code, checkedSecret(newRaw).value);
  await resetPassLock(passServer, code, syncCode, secrets, readPass());
  storage.saveLockSecrets(secrets);
}

/**
 * Für die Verknüpfung mit einem Konto (#154): der Pass mit Passschlüssel. Fehlt beides, legt es die Sicherung (Rettungscode)
 * an – seit #737 keinen Spielercode mehr.
 */
export async function passForAccount(): Promise<PlayerPass> {
  if (!storage.loadPlayerCode() && !currentSyncCode() && !(await createSync(passBlock))) throw new SyncError('Die Sicherung ließ sich nicht anlegen. Später noch einmal versuchen.');
  if (!ensurePassKey()) throw new SyncError('Der Passschlüssel fehlt.');
  return readPass();
}

/** Übernimmt den Pass, den ein Konto geöffnet hat (neues Gerät). */
export function adoptAccountPass(pass: PlayerPass): void {
  writePass(pass);
  passSyncSoon();
}

/** Rettungskarte: Spielercode und Rettungscode zum Aufbewahren und Ausdrucken. */
export function emergencyCard(): { playerCode: string | null; syncCode: string } | null {
  const syncCode = currentSyncCode();
  // Seit #736 braucht die Rettungskarte keinen Spielercode mehr; er steht nur noch darauf, wenn es ihn gibt.
  return syncCode ? { playerCode: storage.loadPlayerCode(), syncCode } : null;
}

/** Adresse für den QR-Code der Rettungskarte: führt mit dem Rettungscode zurück in den Ausweis. */
export function emergencyLink(syncCode: string): string {
  // Öffnet den Pass als eigenen Pass auf dem scannenden Gerät (#734).
  return `${window.location.origin}${window.location.pathname}#/rettung/${encodeURIComponent(syncCode)}`;
}

export function isPassError(error: unknown): error is SyncError {
  return error instanceof SyncError;
}

export function playerLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/online?ausweis=${encodeURIComponent(code)}`;
}

/** Spielercode oder Rettungscode aus der Adresse (QR-Code gescannt); entfernt ihn danach aus der Adresszeile. */
export function takeLinkedCode(): string | null {
  const hash = window.location.hash;
  const match = /[?&](?:ausweis|sicherung)=([^&]+)/.exec(hash);
  if (!match) return null;
  const cleaned = hash.replace(/([?&])(?:ausweis|sicherung)=[^&]*&?/, '$1').replace(/[?&]$/, '');
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${cleaned}`);
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return match[1]!;
  }
}

/** Abmelden auf einem geteilten Gerät. Das Gerät bekommt danach eine frische Kennung. */
export function leavePass(): void {
  disconnectSync();
  storage.forgetPlayer();
}

