import { SyncError, addToPassBlock, parseCode, type PlayerPass } from '@brett-und-blatt/ui/sync';
import { classAct, mergeKnownClasses, sameKnownClasses, sanitizeKnownClasses, type KnownClass } from './classes';
import { openRescue } from './classLogin';
import { orgAct } from './orgServer';
import { passServer } from './playerPass';
import { storage } from './storage';

/*
 * Mitglieder per Karte eintragen (#816): Die Leitung einer Klasse oder Gruppe scannt die Rettungskarte (oder Klassenkarte)
 * einer Person mit der Kamera oder tippt den Rettungscode ab. Das Gerät öffnet den Pass kurz, übernimmt nur Kennung, Name und
 * Bild, trägt die Person ein und schreibt die Klasse bzw. Gruppe in die Merkliste ihres Passes. Der Rettungscode selbst wird
 * nirgends gespeichert und bleibt nur im Arbeitsspeicher, bis das Fenster zu ist.
 */

/** Nimmt aus einem gelesenen QR-Code den Rettungscode (`#/rettung/<Code>` oder der Code selbst); alles andere wird verworfen. */
export function rescueCodeFromQr(raw: string): string | null {
  const text = raw.trim();
  if (text.length === 0 || text.length > 300) return null;
  const fromLink = /#\/rettung\/([^/?#\s]+)/.exec(text)?.[1];
  if (fromLink) {
    try {
      return parseCode(decodeURIComponent(fromLink));
    } catch {
      return null;
    }
  }
  return parseCode(text);
}

/** Was die Leitung vor dem Eintragen sieht; `pass` bleibt nur im Speicher. */
export interface ScannedPerson {
  name: string;
  avatar: string;
  pass: PlayerPass;
}

/** Öffnet die Karte; wirft eine verständliche Meldung, wenn sie nicht passt. */
export async function readMemberCard(code: string): Promise<ScannedPerson> {
  const { pass } = await openRescue(code);
  if (pass.token === storage.deviceToken()) throw new SyncError('Das ist deine eigene Karte.');
  if (!pass.name.trim()) throw new SyncError('Zu dieser Karte gehört noch kein Name.');
  return { name: pass.name, avatar: pass.avatar, pass };
}

/** Schreibt einen Eintrag in eine Merkliste (Klassen oder Gruppen) des Passes; ohne Passschlüssel (sehr alte Pässe) geht das nicht. */
async function addToList(pass: PlayerPass, block: 'klassenliste' | 'gruppenliste', entry: { code: string; name: string }): Promise<boolean> {
  if (!pass.passKey) return false;
  const value: KnownClass[] = [{ code: entry.code, name: entry.name, at: Date.now() }];
  try {
    await addToPassBlock(pass.passKey, { name: block, value, sanitize: sanitizeKnownClasses, merge: mergeKnownClasses, same: sameKnownClasses }, passServer);
    return true;
  } catch {
    return false;
  }
}

export interface EnrollResult {
  /** War die Person schon Mitglied? */
  already: boolean;
  /** Steht die Klasse bzw. Gruppe jetzt auch in ihrem Pass (sonst muss sie den Code einmal selbst eingeben)? */
  listed: boolean;
}

/** Trägt die gescannte Person in eine Klasse ein, die dieses Gerät leitet. */
export async function enrollInClass(classCode: string, className: string, person: ScannedPerson, membersBefore: number): Promise<EnrollResult> {
  const reply = await classAct(classCode, 'enroll', { who: { token: person.pass.token, name: person.name, avatar: person.avatar } });
  if (!reply.ok) throw new SyncError(reply.error || 'Die Person ließ sich nicht eintragen.');
  const listed = await addToList(person.pass, 'klassenliste', { code: classCode, name: className });
  return { already: reply.view.members.length <= membersBefore, listed };
}

/** Trägt die gescannte Person ohne Rolle in eine Gruppe ein. */
export async function enrollInOrg(orgCode: string, orgName: string, person: ScannedPerson): Promise<EnrollResult> {
  const reply = await orgAct(orgCode, 'enroll', { who: { token: person.pass.token, name: person.name, avatar: person.avatar } });
  if (!reply.ok) throw new SyncError(reply.error || 'Die Person ließ sich nicht eintragen.');
  const listed = await addToList(person.pass, 'gruppenliste', { code: orgCode, name: orgName });
  return { already: reply.added === false, listed };
}
