/*
 * „Ausblenden“ in Welt-Räumen gilt je Raum für die Dauer des Reiters, also auch nach dem Neuladen.
 * Kennungen der Mitglieder gelten nur in ihrem Raum.
 */

const key = (code: string): string => `brett-und-blatt:ausgeblendet:${code}`;

export function readHiddenPeers(code: string | null | undefined): ReadonlySet<string> {
  if (!code) return new Set();
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(key(code)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeHiddenPeers(code: string | null | undefined, hidden: ReadonlySet<string>): void {
  if (!code) return;
  try {
    sessionStorage.setItem(key(code), JSON.stringify([...hidden]));
  } catch {
    /* ohne Speicher gilt es bis zum Neuladen */
  }
}
