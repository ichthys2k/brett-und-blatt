/*
 * Gemalte Symbole (`packages/ui/src/icons/gemalt`) für die Reaktionen des gemeinsamen Rads (#1585, #1971): statt Emoji
 * auf der Party-Bühne. Reaktionen ohne gemaltes Symbol zeigen nur ihren Namen.
 */
export const REACTION_PAINTED: Readonly<Record<string, string>> = {
  winken: 'reaktion-winken',
  jubeln: 'reaktion-feiern',
  klatschen: 'reaktion-klatschen',
  lachen: 'reaktion-lachen',
  staunen: 'reaktion-staunen',
  daumen: 'reaktion-daumen',
  nachdenken: 'reaktion-gruebeln',
  herz: 'reaktion-herz',
  traurig: 'reaktion-schade',
  tanzen: 'reaktion-tanzen',
  ok: 'reaktion-nicken',
  'gute-nacht': 'reaktion-schlafen',
  // Gesten der Party-Bühne ohne eigene Reaktion im Rad (Clip-Namen).
  huepfen: 'reaktion-huepfen',
  verbeugen: 'reaktion-verbeugen',
  streicheln: 'reaktion-streicheln',
};
