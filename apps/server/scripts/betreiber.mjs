// Betreiber-Werkzeug: löscht ein Turnier, löst eine Klasse auf oder spult ein einzelnes Objekt zurück (Spieleserver, Secret OPERATOR_KEY).
// Aufruf:  OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> turnier <Code>
//          OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> klasse <Code mit sechs Emoji>
// Pass löschen:  OPERATOR_KEY=… SPIELERCODE=… RETTUNGSCODE=… node apps/server/scripts/betreiber.mjs <Server-Adresse> pass   (ein Code genügt)
// Zurückspulen (docs/betreiber.md, „Wiederherstellen“), Art = klasse|org|sicherung|welt|baustelle|gruppe|abbauberg|stadt:
//          … betreiber.mjs <Server-Adresse> zeitpunkt <Art> <Kennung> <Zeit>                    nur ansehen
//          … betreiber.mjs <Server-Adresse> zuruecksetzen <Art> <Kennung> <Zeit|Lesezeichen>     mit Rückfrage
// Zeit: 2026-12-24T10:00 (Ortszeit dieses Rechners) oder mit Zeitzone (…Z, …+01:00).
// Daten eines ausgeschalteten Schalters löschen (docs/betreiber.md, „Daten ausgeschalteter Funktionen löschen“), immer erst Probelauf, dann Rückfrage:
//          … betreiber.mjs <Server-Adresse> aufraeumen <Schalter>                    alles (bei Klassen-Schaltern mit CLOUDFLARE_API_TOKEN, nur Leserecht)
//          … betreiber.mjs <Server-Adresse> aufraeumen <Schalter> <Klassencode>      nur diese Klasse
// Gemeinsamer Abbauberg (docs/betreiber.md, „Abbauberg“): … betreiber.mjs <Server-Adresse> abbauberg <Kennung> stand|zuruecksetzen
// Der Schlüssel steht nur in der Umgebungsvariable, nie in der Befehlszeile, im Repo oder im Chat.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { deletePass, parsePlayerCode, parseRescueCode } from './pass-loeschen.mjs';

const [server, kind, target] = process.argv.slice(2);
const key = process.env.OPERATOR_KEY;
if (server && key && (kind === 'zeitpunkt' || kind === 'zuruecksetzen')) await rewind(...process.argv.slice(4));

