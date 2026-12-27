/**
 * Gemalte Bilder für Rübenacker. Fehlt ein Bild, bleibt die gezeichnete Fassung. Die Spielsteine sind nicht
 * gemalt, sondern Sticker-Hasen (oder die Passtiere); Maulwurfsgänge nutzt die gemalten Teile mit.
 */
const KARTEN = import.meta.glob<string>('./karten/*.webp', { eager: true, query: '?url', import: 'default' });

/** Bild einer Karte: 1, 2, 3 Schritte, `mole` (Maulwurf) oder `turn` (Rübe drehen). */
export const cardImage = (card: 1 | 2 | 3 | 'mole' | 'turn'): string | undefined =>
  KARTEN[`./karten/bub-ruebenacker-karte-${card === 'mole' ? 'maulwurf' : card === 'turn' ? 'drehen' : card}.webp`];

const TEILE = import.meta.glob<string>('./teile/*.webp', { eager: true, query: '?url', import: 'default' });

export type TeilName = 'erdhuegel' | 'maulwurf' | 'ruebe' | 'zaunpfahl' | 'hase-rot' | 'hase-blau' | 'hase-gruen' | 'hase-gelb';

/** Freigestelltes Teil für das Feld (Hasen in vier Spielerfarben, Rübe, Maulwurf, Erdhügel, Zaunpfahl). */
export const teilImage = (name: TeilName): string | undefined => TEILE[`./teile/${name}.webp`];

const BRETT = import.meta.glob<string>('./brett/*.webp', { eager: true, query: '?url', import: 'default' });

export type BrettName = 'acker' | 'feld' | 'lochrand' | 'scheibe' | 'loch' | 'kohlkopf' | 'blumen' | 'giesskanne' | 'vogelscheuche' | 'schubkarre';

/** Ebenen des Bretts: Königsgarten, Trittplatte, Lochrand, Drehscheibe, Loch und Deko. */
export const brettImage = (name: BrettName): string | undefined => BRETT[`./brett/${name}.webp`];
