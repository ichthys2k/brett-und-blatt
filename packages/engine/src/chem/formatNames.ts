/*
 * Namen der Chemie-Formate für `math/rational.ts` (#2006), bewusst ohne weitere Importe: Die Tabellen (`substances.ts`, `equations.ts`) rechnen
 * selbst mit `rational.ts`, deshalb meldet `formats.ts` die Textfunktion dort an, statt dass `rational.ts` sie einbindet.
 */

/**
 * `formel` („H₂O“) und `stoff` („Wasser“) zu einem Stoff, `symbol` („Na“) und `element` („Natrium“) zu einem Element, `gleichung`
 * (ausgeglichen), `luecke` (mit „□“ statt der Koeffizienten) und `worte` (Reaktionsschema in Worten) zu einer Gleichung.
 */
export const CHEM_FORMATS = ['chemie:formel', 'chemie:stoff', 'chemie:symbol', 'chemie:element', 'chemie:gleichung', 'chemie:luecke', 'chemie:worte'] as const;
export type ChemFormat = (typeof CHEM_FORMATS)[number];
export const isChemFormat = (format: string | undefined): format is ChemFormat => (CHEM_FORMATS as readonly string[]).includes(format ?? '');
