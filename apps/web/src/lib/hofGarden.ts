import { noteGardenAlbum } from '@brett-und-blatt/hof';
import { deviceCounterId } from './deviceCounter';
import { updateHof } from './hofStore';

/*
 * Klostergarten → Pflanzen-Album des Hofs (#1015, Konzept `docs/spiele/klostergarten.md` Abschnitt 7): Am Partieende landen die
 * Pflanzen, die der eigene Platz angewachsen im Garten hatte, im Album des Hofs. Sonst nichts – kein Wasser, keine Ernte, keine
 * Kreuzungen zum Säen. Gelesen wird nur die Sicht des eigenen Platzes; die Form prüft diese Datei selbst, ohne das Spiel zu laden.
 */

export const GARDEN_GAME = 'monastery-garden';

/** Angewachsene Pflanzen eines Platzes aus der Sicht des Klostergartens; leer bei fremder Form. */
export function grownPlants(view: unknown, seat: number): string[] {
  const gardens = (view as { gardens?: unknown } | null)?.gardens;
  const garden = Array.isArray(gardens) ? gardens[seat] : null;
  if (!Array.isArray(garden)) return [];
  const out = new Set<string>();
  for (const cell of garden) {
    if (cell && typeof cell === 'object' && (cell as { grown?: unknown }).grown === true) {
      const plant = (cell as { plant?: unknown }).plant;
      if (typeof plant === 'string') out.add(plant);
    }
  }
  return [...out];
}

/** Trägt die Pflanzen ins Hof-Album des aktiven Passes ein. */
export function noteGardenGame(view: unknown, seat: number): void {
  const plants = grownPlants(view, seat);
  if (plants.length === 0) return;
  updateHof((state) => noteGardenAlbum(state, deviceCounterId(), plants));
}
