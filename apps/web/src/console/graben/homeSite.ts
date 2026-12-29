/** Der feste Stand eines Passes im Aufbauspiel: ein Werkort für Graben und Fabrik, nur auf diesem Gerät (`?aufbau=1`). */
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { deviceStore, openPart, type WorksitePart, type WorksitePort } from '../../lib/worksiteHub';
import { worksiteId } from '../../lib/worksiteStore';

/** Speichert der Browser nichts, gilt für diesen Besuch eine flüchtige Kennung. */
let passing: string | null = null;
export const homeId = (): string => worksiteId() ?? (passing ??= crypto.randomUUID());

const openHome = (part: WorksitePart): Promise<WorksitePort> => {
  const id = homeId();
  return openPart(part, id, () => deviceStore(id, DIG_VERSIONS));
};

export const homeDig = (): Promise<WorksitePort> => openHome('dig');
export const homeFactory = (): Promise<WorksitePort> => openHome('factory');
