/** Der feste Stand eines Passes im Aufbauspiel: ein Werkort für Graben und Fabrik, nur auf diesem Gerät (`?aufbau=1`). */
import { TERRAIN_PLANT } from '@brett-und-blatt/fabrik';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { deviceStore, openPart, type WorksitePart, type WorksitePort } from '../../lib/worksiteHub';
import { hasWorksite, worksiteId } from '../../lib/worksiteStore';

/** Speichert der Browser nichts, gilt für diesen Besuch eine flüchtige Kennung. */
let passing: string | null = null;
export const homeId = (): string => worksiteId() ?? (passing ??= crypto.randomUUID());

const openHome = (part: WorksitePart): Promise<WorksitePort> => {
  const id = homeId();
  return openPart(part, id, () => deviceStore(id, DIG_VERSIONS));
};

export const homeDig = (): Promise<WorksitePort> => openHome('dig');
export const homeFactory = (): Promise<WorksitePort> => openHome('factory');

/** Ist am festen Stand schon eine Fabrik gesichert? Nur gelesen; bei Speicherfehlern `false`. */
export async function hasHomeFactory(): Promise<boolean> {
  try {
    const id = homeId();
    if (!(await hasWorksite(id))) return false;
    const read = await deviceStore(id, DIG_VERSIONS).load();
    return read.ok && (read.worksite?.plants.some((plant) => plant.id === TERRAIN_PLANT) ?? false);
  } catch {
    return false;
  }
}
