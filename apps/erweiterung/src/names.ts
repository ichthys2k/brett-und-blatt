/*
 * Gemeinsame Namen der Brücke zwischen Web-App und Erweiterung (#1027). Klein gehalten: Die Web-App
 * (`apps/web/src/lib/extensionBridge.ts`) und das Inhaltsskript importieren nur diese Datei.
 */

/** Absender der Nachrichten der Erweiterung an die Seite (`window.postMessage`, #1027). */
export const BRIDGE_FROM_EXTENSION = 'bub-erweiterung';
/** Absender der Nachrichten der Seite an die Erweiterung. */
export const BRIDGE_FROM_PAGE = 'bub-seite';

/** Kurzer Fingerabdruck eines Passschlüssels: erkennt den Pass wieder, verrät den Schlüssel nicht. */
export async function passFingerprint(passKey: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`brett-und-blatt/erweiterung/${passKey}`));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}
