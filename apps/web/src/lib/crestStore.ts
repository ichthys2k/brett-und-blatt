import type { CrestProgress } from '@brett-und-blatt/engine';
import { loadBook } from './chronikStore';
import { games } from './registry';
import { buildProgress, crestProgressOf, type Progress } from './unlocks';

/*
 * Zähler dieses Passes fürs Freischalten (Figurenteile, Vorhaben #135). Das Spielerwappen selbst gibt es in der
 * Oberfläche nicht mehr; ein gespeichertes bleibt unter `brett-und-blatt:wappen` liegen.
 */

/** Die Zähler dieses Passes aus dem Freischalt-Baustein (#569), ohne Entwürfe. */
export function currentCrestStats(): Progress {
  return buildProgress({ book: loadBook(), knownGameIds: new Set(games.map((game) => game.id)) });
}

/** Was dieser Pass erreicht hat – daraus ergibt sich, welche Teile frei sind. */
export function crestProgress(): CrestProgress {
  return crestProgressOf(currentCrestStats());
}
