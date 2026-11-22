/**
 * Gemalte Teile für Flüsterwald (#711). Fehlt ein Bild, bleibt die gezeichnete Fassung; gezeigt werden
 * die Bilder nur im Aussehen „Taverne“ (CSS `fw-art`), im Aussehen „Schlicht“ und bei hohem Kontrast
 * bleibt das gezeichnete Brett.
 */
import type { Item } from '../rules';

const DINGE = import.meta.glob<string>('./dinge/*.webp', { eager: true, query: '?url', import: 'default' });
const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PartName = 'waldboden' | 'baum-eiche' | 'baum-linde' | 'baum-tanne' | 'schloss' | 'dorf';

/** Medaillon eines verlorenen Dings. */
export const itemImage = (item: Item): string | undefined => DINGE[`./dinge/${item}.webp`];

/** Waldboden, Bäume, Schloss und Dorf. */
export const partImage = (name: PartName): string | undefined => BILDER[`./bilder/${name}.webp`];

/** Die drei Baumarten wechseln sich ab, fest je Baum. */
export const TREE_KINDS = ['baum-eiche', 'baum-linde', 'baum-tanne'] as const satisfies readonly PartName[];
