/**
 * Gemalte Abzeichen der Ränge für Präsident (#306, Manifest `praesident-raenge.json`): je Emoji aus `BADGES` ein Bild.
 * Fehlt eines, bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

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
  return file ? BILDER[`./bilder/${file}.webp`] : undefined;
}
