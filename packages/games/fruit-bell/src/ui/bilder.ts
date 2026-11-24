/**
 * Gemalte Teile für die Obstglocke (#783): Früchte, Glocke und Marktschild. Fehlt ein Bild, bleibt die
 * gezeichnete Fassung (Emoji, SVG-Glocke, Schild aus CSS); gezeigt werden die Bilder nur im Aussehen „Taverne“
 * (CSS `og-pip-art`, `og-bell-art`, `og-sign`), im Aussehen „Schlicht“ und bei hohem Kontrast bleibt die
 * Zeichnung.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

/** Dateiname je Sorte (`FRUITS[i].id`). */
const FRUIT_FILES: Record<string, string> = { apple: 'apfel', pear: 'birne', grape: 'traube', carrot: 'moehre' };

export const fruitImage = (fruitId: string): string | undefined => {
  const file = FRUIT_FILES[fruitId];
  return file ? BILDER[`./bilder/og-${file}.webp`] : undefined;
};

export const bellImage = (): string | undefined => BILDER['./bilder/og-glocke.webp'];

export const signImage = (): string | undefined => BILDER['./bilder/og-marktschild.webp'];
