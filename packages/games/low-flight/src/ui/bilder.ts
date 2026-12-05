/**
 * Gemalte Bilder für Tiefflug (#306): Früchte der Junior-Karten im Stil der Obstglocke und der Flieger als Platzzeichen
 * (Manifest `tiefflug-bilder.json`). Die Früchte zeigt wie bei der Obstglocke nur das Aussehen „Taverne“ (CSS), sonst
 * bleibt das Emoji.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

const FRUIT_FILES: Record<number, string> = { 1: 'kirsche', 2: 'erdbeere', 3: 'zitrone', 4: 'apfel', 5: 'melone' };

export const fruitImage = (value: number): string | undefined => {
  const file = FRUIT_FILES[value];
  return file ? BILDER[`./bilder/${file}.webp`] : undefined;
};

export const planeImage = (): string | undefined => BILDER['./bilder/flieger.webp'];
