// Teil von `betreiber.mjs … pass`: rechnet aus Spielercode und Rettungscode die Kennungen aus und löscht Sicherungen und Schlösser.
// Gleiche Rechnung wie `packages/ui/src/sync/` (`crypto.ts`, `lock.ts`, `player.ts`, `pass.ts`); `apps/server/test/pass-loeschen.test.ts`
// vergleicht beides.

const enc = new TextEncoder();
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PLAYER_EMOJIS = ['🐶', '🐱', '🦊', '🐻', '🐸', '🐧', '🦄', '🐢', '🍎', '🍌', '🍓', '🍕', '🌈', '⭐', '🚀', '🎈'];

export const RESCUE_SALTS = {
  narrenhof: 'brett-und-blatt/narrenhof-sicherung/v1',
  drachenspiel: 'brett-und-blatt/drachenspiel-sicherung/v1',
  ausweis: 'brett-und-blatt/spieler-sicherung/v1',
};

export const BLOCK_NAMES = [
  'album', 'arbeitsblaetter', 'aufbau-gruppen', 'bibliothek', 'brezelbach', 'chronik', 'drachenei', 'drachenspiel', 'einstellungen', 'freunde', 'freundeswelten',
  'geschichten', 'gruppenliste', 'hof', 'inventar', 'ki', 'klassen', 'klassenliste', 'klassenpakete', 'klassenschluessel', 'lernen',
  'lob', 'narrenhof', 'paketarchive', 'paketteilen', 'partiebuch', 'pferd', 'pokale', 'quests', 'stickerbuch', 'stunden', 'tafelrunde-rang', 'vr-partien', 'welten', 'welten-geteilt',
];

/** Blöcke, deren Stand in Teilblöcke `<Name>-teil-<Nummer>` wachsen darf (`packages/ui/src/sync/parts.ts`). */
export const PART_BLOCK_NAMES = ['bibliothek', 'lernen'];
const PARTS_MAX = 1024;

/** Spielercode: vier Emoji oder ein früherer Code aus vier Wörtern; sonst null. */
export function parsePlayerCode(input) {
  const text = String(input ?? '').trim().normalize('NFC');
  const emojis = Array.from(text.replace(/[\s‍︎️-]/g, ''));
  if (emojis.length === 4 && emojis.every((e) => PLAYER_EMOJIS.includes(e))) return emojis.join('');
  const words = text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  return words.length === 4 ? words.map((w) => w[0].toUpperCase() + w.slice(1)).join('-') : null;
}

export function parseRescueCode(input) {
  const code = String(input ?? '').toUpperCase().replace(/[\s\-_.]/g, '');
  return code.length === 16 && [...code].every((ch) => CODE_ALPHABET.includes(ch)) ? code : null;
}

async function derive(secret, salt) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode(info) });
  const id = Array.from(new Uint8Array(await crypto.subtle.deriveBits(params('code/kennung'), base, 128)), (b) => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.deriveKey(params('code/schluessel'), base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return { id, key };
}

export const playerCodeIds = async (code) => ({
  backup: (await derive(enc.encode(code), 'brett-und-blatt/spielercode/v1')).id,
  lock: (await derive(enc.encode(code), 'brett-und-blatt/schloss/v1')).id,
});

export const rescueKeys = (code, salt) => derive(enc.encode(code), salt);

export const passBlockId = async (passKey, name) => (await derive(Uint8Array.from(Buffer.from(passKey, 'base64url')), `brett-und-blatt/pass/${name}/v1`)).id;

/** Zustand einer Sicherung über einen Schreibkonflikt (PUT mit unmöglichem Stand): Inhalt, `gone` (schon gelöscht) oder `null` (nie angelegt). */
async function peek(server, id, send) {
  const res = await send(`${server}/sicherung/${id}?client=betreiber`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: 'AAAA', rev: Number.MAX_SAFE_INTEGER }) });
  if (res.status === 410) return 'gone';
  if (res.status !== 409) throw new Error(String(res.status));
  const { data } = await res.json();
  return typeof data === 'string' ? data : null;
}

/** Kennungen der vorhandenen Teile eines Blocks; sie sind lückenlos nummeriert, schon gelöschte zählen mit. */
async function partIds(server, passKey, name, send) {
  const ids = [];
  for (let i = 0; i < PARTS_MAX; i++) {
    const id = await passBlockId(passKey, `${name}-teil-${i}`);
    const found = await peek(server, id, send);
    if (found === null) break;
    if (found !== 'gone') ids.push(id);
  }
  return ids;
}

/**
 * Passschlüssel und Spielercode aus dem Ausweis-Block. Gelesen wird wie in der Erweiterung über einen Schreibkonflikt
 * (PUT mit unmöglichem Stand, `?client=`), weil GET nur Webseiten dürfen. `null`: kein lesbarer Ausweis.
 */
async function readPass(server, rescue, send) {
  const keys = await rescueKeys(rescue, RESCUE_SALTS.ausweis);
  const data = await peek(server, keys.id, send).catch(() => null);
  if (data === null || data === 'gone') return null;
  try {
    const bytes = Buffer.from(data, 'base64');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: enc.encode(keys.id) }, keys.key, bytes.subarray(12));
    const player = JSON.parse(new TextDecoder().decode(plain)).player;
    return { passKey: /^[A-Za-z0-9_-]{43}$/.test(player?.passKey) ? player.passKey : null, code: player?.code ? parsePlayerCode(player.code) : null };
  } catch {
    return null;
  }
}

/**
 * Löscht alles, was sich aus den Codes ableiten lässt. `send` ist `fetch`. Liefert Zahl und Fehlschläge; der Ausweis-Block
 * fällt zuletzt und nur, wenn alles andere geklappt hat, damit ein zweiter Lauf noch an den Passschlüssel kommt.
 */
export async function deletePass({ server, key, playerCode, rescueCode, send = fetch }) {
  const base = server.replace(/\/$/, '');
  const found = rescueCode ? await readPass(base, rescueCode, send) : null;
  const codes = [...new Set([playerCode, found?.code].filter(Boolean))];
  const targets = [];
  if (found?.passKey) for (const name of BLOCK_NAMES) targets.push(['sicherung', await passBlockId(found.passKey, name), name]);
  for (const code of codes) {
    const ids = await playerCodeIds(code);
    targets.push(['sicherung', ids.backup, 'spielercode'], ['schloss', ids.lock, 'schloss']);
  }
  if (rescueCode) for (const [name, salt] of Object.entries(RESCUE_SALTS)) targets.push(['sicherung', (await rescueKeys(rescueCode, salt)).id, name]);
  const result = { deleted: 0, empty: 0, failed: [], readPass: Boolean(found) };
  if (found?.passKey) {
    for (const name of PART_BLOCK_NAMES) {
      try {
        // Vor dem Ausweis, der am Ende der Liste steht.
        targets.unshift(...(await partIds(base, found.passKey, name, send)).map((id) => ['sicherung', id, `${name} (Teil)`]));
      } catch (error) {
        result.failed.push(`${name}: Teile nicht gefunden (${error instanceof Error ? error.message : error})`);
      }
    }
  }
  for (const [kind, id, name] of targets) {
    if (name === 'ausweis' && result.failed.length > 0) {
      result.failed.push('ausweis (bleibt für den nächsten Lauf)');
      continue;
    }
    const res = await send(`${base}/betreiber/${kind}/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
    if (res.status === 200) result.deleted++;
    else if (res.status === 404 && (await res.json().catch(() => ({}))).ok === false) result.empty++;
    else result.failed.push(`${name} (${res.status})`);
  }
  return result;
}
