/*
 * Verschlüsselung beim Übertragen von Pässen per QR-Code oder Kurzcode (#732), nur mit Web Crypto.
 *
 * Jede Seite erzeugt für einen Vorgang ein Einmal-Schlüsselpaar (ECDH P-256). Aus dem gemeinsamen Geheimnis leitet HKDF
 * (SHA-256) einen AES-GCM-Schlüssel ab; Kurzcode und beide öffentlichen Schlüssel gehen als `info` ein, damit ein
 * Umschlag nur zu genau diesem Vorgang passt. Das **Prüfbild** (drei Emoji) entsteht aus denselben Angaben: Zeigen
 * beide Geräte dieselben Bilder, sprechen sie wirklich miteinander und nicht mit einem Dritten.
 */
import { PLAYER_EMOJIS } from '@brett-und-blatt/ui/sync';
import { pairingCheck as check } from '@brett-und-blatt/online/pairing-crypto';

// Der Kern liegt seit #1123 im Online-Paket (auch die VR-App koppelt); hier bleiben Gerätename und Prüfbild der Web-App.
export { b64url, generatePairingKeys, openEnvelope, pairingKey, sealEnvelope, unb64url, type PairingKeys } from '@brett-und-blatt/online/pairing-crypto';

/** Prüfbild aus drei Emoji (16 Bilder, 12 Bit): auf beiden Geräten gleich, wenn sie wirklich miteinander verbunden sind. */
export function pairingCheck(code: string, creatorKey: string, joinerKey: string): Promise<string[]> {
  return check(code, creatorKey, joinerKey, PLAYER_EMOJIS);
}

/** Kurzer Gerätename aus der Kennung des Browsers, z. B. „Edge · Windows“. Ohne Ortung, ohne Seriennummer. */
export function deviceName(userAgent: string): string {
  const ua = userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet') : /CrOS/.test(ua) ? 'Chromebook' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Gerät';
  return `${browser} · ${system}`;
}
