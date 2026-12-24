import { isStickerLook } from '@brett-und-blatt/ui';

/**
 * Gemalte Einsätze für Poker (#306): Chips, Bohnen und Streichhölzer (Manifest `poker-einsaetze.json`). Fehlt ein Bild,
 * bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('./bilder-sticker/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const bild = (name: string): string | undefined => (isStickerLook() ? STICKERS[`./bilder-sticker/${name}.svg`] : undefined) ?? BILDER[`./bilder/${name}.webp`];

export const unitImage = (file: 'chips' | 'bohnen' | 'streichhoelzer'): string | undefined => bild(file);
