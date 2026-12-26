// Betreiber-Werkzeug: löscht ein Turnier, löst eine Klasse auf oder spult ein einzelnes Objekt zurück (Spieleserver, Secret OPERATOR_KEY).
// Aufruf:  OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> turnier <Code>
//          OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> klasse <Code mit sechs Emoji>
// Pass löschen:  OPERATOR_KEY=… SPIELERCODE=… RETTUNGSCODE=… node apps/server/scripts/betreiber.mjs <Server-Adresse> pass   (ein Code genügt)
// Zurückspulen (docs/betreiber.md, „Wiederherstellen“), Art = klasse|org|sicherung|welt|baustelle:
//          … betreiber.mjs <Server-Adresse> zeitpunkt <Art> <Kennung> <Zeit>                    nur ansehen
//          … betreiber.mjs <Server-Adresse> zuruecksetzen <Art> <Kennung> <Zeit|Lesezeichen>     mit Rückfrage
// Zeit: 2026-12-24T10:00 (Ortszeit dieses Rechners) oder mit Zeitzone (…Z, …+01:00).
// Der Schlüssel steht nur in der Umgebungsvariable, nie in der Befehlszeile, im Repo oder im Chat.
import { createInterface } from 'node:readline/promises';
import { deletePass, parsePlayerCode, parseRescueCode } from './pass-loeschen.mjs';

const [server, kind, target] = process.argv.slice(2);
const key = process.env.OPERATOR_KEY;
if (server && key && (kind === 'zeitpunkt' || kind === 'zuruecksetzen')) await rewind(...process.argv.slice(4));

if (server && key && kind === 'pass') await removePass();

/** Löscht Sicherungen und Schlösser eines Passes; die Codes kommen aus der Umgebung, nie aus der Befehlszeile. Beendet das Programm. */
async function removePass() {
  const playerCode = process.env.SPIELERCODE ? parsePlayerCode(process.env.SPIELERCODE) : null;
  const rescueCode = process.env.RETTUNGSCODE ? parseRescueCode(process.env.RETTUNGSCODE) : null;
  if ((!playerCode && !rescueCode) || (process.env.SPIELERCODE && !playerCode) || (process.env.RETTUNGSCODE && !rescueCode)) {
    console.error('Bitte SPIELERCODE (vier Emoji) und/oder RETTUNGSCODE (16 Zeichen) als Umgebungsvariable setzen.');
    process.exit(2);
  }
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question('Sicherungen und Schlösser dieses Passes werden unwiderruflich gelöscht. Zum Bestätigen „löschen“ eingeben: ');
  ask.close();
  if (answer.trim() !== 'löschen') {
    console.error('Abgebrochen, nichts geändert.');
    process.exit(1);
  }
  const result = await deletePass({ server, key, playerCode, rescueCode });
  console.log(`${result.deleted} gelöscht, ${result.empty} gab es nicht.`);
  if (rescueCode && !result.readPass) console.log('Zum Rettungscode gab es keinen lesbaren Ausweis: Die Blöcke aus dem Passschlüssel blieben unberührt.');
  if (result.failed.length) console.error(`Fehlgeschlagen: ${result.failed.join(', ')}`);
  process.exit(result.failed.length ? 1 : 0);
}

/** Zeigt ein Lesezeichen oder setzt ein Objekt zurück; beendet das Programm. */
async function rewind(art, id, when) {
  if (!['klasse', 'org', 'sicherung', 'welt', 'baustelle'].includes(art) || !id || !when) {
    console.error(`Aufruf: … ${kind} klasse|org|sicherung|welt|baustelle <Kennung> <Zeit${kind === 'zuruecksetzen' ? '|Lesezeichen' : ''}>`);
    process.exit(2);
  }
  const isTime = /^\d{4}-\d{2}-\d{2}T/.test(when);
  const time = isTime ? new Date(when) : null;
  if ((time && Number.isNaN(time.getTime())) || (!isTime && kind === 'zeitpunkt')) {
    console.error('Die Zeit ist nicht lesbar. Beispiel: 2026-12-24T10:00');
    process.exit(2);
  }
  const url = (action) => `${server.replace(/\/$/, '')}/betreiber/${action}/${art}/${encodeURIComponent(id)}`;
  const headers = { Authorization: `Bearer ${key}` };
  const show = async (response) => {
    console.log(response.status, await response.text());
    process.exit(response.ok ? 0 : 1);
  };
  if (kind === 'zeitpunkt') return show(await fetch(`${url('zeitpunkt')}?zeit=${encodeURIComponent(time.toISOString())}`, { headers }));
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`${art} ${id} wird zurückgesetzt auf ${time ? time.toLocaleString('de-DE') : `Lesezeichen ${when}`}.`);
  console.log('Alles danach Gespeicherte verschwindet, auch bewusst Gelöschtes kommt zurück. Rückgängig geht es nur mit dem Lesezeichen aus der Antwort.');
  const answer = await ask.question('Zum Bestätigen die Kennung noch einmal eingeben: ');
  ask.close();
  if (answer.trim() !== id.trim()) {
    console.error('Abgebrochen, nichts geändert.');
    process.exit(1);
  }
  const body = JSON.stringify({ ...(time ? { zeit: time.toISOString() } : { lesezeichen: when }), bestaetigt: id });
  return show(await fetch(url('zuruecksetzen'), { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body }));
}

if (!server || !['turnier', 'klasse', 'serie', 'org'].includes(kind) || !target || !key) {
  console.error('Aufruf: OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> turnier|klasse|serie|org <Code>\n   oder: SPIELERCODE=… RETTUNGSCODE=… … <Server-Adresse> pass\n   oder: … <Server-Adresse> zeitpunkt|zuruecksetzen klasse|org|sicherung|welt|baustelle <Kennung> <Zeit>');
  process.exit(2);
}
const response = await fetch(`${server.replace(/\/$/, '')}/betreiber/${kind}/${encodeURIComponent(target)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
const text = await response.text();
console.log(response.status, text);
process.exit(response.ok ? 0 : 1);
