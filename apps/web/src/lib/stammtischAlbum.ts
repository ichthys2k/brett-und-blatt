import { TREASURES, type AlbumItem } from '@brett-und-blatt/ui';

/**
 * Album-Kapitel „Märchenstammtisch“ (#1069, F3): die Lieblingsstücke der Figuren mit gemaltem Bild, sobald es eines gibt.
 * Bilder unter `packages/ui/src/stammtisch/treasures/mst-stueck-<id>.webp`.
 */
const FILES = import.meta.glob<string>('../../../../packages/ui/src/stammtisch/treasures/*.webp', { eager: true, query: '?url', import: 'default' });

export const treasureImage = (id: string): string | undefined => FILES[`../../../../packages/ui/src/stammtisch/treasures/mst-stueck-${id}.webp`];

export function stammtischAlbumItems(): AlbumItem[] {
  return TREASURES.map((t) => ({ id: t.id, label: t.name, icon: t.emoji, image: treasureImage(t.id), text: t.text, group: 'Lieblingsstücke' }));
}
