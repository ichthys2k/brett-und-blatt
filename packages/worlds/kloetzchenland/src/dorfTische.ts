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
  /** Vorschaubild des Ziels (Adresse), falls aufgenommen. */
  image?: string;
}

/**
 * Ort im Dorf mit Nähe-Anzeige (D4 #1905): Mitte, Radius in Blöcken, optional Höhenbereich der Füße. `emotes` sind feste
 * Emotes aus `emotes.ts` (Knöpfe senden sie wie das Rad, mit Abkühlzeit); alles Weitere meldet die Bühne an die Web-App.
 */
export interface DorfPlace {
  id: string;
  name: string;
  at: readonly [number, number];
  radius: number;
  minY?: number;
  maxY?: number;
  text?: string;
  emotes?: readonly { id: string; label: string }[];
  /** Der erste Knopf des Orts liegt auch auf der Taste „Tischspiel öffnen“ (T bzw. Steuerkreuz rechts) und zeigt sie an. */
  primaryKey?: boolean;
}

/** Auskunft der Web-App zu einem Ort: Zeile fürs Schild und Knöpfe; `onPlaceAction` führt sie aus. */
export interface DorfPlaceInfo {
  text?: string;
  actions: readonly { id: string; label: string }[];
}

/** Der nächste Ort, an dem man steht (Mitte + 0,5 wie bei Tischen; Höhe der Füße `y` begrenzt `minY`/`maxY`). */
export function nearestPlace(places: readonly DorfPlace[], x: number, y: number, z: number): DorfPlace | null {
  let best: DorfPlace | null = null;
  let bestD = Infinity;
  for (const p of places) {
    if (p.minY !== undefined && y < p.minY) continue;
    if (p.maxY !== undefined && y >= p.maxY) continue;
    const d = (x - (p.at[0] + 0.5)) ** 2 + (z - (p.at[1] + 0.5)) ** 2;
    if (d <= p.radius * p.radius && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
