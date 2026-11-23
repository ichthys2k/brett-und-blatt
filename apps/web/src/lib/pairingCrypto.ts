/*
 * Verschlüsselung beim Übertragen von Pässen per QR-Code oder Kurzcode (#732), nur mit Web Crypto.
 *
 * Jede Seite erzeugt für einen Vorgang ein Einmal-Schlüsselpaar (ECDH P-256). Aus dem gemeinsamen Geheimnis leitet HKDF
 * (SHA-256) einen AES-GCM-Schlüssel ab; Kurzcode und beide öffentlichen Schlüssel gehen als `info` ein, damit ein
 * Umschlag nur zu genau diesem Vorgang passt. Das **Prüfbild** (drei Emoji) entsteht aus denselben Angaben: Zeigen
 * beide Geräte dieselben Bilder, sprechen sie wirklich miteinander und nicht mit einem Dritten.
 */
import { PLAYER_EMOJIS } from '@brett-und-blatt/ui/sync';

const enc = new TextEncoder();
const dec = new TextDecoder();
const SALT = enc.encode('brett-und-blatt/kopplung/v1');

export const b64url = (bytes: Uint8Array): string => {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const unb64url = (text: string): Uint8Array<ArrayBuffer> => {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(plain.length);
  for (let i = 0; i < plain.length; i++) out[i] = plain.charCodeAt(i);
  return out;
};

export interface PairingKeys {
  privateKey: CryptoKey;
  /** Öffentlicher Schlüssel, roh und base64url (87 Zeichen). */
  publicKey: string;
}

/** Neues Einmal-Schlüsselpaar für einen Vorgang. */
export async function generatePairingKeys(): Promise<PairingKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey: b64url(raw) };
}

/** Was in Schlüssel und Prüfbild eingeht: Kurzcode, Schlüssel des Anlegers, Schlüssel des Beitretenden. */
const context = (code: string, creatorKey: string, joinerKey: string) => enc.encode(`${code}\n${creatorKey}\n${joinerKey}`);

/** Gemeinsamer AES-GCM-Schlüssel beider Seiten. */
export async function pairingKey(own: PairingKeys, peerKey: string, code: string, creatorKey: string, joinerKey: string): Promise<CryptoKey> {
  const peer = await crypto.subtle.importKey('raw', unb64url(peerKey), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, own.privateKey, 256);
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: context(code, creatorKey, joinerKey) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Prüfbild aus drei Emoji (16 Bilder, 12 Bit): auf beiden Geräten gleich, wenn sie wirklich miteinander verbunden sind. */
export async function pairingCheck(code: string, creatorKey: string, joinerKey: string): Promise<string[]> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', context(code, creatorKey, joinerKey)));
  return [digest[0]! >> 4, digest[0]! & 15, digest[1]! >> 4].map((index) => PLAYER_EMOJIS[index]!);
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

/** Verschlüsselt einen Inhalt (gepackt) zu `<iv>.<daten>` in base64url. */
export async function sealEnvelope(key: CryptoKey, payload: unknown): Promise<string> {
  const packed = await pipe(enc.encode(JSON.stringify(payload)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed as BufferSource));
  return `${b64url(iv)}.${b64url(data)}`;
}

/** Öffnet einen Umschlag; `null`, wenn er nicht zu diesem Schlüssel passt oder beschädigt ist. */
export async function openEnvelope(key: CryptoKey, envelope: string): Promise<unknown> {
  try {
    const [iv, data] = envelope.split('.');
    if (!iv || !data) return null;
    const packed = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(iv) }, key, unb64url(data)));
    return JSON.parse(dec.decode(await pipe(packed, new DecompressionStream('gzip')))) as unknown;
  } catch {
    return null;
  }
}

/** Kurzer Gerätename aus der Kennung des Browsers, z. B. „Edge · Windows“. Ohne Ortung, ohne Seriennummer. */
export function deviceName(userAgent: string): string {
  const ua = userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet') : /CrOS/.test(ua) ? 'Chromebook' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Gerät';
  return `${browser} · ${system}`;
}
