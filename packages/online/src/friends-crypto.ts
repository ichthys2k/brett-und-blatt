/*
 * Verschlüsselung der Freunde (#1120), nur mit Web Crypto. Aus dem gemeinsamen Geheimnis zweier Freunde leitet HKDF
 * (SHA-256) zwei Fächer (je Seite eins) und einen AES-GCM-Schlüssel ab. Jeder Zettel trägt die Seite als zusätzliche
 * Angabe, damit ein Zettel nicht als der der anderen Seite gelesen werden kann. Der Server sieht nur Fach und Datensalat.
 */
import { b64url, unb64url } from './pairing-crypto';

const enc = new TextEncoder();
const dec = new TextDecoder();
const SALT = enc.encode('brett-und-blatt/freunde/v1');

export interface FriendKeys {
  /** Fach je Seite (43 Zeichen base64url). */
  slots: { a: string; b: string };
  /** Kennung je Seite für die Mitteilung bei Einladungen (#2383), getrennt vom Fach. */
  rings: { a: string; b: string };
  key: CryptoKey;
}

/** Neues gemeinsames Geheimnis (32 Bytes). */
export const newFriendSecret = (): string => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** Neue Kennung eines Freundes in der Liste. */
export const newFriendId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');

const cache = new Map<string, Promise<FriendKeys>>();

export function friendKeys(secret: string): Promise<FriendKeys> {
  let keys = cache.get(secret);
  if (!keys) {
    keys = (async () => {
      const base = await crypto.subtle.importKey('raw', unb64url(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
      const derive = async (info: string) => b64url(new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode(info) }, base, 256)));
      const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode('zettel') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      return { slots: { a: await derive('fach:a'), b: await derive('fach:b') }, rings: { a: await derive('klingel:a'), b: await derive('klingel:b') }, key };
    })();
    cache.set(secret, keys);
  }
  return keys;
}

/** Verschlüsselt einen Zettel der Seite `side` zu `<iv>.<daten>`. */
export async function sealNote(key: CryptoKey, side: 'a' | 'b', note: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(side) }, key, enc.encode(JSON.stringify(note))));
  return `${b64url(iv)}.${b64url(data)}`;
}

/** Öffnet einen Zettel der Seite `side`; `null`, wenn er nicht passt oder beschädigt ist. */
export async function openNote(key: CryptoKey, side: 'a' | 'b', sealed: string): Promise<unknown> {
  try {
    const [iv, data] = sealed.split('.');
    if (!iv || !data) return null;
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(iv), additionalData: enc.encode(side) }, key, unb64url(data)))) as unknown;
  } catch {
    return null;
  }
}
