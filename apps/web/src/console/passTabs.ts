/** Unterreiter des Passes in der Konsole (#644, U9), in der Reihenfolge der Anzeige. */
export const PASS_TABS = ['overview', 'stickers', 'stats'] as const;
export type PassTab = (typeof PASS_TABS)[number];

/** Frühere Unterreiter, die heute ins Stickerbuch führen. */
const IN_STICKERBOOK = ['stamps', 'stempel', 'trophies', 'pokale', 'album'];

/** Der Unterreiter aus der Adresse (`?reiter=…`); unbekannt oder fehlend: Übersicht. */
export function parsePassTab(raw: string | undefined): PassTab {
  if (raw !== undefined && IN_STICKERBOOK.includes(raw)) return 'stickers';
  return PASS_TABS.find((id) => id === raw) ?? 'overview';
}
