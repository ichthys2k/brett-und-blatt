/*
 * Jahre im Lernstoff (Notiztyp „Ereignis“, Feld „Jahr“): Jahre vor Christus sind negative Zahlen (−753), gezeigt und vorgelesen werden sie als
 * „753 v. Chr.“. Ein Jahr 0 gibt es nicht (auf 1 v. Chr. folgt 1 n. Chr.).
 */

/** Jahr zum Anzeigen: 1789 → „1789“, −753 → „753 v. Chr.“. */
export const formatYear = (year: number): string => (year < 0 ? `${-year} v. Chr.` : String(year));

/** Liest das Feld „Jahr“: „1789“, „-753“ (auch mit „−“), „753 v. Chr.“, „753 vor Christus“, „79 n. Chr.“; null bei 0 und allem anderen. */
export function parseEventYear(text: string): number | null {
  const m = /^([-−–])?\s*(\d{1,7}|\d{1,3}(?:[.\u202f ]\d{3})+)\s*(?:(v|n)\.?\s*Chr\.?|(vor|nach)\s+Christus)?$/i.exec(text.trim());
  if (!m) return null;
  const era = (m[3] ?? m[4] ?? '').toLowerCase();
  if (m[1] && era) return null;
  const year = Number(m[2]!.replace(/\D/g, ''));
  if (year === 0) return null;
  return m[1] || era.startsWith('v') ? -year : year;
}

/** Inhalt des Felds „Jahr“ zum Anzeigen: „-753“ → „753 v. Chr.“; was kein Jahr ist, bleibt, wie es ist. */
export function yearText(field: string): string {
  const year = parseEventYear(field);
  return year !== null && year < 0 ? formatYear(year) : field;
}
