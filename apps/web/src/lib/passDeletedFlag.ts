/*
 * Bestätigung nach „Pass überall löschen“ (#2574): Die App lädt danach neu und beginnt ohne Pass. Damit die Person weiß,
 * dass es geklappt hat, merkt sich dieser Reiter das einmal in `sessionStorage`; die Meldung liest und löscht den Merker.
 */

export const PASS_DELETED_KEY = 'brett-und-blatt:pass-geloescht';

/** `notes`: Hinweise aus erledigten Schritten, die auch nach dem Neuladen gelten (etwa ein PIN-Schloss, das bleibt). */
export function markPassDeleted(notes: string[]): void {
  try {
    window.sessionStorage.setItem(PASS_DELETED_KEY, JSON.stringify(notes));
  } catch {
    // Ohne Speicher bleibt nur die Bestätigung aus.
  }
}

let taken: string[] | null | undefined;

/** Die Hinweise der gerade abgeschlossenen Löschung, sonst `null`. Der Merker gilt nur für dieses eine Laden. */
export function takePassDeleted(): string[] | null {
  if (taken !== undefined) return taken;
  taken = null;
  try {
    const raw = window.sessionStorage.getItem(PASS_DELETED_KEY);
    window.sessionStorage.removeItem(PASS_DELETED_KEY);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (Array.isArray(value)) taken = value.filter((note): note is string => typeof note === 'string');
  } catch {
    // Ein unlesbarer Merker zählt nicht.
  }
  return taken;
}