if (server && key && kind === 'abbauberg' && ['stand', 'zuruecksetzen'].includes(process.argv[5])) {
  const response = await fetch(`${server.replace(/\/$/, '')}/betreiber/abbauberge/${encodeURIComponent(target)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: process.argv[5] }),
  });
  console.log(response.status, await response.text());
  process.exit(response.ok ? 0 : 1);
}

if (server && key && kind === 'aufraeumen') await cleanup(target, process.argv[5]);

/** Kennungen aller Klassen mit Daten, von Cloudflare aufgelistet: Der Spieleserver selbst kann seine Speicher nicht aufzählen. */
async function classIds() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    console.error('Für alle Klassen fehlt CLOUDFLARE_API_TOKEN (Leserecht „Workers Scripts“, siehe docs/betreiber.md). Eine einzelne Klasse geht mit ihrem Code dahinter.');
    process.exit(2);
  }
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const [account, script] = [/"account_id":\s*"([0-9a-f]{32})"/, /"name":\s*"([^"]+)"/].map((pattern) => pattern.exec(config)[1]);
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/durable_objects/namespaces`;
  const get = async (url) => {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.success) {
      console.error('Cloudflare antwortet nicht wie erwartet:', response.status, JSON.stringify(body.errors ?? []));
      process.exit(1);
    }
    return body;
  };
  const spaces = (await get(`${base}?per_page=1000`)).result.filter((space) => space.class === 'ClassRoom' && space.script === script);
  if (spaces.length !== 1) {
    console.error(`Der Speicher der Klassen ist bei Cloudflare nicht eindeutig zu finden (${spaces.length} Treffer).`);
    process.exit(1);
  }
  const ids = [];
  for (let cursor = ''; ; ) {
    const page = await get(`${base}/${spaces[0].id}/objects?limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    ids.push(...page.result.filter((object) => object.hasStoredData).map((object) => object.id));
    cursor = page.result_info?.cursor ?? '';
    if (!cursor || page.result.length === 0) return ids;
  }
}

/** Zählt, was ein ausgeschalteter Schalter hinterlassen hat, und löscht es nach Rückfrage; beendet das Programm. */
async function cleanup(feature, code) {
  if (!feature || !/^[a-z-]+$/.test(feature)) {
    console.error('Aufruf: … aufraeumen <Schalter> [Klassencode]');
    process.exit(2);
  }
  const call = async (body) => {
    const response = await fetch(`${server.replace(/\/$/, '')}/betreiber/aufraeumen/${feature}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, value: await response.json().catch(() => ({})) };
  };
  const stop = (answer) => {
    console.error(answer.status, answer.value.hinweis ?? '', JSON.stringify(answer.value));
    process.exit(1);
  };
  // Ohne Ziel sagt der Server bei Klassen-Schaltern „ziel“; alle anderen Fehler (Schalter an, unbekannt) kommen so vor der langen Liste.
  let batches = [code ? { klasse: code } : {}];
  let first = await call(batches[0]);
  if (first.value.error === 'ziel' && !code) {
    const ids = await classIds();
    console.log(`${ids.length} Klassen gefunden.`);
    batches = [];
    for (let i = 0; i < ids.length; i += 50) batches.push({ klassen: ids.slice(i, i + 50) });
    first = null;
  }
  const found = [];
  for (const batch of batches) {
    const answer = first ?? (await call(batch));
    if (answer.status !== 200) stop(answer);
    found.push({ batch, value: answer.value });
  }
  const total = (field) => found.reduce((sum, { value }) => sum + (value[field] ?? 0), 0);
  const count = total('eintraege');
  console.log(`Probelauf „${feature}“: ${count} Einträge an ${total('speicher')} Stellen.`);
  if (total('ausgelassen')) console.log(`${total('ausgelassen')} Klassen stehen auf der Testliste und bleiben unberührt.`);
  if (total('fehlt')) console.log(`${total('fehlt')} Speicher enthalten keine Klasse (mehr).`);
  if (count === 0) {
    console.log('Nichts zu löschen.');
    process.exit(0);
  }
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(`Zum endgültigen Löschen „${feature} ${count}“ eingeben: `);
  ask.close();
  if (answer.trim() !== `${feature} ${count}`) {
    console.error('Abgebrochen, nichts gelöscht.');
    process.exit(1);
  }
  let deleted = 0;
  for (const { batch, value } of found) {
    if (!value.eintraege) continue;
    const done = await call({ ...batch, loeschen: true, bestaetigt: `${feature} ${value.eintraege}` });
    deleted += done.value.geloescht ?? 0;
    if (done.status !== 200) {
      console.error(`Bis hierher gelöscht: ${deleted} von ${count}. Der Aufruf lässt sich wiederholen.`);
      stop(done);
    }
  }
  console.log(`Gelöscht: ${deleted} Einträge.`);
  process.exit(0);
}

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
  if (!['klasse', 'org', 'sicherung', 'welt', 'baustelle', 'gruppe', 'abbauberg', 'stadt'].includes(art) || !id || !when) {
    console.error(`Aufruf: … ${kind} klasse|org|sicherung|welt|baustelle|gruppe|abbauberg|stadt <Kennung> <Zeit${kind === 'zuruecksetzen' ? '|Lesezeichen' : ''}>`);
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
  console.error('Aufruf: OPERATOR_KEY=… node apps/server/scripts/betreiber.mjs <Server-Adresse> turnier|klasse|serie|org <Code>\n   oder: SPIELERCODE=… RETTUNGSCODE=… … <Server-Adresse> pass\n   oder: … <Server-Adresse> zeitpunkt|zuruecksetzen klasse|org|sicherung|welt|baustelle|gruppe|abbauberg <Kennung> <Zeit>\n   oder: … <Server-Adresse> aufraeumen <Schalter> [Klassencode]\n   oder: … <Server-Adresse> abbauberg <Kennung> stand|zuruecksetzen');
  process.exit(2);
}
const response = await fetch(`${server.replace(/\/$/, '')}/betreiber/${kind}/${encodeURIComponent(target)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
const text = await response.text();
console.log(response.status, text);
process.exit(response.ok ? 0 : 1);
