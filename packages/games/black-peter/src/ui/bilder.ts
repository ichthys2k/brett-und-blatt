import { avatarImageOf } from '@brett-und-blatt/ui';

/**
 * Gemalte Bilder für Schwarzer Peter (#306): der Kater auf der Peter-Karte (Manifest `schwarzer-peter-bilder.json`)
 * und beim Paarsatz „Tiere“ die gemalten Avatare der Web-App. Fehlt ein Bild, bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export const peterImage = (): string | undefined => BILDER['./bilder/kater.webp'];

export function animalImage(setId: string, face: string, custom: boolean): string | undefined {
  return setId === 'tiere' && !custom ? avatarImageOf(face.replace(/\uFE0F/g, '')) : undefined;
}
