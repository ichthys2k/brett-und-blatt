import { askConfirm } from '@brett-und-blatt/ui';
import {
  connectSync,
  currentSyncCode,
  openPasskey,
  openPassLock,
  openPlayerLock,
  hasPassLock,
  parseCode,
  parsePlayerCode,
  parseSecret,
  stretchSecret,
  SyncError,
  type PlayerPass,
} from '@brett-und-blatt/ui/sync';
import { t } from '../i18n';
import { loadClasses } from './classes';
import { adoptClassPass, NoRescuePassError, openRescue } from './classLogin';
import { BOOK_KEY } from './passRecorder';
import { passBook } from './passes';
import { adoptAccountPass, adoptCode, adoptLocked, passBlock, passServer } from './playerPass';
import { PLAYER_CODE_GONE, playerCodeAccepted } from './playerCodeSunset';
import { storage } from './storage';

/*
 * Einen Pass von anderswo auf dieses Gerät holen (Spielercode, Rettungscode, Passkey, Konto). Ist es eine andere Person als die
 * des benutzten Passes, wird nichts zusammengeführt: Er kommt nach Rückfrage als eigener Pass daneben, der bisherige bleibt
 * unverändert. Nur dieselbe Person oder ein noch unbenutzter Pass übernimmt wie bisher an Ort und Stelle.
 */

/** Liegt im aktiven Pass etwas, das zu einer Person gehört? Ohne Eintrag in der Passliste gibt es noch nichts zu schützen. */
export function activePassInUse(): boolean {
  if (passBook.activeId() === null) return false;
  if (passBook.activeIsGuest()) return true;
  const name = storage.loadProfile()?.name;
  if (name && name !== storage.loadStartName()) return true;
  if (storage.loadPlayerCode() || currentSyncCode()) return true;
  return loadClasses().length > 0 || storage.loadTournaments().length > 0 || window.localStorage.getItem(BOOK_KEY) !== null;
}

/** Gehört der geholte Pass in den benutzten? Sonst muss er daneben. */
export const isOtherPerson = (pass: Pick<PlayerPass, 'token'>): boolean => activePassInUse() && pass.token !== storage.deviceToken();

/** Legt den Pass als eigenen daneben und wechselt hinein (die Seite lädt neu). false: abgebrochen. */
async function addBeside(pass: PlayerPass, extra: Record<string, string> = {}): Promise<boolean> {
  const own = storage.loadProfile()?.name || t('passes.noName');
  const ok = await askConfirm({ title: t('pass.otherTitle', { name: pass.name || t('passes.noName') }), text: t('pass.otherText', { own }), action: t('pass.otherAdd') });
  if (!ok) return false;
  const data = { ...(pass.passKey ? {} : { 'brett-und-blatt:pass-teilweise': 'true' }), ...(pass.tournaments?.length ? { 'brett-und-blatt:turniere': JSON.stringify(pass.tournaments) } : {}), ...extra };
  if (!adoptClassPass(pass, data)) throw new SyncError(t('pass.otherFull'));
  return true;
}

/** Wie `adoptCode`; eine andere Person kommt als eigener Pass daneben. */
export async function takeOverCode(input: string): Promise<boolean | 'secret'> {
  const code = parsePlayerCode(input);
  if (code) {
    if (!playerCodeAccepted()) throw new SyncError(PLAYER_CODE_GONE);
    if (await hasPassLock(passServer, code)) return 'secret';
    if (activePassInUse()) {
      const pass = await openPlayerLock(passServer, code);
      if (isOtherPerson(pass)) return addBeside({ ...pass, code });
    }
    return adoptCode(input);
  }
  if (parseCode(input) && activePassInUse()) {
    try {
      const rescued = await openRescue(input);
      if (isOtherPerson(rescued.pass)) return addBeside(rescued.pass, syncLinkData(rescued.code));
    } catch (error) {
      // Ein Code ohne Pass (nur Spielstände) bringt keine zweite Person mit.
      if (!(error instanceof NoRescuePassError)) throw error;
    }
  }
  return connectSync(passBlock, input);
}

const syncLinkData = (code: string): Record<string, string> => ({ 'brett-und-blatt:farbensortierer:sicherung': JSON.stringify({ code, lastSync: 0, passkeys: [] }) });

/** Wie `adoptLocked` (Spielercode mit PIN oder Passwort). */
export async function takeOverLocked(input: string, rawSecret: string): Promise<void> {
  const code = parsePlayerCode(input);
  const secret = parseSecret(rawSecret);
  if (code && secret && playerCodeAccepted() && activePassInUse()) {
    const secrets = await stretchSecret(code, secret.value);
    const { pass } = await openPassLock(passServer, code, secrets);
    if (isOtherPerson(pass)) return void (await addBeside({ ...pass, code }, { 'brett-und-blatt:schloss': JSON.stringify(secrets) }));
  }
  await adoptLocked(input, rawSecret);
}

export async function takeOverPasskey(): Promise<boolean> {
  const code = await openPasskey(passBlock);
  return code ? (await takeOverCode(code)) === true : false;
}

/** Wie `adoptAccountPass` (Anmeldung mit Konto). false: abgebrochen. */
export async function takeOverAccountPass(pass: PlayerPass): Promise<boolean> {
  if (isOtherPerson(pass)) return addBeside(pass);
  adoptAccountPass(pass);
  return true;
}

