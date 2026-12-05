/**
 * Gemalte Einsätze für Poker (#306): Chips, Bohnen und Streichhölzer (Manifest `poker-einsaetze.json`). Fehlt ein Bild,
 * bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export const unitImage = (file: 'chips' | 'bohnen' | 'streichhoelzer'): string | undefined => BILDER[`./bilder/${file}.webp`];
