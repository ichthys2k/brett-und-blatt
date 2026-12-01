import { ALBUM_CHAPTER_STAMMTISCH, TREASURES, type AlbumItem } from '@brett-und-blatt/ui';
import { ALBUM_KEY, sanitizeAlbum } from './album';

/**
 * Album-Kapitel „Märchenstammtisch“ (#1069, F3): die Lieblingsstücke der Figuren mit gemaltem Bild, sobald es eines gibt.
 * Bilder unter `packages/ui/src/stammtisch/treasures/mst-stueck-<id>.webp`.
 */
const FILES = import.meta.glob<string>('../../../../packages/ui/src/stammtisch/treasures/*.webp', { eager: true, query: '?url', import: 'default' });

export const treasureImage = (id: string): string | undefined => FILES[`../../../../packages/ui/src/stammtisch/treasures/mst-stueck-${id}.webp`];

export function stammtischAlbumItems(): AlbumItem[] {
  return TREASURES.map((t) => ({ id: t.id, label: t.name, icon: t.emoji, image: treasureImage(t.id), text: t.text, group: 'Lieblingsstücke' }));
}

/**
 * Gewonnene Lieblingsstücke (F6): stehen als Deko im Dorfbild von Brezelbach. Liest das Album des aktiven Passes.
 */
export function foundTreasures(): { id: string; name: string; emoji: string; image?: string }[] {
  let found: Record<string, number> = {};
  try {
    found = sanitizeAlbum(JSON.parse(window.localStorage.getItem(ALBUM_KEY) ?? 'null'))[ALBUM_CHAPTER_STAMMTISCH]?.found ?? {};
  } catch {
    found = {};
  }
  return TREASURES.filter((t) => t.id in found).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, image: treasureImage(t.id) }));
}
