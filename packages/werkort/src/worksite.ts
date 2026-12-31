/**
 * Ein Werkort im Gelände: Gruben, Fabrik und Beutel eines Spielers (später einer Gruppe). Gemeinsame Abbauberge gehören nicht dazu.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';
import { newStamp, type Column, type ForestState, type FrozenForest, type FrozenGround, type LayerStamp, type Region, type TerrainOrder, type WorldVersions } from '@brett-und-blatt/gelaende';
import { EMPTY_BAG, type Bag } from './bag';
import type { Credit } from './credit';
import { EMPTY_GEAR, type Gear } from './gear';
import type { Heap, SoilHeap } from './heaps';
import type { JobRecord } from './jobs';
import type { Station } from './stations';
import type { WildCut } from './wild';

/** Kennungen von Gebieten und Fabriken; sie stehen in Schlüsseln und enthalten deshalb keinen Doppelpunkt. */
export const PART_ID = /^[a-z0-9-]{1,40}$/;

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

/** Ein erschlossenes Waldgebiet. Es darf über einer Grube liegen; Kennungen gelten nur unter den Wäldern. */
export interface Grove {
  region: Region;
  /** Der Wald beim Erschließen, danach unverändert. */
  natural: FrozenForest;
  state: ForestState;
  /** Uhrzeit des Erschließens in Millisekunden. Von ihr aus zählt die Uhr des Walds, denn er wächst auch ohne Spiel. */
  openedAt: number;
  /** Letzter Takt, damit eine zurückgestellte Uhr nichts wieder schrumpfen lässt. */
  tick: number;
}

/** Wo die Ecke einer Baufläche im Gelände liegt (Rasterpunkt). */
export interface SiteAnchor {
  site: number;
  i: number;
  j: number;
}

/** Herkunft einer übernommenen Fabrik. */
export interface Origin {
  /** Uhrzeit der Übernahme in Millisekunden. */
  adoptedAt: number;
  /** Der Eintrag `stufe` des alten Stands, Zeichen für Zeichen; `null` in der freien Fabrik. */
  level: string | null;
}

/** Die Fabrik im Gelände, die zu den Kapiteln gehört. */
export const HOME_PLANT = 'heimat';

/**
 * Eine Fabrik. Übernommene stehen außerhalb der Kapitel: Ihre Waren und ihre Stufe zählen dort nicht und wandern nicht in den
 * Beutel oder in andere Fabriken. Jede hat ihren eigenen Bestand.
 */
export interface Plant {
  /** `HOME_PLANT`, bei übernommenen die Kennung des alten Platzes. */
  id: string;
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
  gear: Gear;
  /** Was aus gemeinsamen Abbaubergen schon im Beutel ist; ändert sich immer zusammen mit ihm (`creditDug`). */
  credits: readonly Credit[];
  pits: readonly Pit[];
  groves: readonly Grove[];
  /** Gefällte und angeschlagene Bäume draußen in der Welt, nach Zeit, dann Ort (`withCut`). */
  wild: readonly WildCut[];
  /** Abgelegte Waren, nach Zeit, dann Ort (`withHeap`). */
  heaps: readonly Heap[];
  /** Geländeaufträge, in der Reihenfolge ihres Anlegens; jede Kennung einmal. */
  orders: readonly TerrainOrder[];
  /** Erdhaufen, nach `j`, `i`, Stoff (`changeSoil`). */
  soil: readonly SoilHeap[];
  /** Werkbank und Ofen, mit verschiedenen Feldern. */
  stations: readonly Station[];
  /** Aufträge der Leute, an denen schon etwas gebracht oder die abgeschlossen sind; jede Kennung einmal. */
  jobs: readonly JobRecord[];
  /** Mit verschiedenen Kennungen. */
  plants: readonly Plant[];
  /** Beutel und Werkzeug je Person, wenn eine Gruppe hier baut; `bag` und `gear` bleiben dann leer. Nach Kennung geordnet. */
  hands: readonly MemberHand[];
}

export interface MemberHand {
  /** Kennung in der Gruppe. */
  member: string;
  bag: Bag;
  gear: Gear;
}

export const createWorksite = (id: string): Worksite => ({ id, revision: 0, tick: 0, nextSeq: 0, bag: EMPTY_BAG, gear: EMPTY_GEAR, credits: [], pits: [], groves: [], wild: [], heaps: [], orders: [], soil: [], stations: [], jobs: [], plants: [], hands: [] });

export const openGrove = (region: Region, natural: FrozenForest, now: number): Grove => {
  if (!PART_ID.test(region.id)) throw new Error(`Ungültige Kennung ${region.id}`);
  return { region, natural, state: [], openedAt: now, tick: 0 };
};

export function openPit(region: Region, ground: FrozenGround, world: WorldVersions): Pit {
  if (!PART_ID.test(region.id)) throw new Error(`Ungültige Kennung ${region.id}`);
  return { region, stamp: newStamp(world), ground, columns: [], sliding: [] };
}
