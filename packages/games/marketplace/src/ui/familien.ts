/**
 * Wappentiere der sechs Familien (#306), Reihenfolge wie `FAMILY_ICONS` (Dachs, Fuchs, Igel, Gans, Biber, Eule),
 * Manifest `scripts/grafik/manifeste/marktplatz-familien.json`. Fehlt ein Bild, bleibt das Emoji.
 */
const FILES = import.meta.glob<string>('./familien/*.webp', { eager: true, query: '?url', import: 'default' });
const NAMES = ['dachs', 'fuchs', 'igel', 'gans', 'biber', 'eule'];

export function familyImage(seat: number): string | undefined {
  const name = NAMES[seat];
  return name ? FILES[`./familien/${name}.webp`] : undefined;
}
