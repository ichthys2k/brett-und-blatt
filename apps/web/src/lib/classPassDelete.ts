import { deletePassBackups, removePassLock } from '@brett-und-blatt/ui/sync';
import { classLockName, childPassTombstone, mergeChildPasses, type ChildPass } from './classPassesCore';
import { loadAllChildPasses, loadChildPasses, saveChildPasses } from './classPasses';
import { forgetListedChildren } from './classPassesList';
import { classAct } from './classes';
import { passServer } from './playerPass';

/*
 * Klassenausweise löschen: Entfernt die Leitung ein Kind oder löst sie die Klasse auf, kann sie die auf ihrem Gerät liegenden Ausweise
 * mit löschen – beide Anmeldeschlösser und die Sicherungen des Kindes. Der Ausweis verschwindet erst aus der Liste, wenn alles weg ist:
 * Er enthält die einzigen Schlüssel dafür.
 */

/** Ergebnis der Suche nach dem Ausweis zu einem Mitglied; `unsure`: Nicht alle ließen sich prüfen (keine Verbindung). */
export interface ChildPassSearch {
  child: ChildPass | null;
  unsure: boolean;
}

/**
 * Welcher Ausweis gehört zu diesem Mitglied? Die Kennung in der Klasse steht nicht im Ausweis, deshalb fragt die Klasse mit der
 * Geräte-Kennung des Kindes „wer bin ich?“ – zuerst bei gleichem Namen und Tierbild.
 */
export async function findChildPass(classCode: string, member: { id: string; name: string; avatar: string }): Promise<ChildPassSearch> {
  const score = (c: ChildPass) => (c.name === member.name ? 2 : 0) + (c.avatar === member.avatar ? 1 : 0);
  const candidates = loadChildPasses()
    .filter((c) => c.classCode === classCode)
    .sort((a, b) => score(b) - score(a));
  for (const child of candidates) {
    const reply = await classAct(classCode, 'view', { token: child.token });
    if (reply.ok) {
      if (reply.view.me === member.id) return { child, unsure: false };
    } else if (reply.status === 0 || reply.status === 429) return { child: null, unsure: true };
  }
  return { child: null, unsure: false };
}

/** Löscht den Ausweis eines Kindes. `false`: Etwas fehlt noch, der Ausweis bleibt für einen neuen Versuch gespeichert. */
export async function deleteChildPass(child: ChildPass): Promise<boolean> {
  try {
    const proof = { syncCode: child.syncCode };
    await removePassLock(passServer, child.playerCode, proof);
    if (child.login) await removePassLock(passServer, classLockName(child.classCode, child.login), proof);
    const result = await deletePassBackups(passServer, { syncCode: child.syncCode, passKey: child.passKey, playerCode: child.playerCode });
    if (result.failed.length > 0) return false;
  } catch {
    return false;
  }
  saveChildPasses(mergeChildPasses(loadAllChildPasses(), [childPassTombstone(child, Date.now())]));
  forgetListedChildren([child]);
  return true;
}

/** Löscht nacheinander; liefert die Ausweise, bei denen es nicht geklappt hat. */
export async function deleteChildPasses(list: readonly ChildPass[], onProgress: (done: number, total: number) => void): Promise<ChildPass[]> {
  const failed: ChildPass[] = [];
  let done = 0;
  for (const child of list) {
    if (!(await deleteChildPass(child))) failed.push(child);
    done += 1;
    onProgress(done, list.length);
  }
  return failed;
}
