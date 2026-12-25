/** Klassenstufen der eingebauten Rätsel: 0 = Kindergarten, 1–13 = Schuljahr. Ohne die Fragen, damit die Auswahl leicht bleibt. */
export const CLASS_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const;
export type ClassLevel = (typeof CLASS_LEVELS)[number];

export function classLevelName(level: number): string {
  return level === 0 ? 'Kindergarten' : `Klasse ${level}`;
}
