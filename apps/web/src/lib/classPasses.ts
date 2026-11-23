import { PLAYER_EMOJIS, PLAYER_SALT, SyncError, createPassLock, createPlayerLock, fetchRemote, hasPassLock, keysFromCode, putRemote, randomCode, randomPassKey, resetPassLock, revokePlayerLock, seal, stretchSecret, type PlayerPass } from '@brett-und-blatt/ui/sync';
import { renderSVG } from 'uqr';
import { classAct } from './classes';
import { classLockName, mergeChildPasses, pickFreePlayerCode, randomLoginEmoji, randomPin, sanitizeChildPasses, type ChildPass, type ChildPasses, type ParsedChildName } from './classPassesCore';
import { classLoginLink } from './classLogin';
import { passServer, passSyncSoon, playerLink } from './playerPass';

/*
 * Klassenausweise (#152): Die Leitung legt mit einer Namensliste auf einmal Pässe für die ganze Klasse an. Jeder bekommt Spielercode und
 * Start-PIN und ist schon Mitglied. Die Liste (mit Rettungscode und Passschlüssel der Kinder) liegt im Pass-Block `klassen` der Leitung,
 * der mit deren Passschlüssel verschlüsselt ist – das ist das „Lehrkraft-Schloss“: Vergisst ein Kind die PIN, setzt die Leitung eine neue.
 */

export const CHILD_PASSES_KEY = 'brett-und-blatt:klassenausweise';

export function loadChildPasses(): ChildPasses {
  try {
    return sanitizeChildPasses(JSON.parse(window.localStorage.getItem(CHILD_PASSES_KEY) ?? 'null'));
  } catch {
    return [];
  }
}
export function saveChildPasses(list: ChildPasses): void {
  try {
    window.localStorage.setItem(CHILD_PASSES_KEY, JSON.stringify(list));
  } catch {
    // ohne Speicher gilt die Liste nur bis zum Neuladen
  }
  passSyncSoon();
}
export { mergeChildPasses, sanitizeChildPasses };

function randomToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Legt einen Ausweis mit Start-PIN für ein Kind an und trägt es in die Klasse ein. */
async function createChildPass(classCode: string, entry: ParsedChildName): Promise<ChildPass> {
  const avatar = entry.avatar ?? PLAYER_EMOJIS[crypto.getRandomValues(new Uint8Array(1))[0]! % PLAYER_EMOJIS.length]!;
  const pass: PlayerPass = { token: randomToken(), name: entry.name, avatar, code: null, passKey: randomPassKey() };
  // Dubletten-Prüfung beim Spielercode (#152): Vor dem Anlegen prüfen, ob der gezogene Code schon ein Schloss hat
  const playerCode = await pickFreePlayerCode(
    () => createPlayerLock(passServer, pass),
    (candidate) => hasPassLock(passServer, candidate),
    (candidate) => revokePlayerLock(passServer, candidate),
  );
  const withCode: PlayerPass = { ...pass, code: playerCode };
  // Rettungscode des Kindes: der Ausweis als Block der gemeinsamen Sicherung, wie bei einem eigenen Pass.
  let syncCode = '';
  for (let attempt = 0; attempt < 3 && !syncCode; attempt++) {
    const candidate = randomCode();
    const keys = await keysFromCode(candidate, PLAYER_SALT);
    if (await fetchRemote(passServer, keys.id)) continue;
    if (await putRemote(passServer, keys.id, await seal(keys, { v: 1, player: withCode }), 0)) syncCode = candidate;
  }
  if (!syncCode) throw new SyncError('Kein freier Rettungscode gefunden. Noch einmal versuchen.');
  const pin = randomPin();
  await createPassLock(passServer, playerCode, await stretchSecret(playerCode, pin), syncCode, withCode);
  await revokePlayerLock(passServer, playerCode).catch(() => undefined);
  const reply = await classAct(classCode, 'enroll', { who: { token: pass.token, name: entry.name, avatar } });
  if (!reply.ok) throw new SyncError(reply.error || 'Das Kind ließ sich nicht in die Klasse eintragen.');
  return { classCode, name: entry.name, avatar, playerCode, syncCode, passKey: pass.passKey!, token: pass.token, pin, at: Date.now() };
}

/** Legt für jeden Namen einen Klassenausweis an; meldet nach jedem Kind den Stand. Fehler beenden den Lauf, Fertiges bleibt gespeichert. */
export async function createClassPasses(
  classCode: string,
  names: readonly (string | ParsedChildName)[],
  onProgress: (done: number, total: number) => void,
): Promise<{ created: ChildPass[]; error?: string }> {
  const created: ChildPass[] = [];
  try {
    for (const raw of names) {
      const entry: ParsedChildName = typeof raw === 'string' ? { name: raw } : raw;
      // Gleich mit Klassen-Login (#733): Gesicht antippen und vier Emoji statt Spielercode und PIN.
      const child = await setupChildLogin(await createChildPass(classCode, entry));
      created.push(child);
      saveChildPasses(mergeChildPasses(loadChildPasses(), [child]));
      onProgress(created.length, names.length);
    }
    return { created };
  } catch (error) {
    return { created, error: error instanceof SyncError ? error.message : 'Das hat nicht geklappt. Später noch einmal versuchen.' };
  }
}

