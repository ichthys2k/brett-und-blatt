/**
 * Gemaltes Bild für Tiefflug (#306): der Flieger als Platzzeichen (Manifest `tiefflug-bilder.json`).
 */
const BILDER = import.meta.glob<string>('./bilder/flieger.webp', { eager: true, query: '?url', import: 'default' });

export const planeImage = (): string | undefined => BILDER['./bilder/flieger.webp'];
