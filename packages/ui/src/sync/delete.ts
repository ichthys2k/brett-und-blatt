import { keysFromCode, NARRENHOF_SALT } from './crypto';
import { ALL_PASS_BLOCK_NAMES, deriveBlockKeys, passBlockNames } from './pass';
import { deletePlayerLock } from './player';
import { deleteRemote, DRACHENSPIEL_SALT, PLAYER_SALT, SyncError } from './vault';

/**
 * „Pass überall löschen“: alle verschlüsselten Sicherungen eines Passes auf dem Server durch den leeren Vermerk ersetzen.
 * PIN-Schloss (`removePassLock`), Konto-Schloss (`unlinkAccount`), Passkey-Schloss (`deletePasskeyBackup`) und alles, was
 * nicht zur Sicherung gehört (Klassen, Gruppen, Freunde, Teilen-Links, Welten …), haben eigene Aufrufe.
 */

export interface PassDeletion {
  /** Rettungscode (16 Zeichen, ohne Striche), falls das Gerät einen hat. */
  syncCode?: string | null;
  /** Passschlüssel aus dem Ausweis. */
  passKey?: string | null;
  /** Spielercode (vier Emoji oder Wörter). */
  playerCode?: string | null;
}

export interface PassDeletionResult {
  /** Gelöschte (oder schon leere) Blöcke. */
  deleted: number;
  /** Nicht gelöscht, mit Meldung; ein erneuter Aufruf holt das nach. */
  failed: { block: string; message: string }[];
}

export async function deletePassBackups(serverUrl: () => string | null, pass: PassDeletion): Promise<PassDeletionResult> {
  const tasks: [string, () => Promise<void>][] = [];
  const { syncCode, passKey, playerCode } = pass;
  // Zuerst die Blöcke aus dem Passschlüssel, zuletzt der Ausweis, der ihn enthält: Bricht es ab, ist alles noch erreichbar.
  if (passKey) {
    for (const name of new Set([...ALL_PASS_BLOCK_NAMES, ...passBlockNames()])) tasks.push([name, async () => deleteRemote(serverUrl, (await deriveBlockKeys(passKey, name)).id)]);
  }
  if (playerCode) tasks.push(['spielercode', () => deletePlayerLock(serverUrl, playerCode)]);
  if (syncCode) {
    for (const [block, salt] of [['narrenhof-code', NARRENHOF_SALT], ['drachenspiel-code', DRACHENSPIEL_SALT], ['ausweis', PLAYER_SALT]] as const) {
      tasks.push([block, async () => deleteRemote(serverUrl, (await keysFromCode(syncCode, salt)).id)]);
    }
  }
  const result: PassDeletionResult = { deleted: 0, failed: [] };
  for (const [block, task] of tasks) {
    // Der Ausweis bleibt, solange noch etwas fehlt: So kommt auch ein zweiter Versuch auf einem anderen Gerät an alles heran.
    if (block === 'ausweis' && result.failed.length > 0) {
      result.failed.push({ block, message: 'Bleibt, bis alles andere gelöscht ist.' });
      continue;
    }
    try {
      await task();
      result.deleted++;
    } catch (error) {
      result.failed.push({ block, message: error instanceof SyncError ? error.message : 'Das hat nicht geklappt.' });
    }
  }
  return result;
}
