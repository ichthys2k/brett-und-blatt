import { avatarImageOf } from '@brett-und-blatt/ui';

/**
 * Gemalte Bilder für Eins! (#306): Sonderkarten Feuer, Farbroulette und Treffer (Manifest `eins-bilder.json`) und die
 * Tiere der Junior-Karten als gemalte Avatare der Web-App. Fehlt ein Bild, bleibt das Zeichen.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export const unoImage = (name: 'feuer' | 'ziel' | 'explosion' | 'stern'): string | undefined => BILDER[`./bilder/${name}.webp`];

export const juniorAnimalImage = (animal: string): string | undefined => avatarImageOf(animal.replace(/️/g, ''));