const randomLogin = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Klassen-Login für ein Kind einrichten oder neue Emoji vergeben (#733): Schloss `klasse:<Code>:<Kennung>` mit den vier Emoji als
 * Geheimzahl (Inhalt: Ausweis mit Passschlüssel), Anmeldekennung in der Klasse eintragen. `newEmoji`: andere Emoji als bisher.
 */
export async function setupChildLogin(child: ChildPass, newEmoji = false): Promise<ChildPass> {
  const login = child.login ?? randomLogin();
  const taken = new Set(loadChildPasses().filter((c) => c.classCode === child.classCode && c.token !== child.token && c.emoji).map((c) => c.emoji!));
  const emoji = !newEmoji && child.emoji ? child.emoji : randomLoginEmoji(PLAYER_EMOJIS, taken);
  const name = classLockName(child.classCode, login);
  const pass: PlayerPass = { token: child.token, name: child.name, avatar: child.avatar, code: child.playerCode, passKey: child.passKey };
  const secrets = await stretchSecret(name, emoji);
  if (await hasPassLock(passServer, name)) await resetPassLock(passServer, name, child.syncCode, secrets, pass);
  else await createPassLock(passServer, name, secrets, child.syncCode, pass);
  const reply = await classAct(child.classCode, 'login', { member: child.token, login });
  if (!reply.ok) throw new SyncError(reply.error || 'Die Anmeldung ließ sich in der Klasse nicht eintragen.');
  const next: ChildPass = { ...child, login, emoji, at: Date.now() };
  saveChildPasses(mergeChildPasses(loadChildPasses(), [next]));
  return next;
}

/** Klassen-Login für alle Kinder einer Klasse, die noch keinen haben (Klassenausweise aus der Zeit vor #733). */
export async function setupMissingLogins(classCode: string, onProgress: (done: number, total: number) => void): Promise<{ done: number; error?: string }> {
  const missing = loadChildPasses().filter((c) => c.classCode === classCode && !c.login);
  let done = 0;
  try {
    for (const child of missing) {
      await setupChildLogin(child);
      done += 1;
      onProgress(done, missing.length);
    }
    return { done };
  } catch (error) {
    return { done, error: error instanceof SyncError ? error.message : 'Das hat nicht geklappt. Später noch einmal versuchen.' };
  }
}

/** Setzt für ein Kind mit der Rettungskarte (Lehrkraft-Schloss) eine neue Start-PIN. */
export async function resetChildPin(entry: ChildPass): Promise<ChildPass> {
  const pin = randomPin();
  const pass: PlayerPass = { token: entry.token, name: entry.name, avatar: entry.avatar, code: entry.playerCode, passKey: entry.passKey };
  await resetPassLock(passServer, entry.playerCode, entry.syncCode, await stretchSecret(entry.playerCode, pin), pass);
  const next = { ...entry, pin, at: Date.now() };
  saveChildPasses(mergeChildPasses(loadChildPasses(), [next]));
  return next;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** Druckansicht: je Kind eine Karte von 5 cm Höhe (zwei nebeneinander, fünf Reihen je A4-Seite) mit Bild, Name, QR-Code (Spielercode) und Start-PIN. Nichts davon geht an einen Server. */
export function printChildCards(entries: readonly ChildPass[], className: string): void {
  const win = window.open('', '_blank', 'width=900,height=1000');
  if (!win) return;
  const cards = entries
    .map((e) => {
      // Mit Klassen-Login (#733): QR-Code führt zur Gesichterliste der Klasse, das Kind merkt sich nur die vier Bilder.
      if (e.emoji) {
        const qr = renderSVG(classLoginLink(e.classCode), { border: 1, whiteColor: '#ffffff', blackColor: '#000000' });
        return `<div class="card"><div class="qr">${qr}</div><div class="info"><div class="name"><span class="av">${escape(e.avatar)}</span>${escape(e.name)}</div>
<div class="row">Deine Bilder</div><div class="code">${escape(e.emoji)}</div><div class="small">Klasse ${escape(className)}: QR-Code scannen, Gesicht antippen, Bilder eingeben · spiele.lipponer.de</div></div></div>`;
      }
      const qr = renderSVG(playerLink(e.playerCode), { border: 1, whiteColor: '#ffffff', blackColor: '#000000' });
      return `<div class="card"><div class="qr">${qr}</div><div class="info"><div class="name"><span class="av">${escape(e.avatar)}</span>${escape(e.name)}</div>
<div class="row">Code <span class="code">${escape(e.playerCode)}</span></div><div class="row">PIN <span class="pin">${escape(e.pin)}</span></div><div class="small">Brett &amp; Blatt · spiele.lipponer.de · ${escape(className)}</div></div></div>`;
    })
    .join('');
  win.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Klassenausweise – ${escape(className)}</title>
<style>@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font:11pt system-ui,sans-serif;margin:0;color:#000}.grid{display:grid;grid-template-columns:repeat(2,95mm);grid-auto-rows:50mm}
.card{display:flex;align-items:center;gap:3mm;height:50mm;padding:3mm;border:0.3mm dashed #000;break-inside:avoid}.qr{flex:none;width:34mm;height:34mm}.qr svg{width:100%;height:100%;display:block}.info{min-width:0;display:flex;flex-direction:column;gap:1.5mm}
.name{display:flex;align-items:center;gap:2mm;font-size:14pt;font-weight:bold;overflow-wrap:anywhere}.av{font-size:20pt}.row{font-size:10pt}.code{font-size:15pt;letter-spacing:.05em}.pin{font:bold 15pt monospace;letter-spacing:.1em}.small{font-size:6.5pt;color:#444}</style></head>
<body><div class="grid">${cards}</div><script>window.onload=function(){window.print()}</script></body></html>`);
  win.document.close();
}
