/* Kennungen der Figuren mit eigener Datei, in fester Reihenfolge: nur hinten anhängen. */
export const NEW_HERO_IDS = ['lotte', 'kalle', 'klara', 'balduin', 'nele', 'poldi'] as const;
export type NewHeroId = (typeof NEW_HERO_IDS)[number];
