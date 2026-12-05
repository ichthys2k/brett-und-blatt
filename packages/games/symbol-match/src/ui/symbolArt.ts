import { avatarImageOf } from '@brett-und-blatt/ui';
import map from './symbole.json';

/**
 * Gemalte Bilder für die Symbole (#306): eigene Bilder aus `./symbole/` (Manifest `scripts/grafik/manifeste/fix-gefunden.json`,
 * Zuordnung Emoji → Datei in `symbole.json`), sonst der gemalte Avatar der Web-App (Tiere). Ohne Bild bleibt das Emoji.
 */
const FILES = import.meta.glob<string>('./symbole/*.webp', { eager: true, query: '?url', import: 'default' });

export interface SymbolArt {
  url: string;
  /** Avatar-Porträt mit eigenem Hintergrund (rund zeigen) statt freigestelltem Bild. */
  portrait: boolean;
}

export function symbolArt(emoji: string): SymbolArt | undefined {
  const key = emoji.replace(/\uFE0F/g, '');
  const id = (map as Record<string, string>)[key];
  const own = id ? FILES[`./symbole/${id}.webp`] : undefined;
  if (own) return { url: own, portrait: false };
  const avatar = avatarImageOf(key);
  return avatar ? { url: avatar, portrait: true } : undefined;
}
