/** Unterreiter des Passes in der Konsole (#644, U9), in der Reihenfolge der Anzeige. */
export const PASS_TABS = ['overview', 'stamps', 'trophies', 'album', 'stats'] as const;
export type PassTab = (typeof PASS_TABS)[number];

/** Der Unterreiter aus der Adresse (`?reiter=…`); unbekannt oder fehlend: Übersicht. */
export function parsePassTab(raw: string | undefined): PassTab {
  return PASS_TABS.find((id) => id === raw) ?? 'overview';
}
