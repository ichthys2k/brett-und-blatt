import { isStickerLook } from '@brett-und-blatt/ui';

/**
 * Gemalte Bilder für Eins! (#306): Sonderkarten Feuer, Farbroulette und Treffer (Manifest `eins-bilder.json`) und die
 * freigestellten Tiere der Junior-Karten (`eins-tiere.json`, dieselben Bilder wie bei Fix gefunden!). Fehlt ein Bild,
 * bleibt das Zeichen.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('./bilder-sticker/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const bild = (name: string): string | undefined => (isStickerLook() ? STICKERS[`./bilder-sticker/${name}.svg`] : undefined) ?? BILDER[`./bilder/${name}.webp`];

export const unoImage = (name: 'feuer' | 'ziel' | 'explosion' | 'stern'): string | undefined => bild(name);

const JUNIOR_FILES: Record<string, string> = {
  '🦁': 'lion',
  '🐻': 'bear',
  '🐼': 'panda',
  '🐵': 'monkey',
  '🐸': 'frog',
  '🐨': 'koala',
  '🦊': 'fox',
  '🐘': 'elephant',
  '🐧': 'penguin',
};

export const juniorAnimalImage = (animal: string): string | undefined => {
  const file = JUNIOR_FILES[animal.replace(/\uFE0F/g, '')];
  return file ? bild(`tier-${file}`) : undefined;
};
