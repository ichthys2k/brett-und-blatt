/**
 * Kern des Befehls `lernpaket` (#1145): Zugangscode, Verschlüsselung wie in der Web-App (`apps/web/src/lib/passShareCore.ts`) und
 * Zeitangaben. Ohne Datei- und Netzzugriffe, damit alles testbar ist.
 */
const enc = new TextEncoder();
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

export const randomText = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** Zugangscode aus der Klasse: `bubw1:<Klassencode>:<Geheimnis>`. */
export function parseAccess(text) {
  const m = /^bubw1:([^:\s]+):([A-Za-z0-9_-]{43})$/.exec(String(text).trim());
  if (!m) throw new Error('Das ist kein Zugangscode (er beginnt mit „bubw1:“).');
  return { code: m[1], secret: m[2] };
}

export async function shareId(key) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`brett-und-blatt/teilen/id\n${key}`)));
  return Buffer.from(digest.slice(0, 16)).toString('hex');
}

export async function sealBytes(key, bytes) {
  const base = await crypto.subtle.importKey('raw', Buffer.from(key, 'base64url'), 'HKDF', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode('brett-und-blatt/teilen/key') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, bytes));
  const out = new Uint8Array(iv.length + cipher.length);
  out.set(iv);
  out.set(cipher, iv.length);
  return out;
}

/**
 * Zeitangabe in Ortszeit zu Millisekunden: `2026-12-11T08:00` oder nur der Tag. Ein Tag ohne Uhrzeit heißt als Beginn 0 Uhr,
 * als Ende der ganze Tag (bis Mitternacht danach).
 */
export function parseWhen(text, edge) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?$/.exec(String(text).trim());
  if (!m) throw new Error(`Unverständliche Zeit „${text}“ (erwartet 2026-12-11 oder 2026-12-11T08:00).`);
  const [, y, mo, d, h, mi] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h ?? 0), Number(mi ?? 0));
  if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d) || Number(h ?? 0) > 23 || Number(mi ?? 0) > 59) throw new Error(`Diese Zeit gibt es nicht: „${text}“.`);
  if (h === undefined && edge === 'until') date.setDate(date.getDate() + 1);
  return date.getTime();
}

/** Befehlszeile: erstes Wort ist der Befehl, danach `--name wert`. */
export function parseArgs(argv) {
  const [command = 'hilfe', ...rest] = argv;
  const options = {};
  const known = ['datei', 'name', 'klasse', 'karten', 'aus', 'paket', 'sichtbar-ab', 'sichtbar-bis', 'server', 'zugang'];
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].startsWith('--') ? rest[i].slice(2) : '';
    if (!known.includes(name)) throw new Error(`Unbekannte Angabe ${rest[i]}`);
    if (rest[i + 1] === undefined) throw new Error(`${rest[i]} braucht einen Wert.`);
    options[name] = rest[i + 1];
  }
  return { command, options };
}
