/**
 * Gemalte Bilder für Marktstände (G9, #318): Waren für die Großansicht der Karten.
 * Fehlt ein Bild, bleibt die heutige Darstellung (Emoji).
 */
const WAREN = import.meta.glob<string>('./waren/*.webp', { eager: true, query: '?url', import: 'default' });

const WARE_IDS = ['bread', 'cheese', 'apples', 'fish'] as const;

/** Bild einer Ware (0 = Brot, 1 = Käse, 2 = Äpfel, 3 = Fisch). */
export const wareImage = (ware: number): string | undefined => WAREN[`./waren/bub-marktstaende-${WARE_IDS[ware]}.webp`];
