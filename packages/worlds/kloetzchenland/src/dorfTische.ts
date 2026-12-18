/**
 * Spieltische im Dorf (#1640): Jeder Tisch (Plätze in `VOXEL_TABLE_SITES` der Engine) gehört zu einem Brettspiel.
 * Die Welt öffnet es nicht selbst, sondern meldet die Spiel-id an die Web-App (`onOpenGame`).
 * Rückschalter: `?tische=0` (oder gespeichert `0` unter `brett-und-blatt:tische`) blendet die Anzeige aus.
 */
export interface DorfTisch {
  game: string;
  name: string;
  /** Rubrik des Tischs („Brettspiele“, „Kartenspiele“, „Familienspiele“), nur im Dorf (D2 #1896). */
  rubrik?: string;
  /** Plätze des Spiels; die Bühne zeigt „2 Plätze“ und rechnet mit freien Plätzen. */
  min?: number;
  max?: number;
}

export const DORF_TISCHE: readonly DorfTisch[] = [
  { game: 'tic-tac-toe', name: 'Tic-Tac-Toe' },
  { game: 'four-in-a-row', name: 'Vier in einer Reihe' },
  { game: 'mill', name: 'Mühle' },
];

export function tablesEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]tische=([^&#]*)/.exec(search)?.[1];
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:tische') !== '0';
  } catch {
    return true;
  }
}

/**
 * Portal im Dorf (D3 #1897): ein Torbogen mit einem Ziel außerhalb des Dorfs. Die Web-App liefert die Liste in der
 * Reihenfolge von `KloetzchenVariant.portalSites`; die Bühne zeigt Schild und Knopf und meldet das Durchgehen
 * (`onUsePortal`). Nur Name, Symbol und eine Kurzzeile, nie Freitext.
 */
export interface DorfPortal {
  id: string;
  name: string;
  symbol: string;
  /** Kurzzeile fürs Schild, z. B. „3D-Jump’n’Run · 2 Spielende in offenen Runden“. */
  text: string;
}
