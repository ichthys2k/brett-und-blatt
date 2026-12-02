/*
 * Kartenlinks der Druckversion (#1112, D2/D3): Der QR-Code einer gedruckten Karte führt zu
 * `…/#/plattenjahr/k/<Spotify-Kennung>`. Der Scanner liest ihn, und wer die Karte versehentlich mit
 * der normalen Handykamera scannt, landet ebenfalls auf der Abspielseite statt in der Spotify-App.
 */

const TRACK_ID = /^[A-Za-z0-9]{22}$/;

/** Hash-Pfad der Scanner-Seite. */
export const SCANNER_PATH = '#/plattenjahr/scanner';

/** Hash-Pfad zu einer Karte, oder null bei einer ungültigen Spotify-URI. */
export function cardPath(uri: string): string | null {
  const id = /^spotify:track:([A-Za-z0-9]{22})$/.exec(uri)?.[1];
  return id ? `#/plattenjahr/k/${id}` : null;
}

/** Die Spotify-Kennung aus dem Pfad einer Karte (ohne `#/plattenjahr/k/`), oder null. */
export const trackIdFromPath = (part: string | undefined) => (part && TRACK_ID.test(part) ? part : null);

/**
 * Liest einen gescannten QR-Code: eigener Kartenlink, Spotify-Lied-Link oder `spotify:track:…`.
 * Gibt die Spotify-URI zurück, sonst null (fremde Codes werden still übergangen).
 */
export function trackFromQr(raw: string): string | null {
  const text = raw.trim();
  if (text.length === 0 || text.length > 300) return null;
  const id = /#\/plattenjahr\/k\/([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(text)?.[1] ?? /^spotify:track:([A-Za-z0-9]{22})$/.exec(text)?.[1] ?? /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(text)?.[1];
  return id ? `spotify:track:${id}` : null;
}
