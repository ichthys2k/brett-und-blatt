import { isStickerLook } from '@brett-und-blatt/ui';

/**
 * Gemalte Abzeichen der Ränge für Präsident (#306, Manifest `praesident-raenge.json`): je Emoji aus `BADGES` ein Bild.
 * Fehlt eines, bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('./bilder-sticker/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const bild = (name: string): string | undefined => (isStickerLook() ? STICKERS[`./bilder-sticker/${name}.svg`] : undefined) ?? BILDER[`./bilder/${name}.webp`];

const FILES: Record<string, string> = {
  '👑': 'krone',
  '🎩': 'zylinder',
  '🙂': 'laecheln',
  '🧹': 'besen',
  '🪣': 'eimer',
  '🤴': 'prinz',
  '🗡': 'schwert',
  '🧺': 'korb',
};

export function badgeImage(emoji: string): string | undefined {
  const file = FILES[emoji.replace(/\uFE0F/g, '')];
  return file ? bild(file) : undefined;
}
