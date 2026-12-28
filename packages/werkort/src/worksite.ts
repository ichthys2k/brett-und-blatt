/**
 * Ein Werkort im Gelände: Gruben, Fabrik und Beutel eines Spielers (später einer Gruppe). Gemeinsame Abbauberge gehören nicht dazu.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';
import { newStamp, type Column, type FrozenGround, type LayerStamp, type Region, type WorldVersions } from '@brett-und-blatt/gelaende';
import { EMPTY_BAG, type Bag } from './bag';

/** Ein erschlossenes Gebiet. `columns` und `sliding` haben die Form von `SiteState` des Rutschmodells. */
export interface Pit {
  region: Region;
  /** Bleibt so, wie das Gebiet erschlossen wurde; nur `revision` zählt weiter. */
  stamp: LayerStamp;
  ground: FrozenGround;
  /** Nur Säulen, die sich vom festgeschriebenen Boden unterscheiden, nach `regionIndex` geordnet. */
  columns: readonly (readonly [index: number, column: Column])[];
  /** Punkte, die das Rutschen noch prüft, in ihrer Reihenfolge. */
  sliding: readonly number[];
}

/** Wo die Ecke einer Baufläche im Gelände liegt (Rasterpunkt). */
export interface SiteAnchor {
  site: number;
  i: number;
  j: number;
}

/** Woher eine übernommene Fabrik stammt. */
export interface Origin {
  /** Kennung des alten Platzes, z. B. `stufe`. */
  source: string;
  /** Uhrzeit der Übernahme in Millisekunden. */
  adoptedAt: number;
  /** Der Eintrag `stufe` des alten Stands, Zeichen für Zeichen; `null` in der freien Fabrik. */
  level: string | null;
}

export interface Plant {
  /** Einträge aus `saveFactory`. Hier ungelesen: Format und Fassungen gehören dem Rechenkern. */
  saved: SavedFactory;
  /** Uhrzeit in Millisekunden, bis zu der die Fabrik gerechnet ist; `null` = unbekannt, dann wird nichts nachgeholt. */
  computedUntil: number | null;
  /** Orte ohne Eintrag haben noch keinen Platz im Gelände. */
  anchors: readonly SiteAnchor[];
  origin: Origin | null;
}

export interface Worksite {
  /** Zufällige Kennung; zugleich `owner` aller Gebiete. */
  id: string;
  /** Zählt jede Sicherung; das übernimmt die Ablage. */
  revision: number;
  /** Takt des Geländes und Nummer des nächsten Befehls (`TerrainCommand`). */
  tick: number;
  nextSeq: number;
  bag: Bag;
  pits: readonly Pit[];
  plant: Plant | null;
}

export const createWorksite = (id: string): Worksite => ({ id, revision: 0, tick: 0, nextSeq: 0, bag: EMPTY_BAG, pits: [], plant: null });

export const openPit = (region: Region, ground: FrozenGround, world: WorldVersions): Pit =>
  ({ region, stamp: newStamp(world), ground, columns: [], sliding: [] });
