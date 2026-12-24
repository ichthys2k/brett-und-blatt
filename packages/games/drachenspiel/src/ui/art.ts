/** Die gemalten Bilder für andere Spiele derselben Welt (Der Weg zum Drachenei): Karten, Häuserherren, Tische. */
import { isStickerLook } from '@brett-und-blatt/ui';
import { CARD_ART_MEDIA, cardArtFile } from './cardArt';

export { championImage } from './champions';

const TABLES = import.meta.glob<string>('./tische/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKER_TABLES = import.meta.glob<string>('./tische-sticker/*.svg', { eager: true, query: '?url', import: 'default' });
const TABLE_NAMES = { forest: 'wald', sea: 'meer', farm: 'bauernhof', wild: 'wildnis', bugs: 'krabbeltiere' } as const;

export const cardArtUrl = (cardId: string): string | undefined => CARD_ART_MEDIA[cardArtFile(cardId)];

export const tableImage = (house: keyof typeof TABLE_NAMES, format: 'hoch' | 'quer'): string | undefined =>
  (isStickerLook() ? STICKER_TABLES[`./tische-sticker/tisch-${TABLE_NAMES[house]}-${format}.svg`] : undefined) ??
  TABLES[`./tische/tisch-${TABLE_NAMES[house]}-${format}.webp`];
