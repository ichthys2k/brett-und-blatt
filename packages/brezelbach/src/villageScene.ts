import { BUILDINGS, type BuildingId } from './buildings';
import { CITY_RANKS } from './rights';
import { owned, stageNow, type BrezelbachState } from './state';

/*
 * Das sichtbare Dorf (#864): Auf einer gemalten Landschaft stehen die gekauften Gebäude an festen Plätzen. Hier nur die
 * Anordnung als reine Daten und Funktion; Bilder und Oberfläche liegen in `apps/web/src/console/brezelbach/`.
 * Maße in Prozent der Szene (16:9): `x` Mitte, `y` Standlinie (Unterkante) von oben, `size` Breite des quadratischen Bilds.
 * Drei Reihen mit Tiefe: hinten klein und hoch (die großen Bauten), vorn groß und tief (die ersten).
 */

export interface ScenePlace {
  x: number;
  y: number;
  size: number;
}

/** Verhältnis der Szene (Breite zu Höhe). */
export const SCENE_ASPECT = 16 / 9;

export const SCENE_PLACES: Readonly<Record<BuildingId, ScenePlace>> = {
  // ganz hinten (Spätspiel)
  'bake-academy': { x: 27, y: 40, size: 11 },
  'star-tower': { x: 73, y: 40, size: 11 },
  // hintere Reihe
  'castle-kitchen': { x: 17, y: 50, size: 13 },
  monastery: { x: 34, y: 50, size: 13 },
  'royal-bakery': { x: 50, y: 50, size: 17 },
  'dragon-oven': { x: 67, y: 50, size: 13 },
  fair: { x: 83, y: 50, size: 13 },
  // mittlere Reihe
  bridge: { x: 14, y: 69, size: 14 },
  tavern: { x: 31, y: 69, size: 14 },
  'market-stall': { x: 48, y: 69, size: 14 },
  saltworks: { x: 65, y: 69, size: 14 },
  mill: { x: 82, y: 69, size: 14 },
  // vordere Reihe
  'dough-bowl': { x: 22, y: 90, size: 15 },
  oven: { x: 39, y: 90, size: 15 },
  'pretzel-shop': { x: 56, y: 90, size: 15 },
  beehive: { x: 73, y: 90, size: 15 },
};

/**
 * Kennung des Bilds mit dem Stadtrand der aktuellen Stufe des Stadtrechts (#873, Datei `rang-<Kennung>.webp`): Stadtmauer,
 * Rathaus, Reichstor, Schloss; `null` im Marktflecken. Jede Stufe enthält die vorige.
 */
export function rankLayerMotif(state: BrezelbachState): string | null {
  const stage = stageNow(state);
  return stage > 0 ? `rang-${CITY_RANKS[stage]!.id}` : null;
}

export interface SceneItem extends ScenePlace {
  id: BuildingId;
  /** Anzahl Stück dieser Art im aktuellen Abschnitt. */
  count: number;
}

/** Die gekauften Gebäude mit ihren Plätzen, von hinten nach vorn (so legen sie sich richtig übereinander). */
export function villageScene(state: BrezelbachState): SceneItem[] {
  return BUILDINGS.flatMap((building) => {
    const count = owned(state, building.id);
    return count > 0 ? [{ id: building.id, count, ...SCENE_PLACES[building.id] }] : [];
  }).sort((a, b) => a.y - b.y || a.x - b.x);
}
