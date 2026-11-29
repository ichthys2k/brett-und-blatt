import { gcm } from '@noble/ciphers/aes.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { BLOCK_SALT, checkPassKey, type BlockCrypto, type BlockKeys } from '../../erweiterung/src/passSync';
import { fromBase64, toBase64, toHex, utf8Decode, utf8Encode } from './bytes';

/*
 * Verschlüsselung des Pass-Blocks ohne Web Crypto (#1028), mit den geprüften Bibliotheken @noble/hashes und @noble/ciphers
 * (MIT, `THIRD_PARTY.md`). Gleiche Rechnung wie `packages/ui/src/sync/crypto.ts`: HKDF-SHA-256 mit Salt
 * `brett-und-blatt/pass/brezelbach/v1`, Kennung 128 Bit (`code/kennung`), AES-GCM-256 (`code/schluessel`), die Kennung als
 * zusätzliche Daten, Ergebnis Base64 aus 12 Byte IV und Geheimtext samt Prüfsumme. `test/nobleCrypto.test.ts` prüft, dass
 * beide Seiten die Blöcke der anderen öffnen.
 */

export interface NobleKeys extends BlockKeys {
  key: Uint8Array;
}

/** Zufall für den IV (12 Byte, muss nur einmalig sein, nicht geheim). */
export type RandomBytes = (length: number) => Uint8Array;

export function deriveNobleKeys(passKey: string): NobleKeys {
  checkPassKey(passKey);
  const secret = fromBase64(passKey);
  const salt = utf8Encode(BLOCK_SALT);
  const id = hkdf(sha256, secret, salt, utf8Encode('code/kennung'), 16);
  const key = hkdf(sha256, secret, salt, utf8Encode('code/schluessel'), 32);
  return { id: toHex(id), key };
}

export function nobleCrypto(random: RandomBytes): BlockCrypto<NobleKeys> {
  return {
    keys: async (passKey) => deriveNobleKeys(passKey),
    seal: async (keys, value) => {
      const iv = random(12);
      if (iv.length !== 12) throw new Error('IV braucht 12 Byte');
      const cipher = gcm(keys.key, iv, utf8Encode(keys.id)).encrypt(utf8Encode(JSON.stringify(value)));
      const out = new Uint8Array(12 + cipher.length);
      out.set(iv);
      out.set(cipher, 12);
      return toBase64(out);
    },
    open: async (keys, data) => {
      const bytes = fromBase64(data);
      if (bytes.length < 13) throw new Error('Block zu kurz');
      return JSON.parse(utf8Decode(gcm(keys.key, bytes.slice(0, 12), utf8Encode(keys.id)).decrypt(bytes.slice(12))));
    },
  };
}

/**
 * Zufall ohne `crypto.getRandomValues` (gibt es in QML nicht): ein Vorrat aus SHA-256 über einen Startwert vom Widget
 * (Gerätekennung, Uhrzeit), einen Zähler, die Uhr und `Math.random`. Für den IV reicht das – er muss je Schlüssel nur
 * einmalig sein; bei 96 Bit aus einem Hash ist eine Wiederholung praktisch ausgeschlossen. Für Schlüssel taugt es nicht
 * und wird dafür nicht benutzt.
 */
export function hashRandom(seed: string): RandomBytes {
  let pool = sha256(utf8Encode(`brezelbach-widget/${seed}`));
  let counter = 0;
  return (length) => {
    const out = new Uint8Array(length);
    for (let filled = 0; filled < length; ) {
      counter++;
      pool = sha256(utf8Encode(`${toHex(pool)}/${counter}/${Date.now()}/${Math.random()}/${Math.random()}`));
      const take = Math.min(pool.length, length - filled);
      out.set(pool.subarray(0, take), filled);
      filled += take;
    }
    return out;
  };
}

/** Kurzer Fingerabdruck des Passschlüssels, wie `passFingerprint` der Erweiterung (erkennt einen Passwechsel). */
export function fingerprint(passKey: string): string {
  return toHex(sha256(utf8Encode(`brett-und-blatt/erweiterung/${passKey}`)).slice(0, 8));
}
