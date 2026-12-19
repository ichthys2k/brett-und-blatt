/*
 * Schalter für fließendes Wasser (Welten-Ausbau 3.B, #1848). Seit 19.12.2026 standardmäßig an (aus mit `?wasser=0` oder gespeichert `0`),
 * denn alte Welten ändern sich sichtbar (abgebaute Ufer lassen Wasser nachlaufen): an mit `?wasser=1` (Adresse oder Hash)
 * oder gespeichert `1` unter `brett-und-blatt:wasser`.
 *
 * Fließwasser ist berechnet, nicht gebaut: es braucht kein Netz und kein Bau-Recht, ersetzt nie einen Block und wird aus
 * dem Blockstand abgeleitet. Eine Quelle setzen oder ein Ufer abbauen ist Bauen und unterliegt dem Bau-Recht wie jeder Block.
 */

export const WATER_SWITCH_KEY = 'brett-und-blatt:wasser';

export function waterEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('wasser');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}
