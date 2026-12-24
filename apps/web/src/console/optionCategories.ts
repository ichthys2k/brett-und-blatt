/**
 * Seiten der Einstellungen (#640; seit Dezember 2026 eine Liste mit Unterseiten statt Kategorienleiste). `music` und
 * `pieces` sind Unterseiten von „Ton“ und „Aussehen“. Die Kennungen stehen in der Adresse (`?bereich=…`).
 */
export const OPTION_SECTIONS = ['sound', 'look', 'play', 'input', 'push', 'app'] as const;
export const OPTION_SUBSECTIONS = { music: 'sound', pieces: 'look' } as const;
export type OptionSection = (typeof OPTION_SECTIONS)[number] | keyof typeof OPTION_SUBSECTIONS;

/** Die Seite aus der Adresse; unbekannt, fehlend oder nicht verfügbar: `null` (die Liste). */
export function parseOptionSection(raw: string | undefined, unavailable: readonly OptionSection[] = []): OptionSection | null {
  const all: readonly string[] = [...OPTION_SECTIONS, ...Object.keys(OPTION_SUBSECTIONS)];
  return raw !== undefined && all.includes(raw) && !unavailable.includes(raw as OptionSection) ? (raw as OptionSection) : null;
}

/** Wohin „Zurück“ führt: zur Oberseite oder zur Liste (`null`). */
export function parentSection(section: OptionSection): OptionSection | null {
  return section in OPTION_SUBSECTIONS ? OPTION_SUBSECTIONS[section as keyof typeof OPTION_SUBSECTIONS] : null;
}
