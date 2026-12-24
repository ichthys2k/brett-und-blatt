/**
 * Gemalte Medaillons der verlorenen Dinge in Flüsterwald (#711), gezeigt in der Großansicht. Fehlt ein Bild, bleibt
 * das Emoji.
 */
import type { Item } from '../rules';

const DINGE = import.meta.glob<string>('./dinge/*.webp', { eager: true, query: '?url', import: 'default' });

/** Medaillon eines verlorenen Dings. */
export const itemImage = (item: Item): string | undefined => DINGE[`./dinge/${item}.webp`];
