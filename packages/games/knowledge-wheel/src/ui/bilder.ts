/**
 * Gemaltes Brett für Wissensrad (#784): Radscheibe, Nabe, Kategorie-Medaillons und Spielstein. Fehlt ein Bild,
 * bleibt die gezeichnete Fassung; gezeigt werden die Bilder nur im Aussehen „Taverne“ (CSS `wr-art`), im
 * Aussehen „Schlicht“ und bei hohem Kontrast bleibt das gezeichnete Rad.
 */
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PaintName = 'rad' | 'nabe' | 'stein';

export const paintImage = (name: PaintName): string | undefined => BILDER[`./bilder/wr-${name}.webp`];

/** Medaillon einer Kategorie (`CATEGORIES[i].id`: orte, geschichte, natur, kunst, sport, alltag). */
export const medalImage = (categoryId: string): string | undefined => BILDER[`./bilder/wr-${categoryId}.webp`];

/**
 * Das gemalte Rad hat waagerechte Speichen, die Felder liegen auf Speichen nach oben (−90°, −30°, …): Rad und Stein
 * werden deshalb um 30° gedreht. Ausgeschnitten wird rund, damit die dunklen Ecken des Bildes nicht erscheinen.
 */
export const PAINT_TURN = 30;
