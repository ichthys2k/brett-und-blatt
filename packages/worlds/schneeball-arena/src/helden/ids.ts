/* Kennungen der Figuren mit eigener Datei, in fester Reihenfolge: nur hinten anhängen. */
export const NEW_HERO_IDS = ['lotte', 'kalle', 'klara', 'balduin', 'nele', 'poldi', 'kunibert', 'frieda', 'meta', 'dora', 'molli', 'benno', 'minna', 'mika', 'konrad', 'zenzi', 'funkel', 'gretel', 'memo', 'vera'] as const;
export type NewHeroId = (typeof NEW_HERO_IDS)[number];
