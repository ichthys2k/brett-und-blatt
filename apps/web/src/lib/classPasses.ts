import { PLAYER_EMOJIS, PLAYER_SALT, SyncError, createPassLock, createPlayerLock, fetchRemote, formatCode, hasPassLock, keysFromCode, putRemote, randomCode, randomPassKey, removePassLock, resetPassLock, revokePlayerLock, revokeRemote, seal, stretchSecret, LockTakenError, type PlayerPass } from '@brett-und-blatt/ui/sync';
import { renderSVG } from 'uqr';
import { classAct } from './classes';
import { CHILD_PASSES_MAX, aliasFiles, assignAliases, childPassRoomProblem, classLockName, mergeChildPasses, pickFreePlayerCode, randomLoginEmoji, randomPin, sanitizeChildPasses, type ChildPass, type ChildPasses, type ParsedChildName } from './classPassesCore';
import { passData, rescueLink } from './classLogin';
import type { TransferPass } from './passes';
import { passServer, passSyncSoon } from './playerPass';

/*
 * Klassenausweise (#152): Die Leitung legt mit einer Namensliste auf einmal Pässe für die ganze Klasse an. Jeder bekommt Spielercode und
 * Start-PIN und ist schon Mitglied. Die Liste (mit Rettungscode und Passschlüssel der Kinder) liegt im Pass-Block `klassen` der Leitung,
 * der mit deren Passschlüssel verschlüsselt ist – das ist das „Lehrkraft-Schloss“: Vergisst ein Kind die PIN, setzt die Leitung eine neue.
 */

export const CHILD_PASSES_KEY = 'brett-und-blatt:klassenausweise';

/** Die Liste samt Vermerken gelöschter Ausweise – nur fürs Speichern und Abgleichen. */
export function loadAllChildPasses(): ChildPasses {
  try {
    return sanitizeChildPasses(JSON.parse(window.localStorage.getItem(CHILD_PASSES_KEY) ?? 'null'));
  } catch {
    return [];
  }
}
/** Die Ausweise, die es noch gibt. */
export function loadChildPasses(): ChildPasses {
  return loadAllChildPasses().filter((c) => !c.gone);
}

export function saveChildPasses(list: ChildPasses): void {
  try {
    // Vermerke gelöschter Ausweise gehen beim Speichern nie verloren.
    const gone = loadAllChildPasses().filter((c) => c.gone);
    window.localStorage.setItem(CHILD_PASSES_KEY, JSON.stringify(mergeChildPasses(gone, list)));
  } catch {
    // ohne Speicher gilt die Liste nur bis zum Neuladen
  }
  passSyncSoon();
}
export { mergeChildPasses, sanitizeChildPasses };

function randomToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Schreibt den Ausweis neu unter einen vorhandenen Rettungscode (nach dem Ziehen des endgültigen Spielercodes). */
async function replaceRescue(syncCode: string, pass: PlayerPass): Promise<void> {
  const keys = await keysFromCode(syncCode, PLAYER_SALT);
  const remote = await fetchRemote(passServer, keys.id);
  await putRemote(passServer, keys.id, await seal(keys, { v: 1, player: pass }), remote?.rev ?? 0);
}

/** Neuer Rettungscode: legt den Ausweis unter einem freien Code als Block der gemeinsamen Sicherung ab. */
async function freshRescueCode(pass: PlayerPass): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = randomCode();
    const keys = await keysFromCode(candidate, PLAYER_SALT);
    // 80 Bit Zufall: ein vergebener Code ist praktisch ausgeschlossen. Schreiben mit Stand 0 scheitert dann mit 409 – ohne
    // vorheriges Nachsehen, das beim Server als Fehlversuch zählen würde.
    if (await putRemote(passServer, keys.id, await seal(keys, { v: 1, player: pass }), 0)) return candidate;
  }
  throw new SyncError('Kein freier Rettungscode gefunden. Noch einmal versuchen.');
}

