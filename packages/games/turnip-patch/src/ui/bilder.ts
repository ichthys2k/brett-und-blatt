/**
 * Gemalte Bilder für Rübenacker: die Karten (Großansicht) und die Teile, die Maulwurfsgänge auf sein Brett setzt.
 */
const KARTEN = import.meta.glob<string>('./karten/*.webp', { eager: true, query: '?url', import: 'default' });

/** Bild einer Karte: 1, 2, 3 Schritte, `mole` (Maulwurf) oder `turn` (Rübe drehen). */
export const cardImage = (card: 1 | 2 | 3 | 'mole' | 'turn'): string | undefined =>
  KARTEN[`./karten/bub-ruebenacker-karte-${card === 'mole' ? 'maulwurf' : card === 'turn' ? 'drehen' : card}.webp`];

const TEILE = import.meta.glob<string>('./teile/*.webp', { eager: true, query: '?url', import: 'default' });

export type TeilName = 'maulwurf' | 'ruebe' | 'hase-rot' | 'hase-blau' | 'hase-gruen' | 'hase-gelb';

/** Freigestelltes Teil für das Feld (Hasen in vier Spielerfarben, Rübe, Maulwurf). */
export const teilImage = (name: TeilName): string | undefined => TEILE[`./teile/${name}.webp`];