/** Legt einen Ausweis mit Start-PIN für ein Kind an und trägt es in die Klasse ein. */
async function createChildPass(classCode: string, entry: ParsedChildName): Promise<ChildPass> {
  const avatar = entry.avatar ?? PLAYER_EMOJIS[crypto.getRandomValues(new Uint8Array(1))[0]! % PLAYER_EMOJIS.length]!;
  const pass: PlayerPass = { token: randomToken(), name: entry.name, avatar, code: null, passKey: randomPassKey() };
  // Kein Nachsehen „ist der Code frei?“ – jedes „gibt es nicht“ zählt beim Server als Fehlversuch, und bei einer ganzen Klasse
  // wären das schnell mehr als erlaubt. Stattdessen direkt anlegen; ist ein Schloss schon vergeben (409), den nächsten Code nehmen.
  const pin = randomPin();
  let playerCode = '';
  let syncCode = '';
  for (let attempt = 0; attempt < 5 && !playerCode; attempt++) {
    const candidate = await createPlayerLock(passServer, pass);
    const withCandidate: PlayerPass = { ...pass, code: candidate };
    // Rettungscode des Kindes: der Ausweis als Block der gemeinsamen Sicherung, wie bei einem eigenen Pass.
    if (!syncCode) syncCode = await freshRescueCode(withCandidate);
    try {
      await createPassLock(passServer, candidate, await stretchSecret(candidate, pin), syncCode, withCandidate);
      playerCode = candidate;
    } catch (error) {
      await revokePlayerLock(passServer, candidate).catch(() => undefined);
      if (!(error instanceof LockTakenError)) throw error;
    }
  }
  if (!playerCode) throw new SyncError('Kein freier Spielercode gefunden. Noch einmal versuchen.');
  const withCode: PlayerPass = { ...pass, code: playerCode };
  if (syncCode) await replaceRescue(syncCode, withCode);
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
  // Vor dem ersten Kind: Passen alle Ausweise noch auf diesen Pass? Sonst entstünden am Server Kinder ohne aufbewahrten Ausweis.
  const noRoom = childPassRoomProblem(loadChildPasses().length, names.length);
  if (noRoom) return { created, error: noRoom };
  try {
    for (const raw of names) {
      const entry: ParsedChildName = typeof raw === 'string' ? { name: raw } : raw;
      // Die Liste kann inzwischen gewachsen sein (anderes Gerät, zweiter Reiter).
      const full = childPassRoomProblem(loadChildPasses().length, 1);
      if (full) throw new SyncError(`Dieser Pass kann höchstens ${CHILD_PASSES_MAX} Klassenausweise aufbewahren. Die übrigen Kinder wurden nicht angelegt.`);
      // Gleich mit Klassen-Login (#733): Gesicht antippen und vier Emoji statt Spielercode und PIN.
      const child = await setupChildLogin(await createChildPass(classCode, entry));
      created.push(child);
      saveChildPasses(mergeChildPasses(loadChildPasses(), [child]));
      // Steht der Ausweis wirklich auf dem Gerät? Bei vollem Speicher gäbe es ihn sonst nur bis zum Neuladen.
      if (!loadChildPasses().some((c) => c.token === child.token)) throw new SyncError(`Der Ausweis von ${child.name} ließ sich auf diesem Gerät nicht speichern (Speicher voll). Bitte die Karten jetzt drucken und aufbewahren, dann Platz schaffen; weitere Kinder wurden nicht angelegt.`);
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
  // Ohne Nachsehen (zählt sonst als Fehlversuch): Mit Anmeldekennung gibt es das Schloss schon, sonst neu anlegen.
  if (child.login) await resetPassLock(passServer, name, child.syncCode, secrets, pass);
  else {
    try {
      await createPassLock(passServer, name, secrets, child.syncCode, pass);
    } catch (error) {
      if (!(error instanceof LockTakenError)) throw error;
      await resetPassLock(passServer, name, child.syncCode, secrets, pass);
    }
  }
  const reply = await classAct(child.classCode, 'login', { member: child.token, login });
  if (!reply.ok) throw new SyncError(reply.error || 'Die Anmeldung ließ sich in der Klasse nicht eintragen.');
  const next: ChildPass = { ...child, login, emoji, at: Date.now() };
  saveChildPasses(mergeChildPasses(loadChildPasses(), [next]));
  return next;
}

/**
 * Neue Klassenkarte (#734, Karte verloren oder weitergegeben): neuer Rettungscode, die alte Karte gilt sofort nicht mehr.
 * Die Schlösser hängen an der Rettungskarte (Zurücksetzen); das Klassen-Schloss wird mit dem neuen Code neu angelegt, das
 * Spielercode-Schloss aus der Zeit vor #733 entfällt. Wer die alte Karte schon eingelöst hat, behält, was er hat – den
 * Passschlüssel tauscht eine neue Karte nicht.
 */
export async function newChildCard(child: ChildPass): Promise<ChildPass> {
  const pass: PlayerPass = { token: child.token, name: child.name, avatar: child.avatar, code: child.playerCode, passKey: child.passKey };
  const syncCode = await freshRescueCode(pass);
  const oldProof = { syncCode: child.syncCode };
  await removePassLock(passServer, child.playerCode, oldProof).catch(() => undefined);
  if (child.login && child.emoji) {
    const name = classLockName(child.classCode, child.login);
    await removePassLock(passServer, name, oldProof).catch(() => undefined);
    await createPassLock(passServer, name, await stretchSecret(name, child.emoji), syncCode, pass);
  }
  await revokeRemote(passServer, (await keysFromCode(child.syncCode, PLAYER_SALT)).id);
  const next: ChildPass = { ...child, syncCode, at: Date.now() };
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

/**
 * Klassenkarten (#734): Scheckkartenformat (ISO/IEC 7810 ID-1, 85,6 × 54 mm), zehn je A4 (2 × 5) mit Schnittmarken. Jede Karte ist
 * zugleich die Rettungskarte: Gesicht, Name, die vier Bilder zum Merken und ein QR-Code mit dem Rettungscode, der den ganzen Pass
 * öffnet (`#/rettung/<Code>`). Nichts davon geht an einen Server.
 */
export function printChildCards(entries: readonly ChildPass[], className: string): void {
  const win = window.open('', '_blank', 'width=900,height=1000');
  if (!win) return;
  const cards = entries
    .map((e) => {
      const qr = renderSVG(rescueLink(e.syncCode), { border: 1, whiteColor: '#ffffff', blackColor: '#000000' });
      const secret = e.emoji
        ? `<div class="label">Deine Bilder</div><div class="emoji">${escape(e.emoji)}</div>`
        : `<div class="label">Spielercode und PIN</div><div class="emoji">${escape(e.playerCode)}</div><div class="pin">PIN ${escape(e.pin)}</div>`;
      return `<div class="card"><div class="top"><span class="av">${escape(e.avatar)}</span><span class="name">${escape(e.name)}</span><span class="cls">${escape(className)}</span></div>
<div class="body"><div class="qr">${qr}</div><div class="info">${secret}<div class="rescue">Rettungscode<br><b>${escape(formatCode(e.syncCode))}</b></div></div></div>
<div class="foot">QR-Code scannen öffnet deinen Pass · spiele.lipponer.de · Karte gut aufheben</div></div>`;
    })
    .join('');
  win.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Klassenkarten – ${escape(className)}</title>
<style>@page{size:A4;margin:8mm 15mm}*{box-sizing:border-box}body{font:9pt system-ui,sans-serif;margin:0;color:#000}
.note{font-size:7pt;margin:0 0 2mm}.grid{display:grid;grid-template-columns:repeat(2,85.6mm);grid-auto-rows:54mm;gap:0}
.card{width:85.6mm;height:54mm;padding:2.5mm 3mm;border:0.2mm dashed #888;break-inside:avoid;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
.top{display:flex;align-items:center;gap:2mm}.av{font-size:15pt}.name{font-size:12pt;font-weight:bold;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cls{font-size:7pt;color:#444}
.body{display:flex;gap:3mm;align-items:center}.qr{flex:none;width:28mm;height:28mm}.qr svg{width:100%;height:100%;display:block}
.info{display:flex;flex-direction:column;gap:1mm;min-width:0}.label{font-size:7pt;color:#444;text-transform:uppercase;letter-spacing:.05em}.emoji{font-size:17pt;letter-spacing:.08em}.pin{font:bold 11pt monospace}
.rescue{font-size:6.5pt;color:#333}.rescue b{font:bold 8pt monospace;letter-spacing:.03em}.foot{font-size:6pt;color:#555}</style></head>
<body><p class="note">Klassenkarten ${escape(className)} – Scheckkartenformat, an den gestrichelten Linien ausschneiden. Dieser Bogen öffnet die Pässe der Klasse: im Lehrerzimmer verwahren, Reste schreddern.</p><div class="grid">${cards}</div><script>window.onload=function(){window.print()}</script></body></html>`);
  win.document.close();
}

/** Der Pass eines Kindes zum Übertragen per Kopplung (#735): Ausweis mit Passschlüssel, Rettungscode als Verbindung zur Sicherung. */
export function childTransfer(child: ChildPass): TransferPass {
  const pass: PlayerPass = { token: child.token, name: child.name, avatar: child.avatar, code: child.playerCode, passKey: child.passKey };
  return {
    entry: { name: child.name, avatar: child.avatar, hasCode: true },
    data: { ...passData(pass), 'brett-und-blatt:farbensortierer:sicherung': JSON.stringify({ code: child.syncCode, lastSync: 0, passkeys: [] }) },
  };
}

/**
 * Pseudonyme für Noten (#747): gibt allen Kindern der Klasse ohne Pseudonym eines, speichert es (reist verschlüsselt im Pass
 * der Lehrkraft mit) und liefert die zwei Dateien. Nichts davon geht an den Server.
 */
export function exportAliases(classCode: string): { mapping: string; aliases: string; count: number } {
  const list = loadChildPasses();
  const changed = assignAliases(list, classCode, Date.now());
  const merged = changed.length > 0 ? mergeChildPasses(list, changed) : list;
  if (changed.length > 0) saveChildPasses(merged);
  return { ...aliasFiles(merged, classCode), count: merged.filter((c) => c.classCode === classCode).length };
}
