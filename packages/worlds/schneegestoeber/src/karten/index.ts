import { GRAUKARTE_1KM, type MapSpec } from '../map';
import { URACHER_KESSEL } from './urach';

export { URACHER_KESSEL };
export { URACH_SOURCE } from './urach';

/** Karten der Aufstellung, die erste ist der Standard. */
export const MAPS = [URACHER_KESSEL, GRAUKARTE_1KM] as const satisfies readonly MapSpec[];
export type MapId = 'uracher-kessel' | 'graukarte-1km';
export const MAP_IDS: readonly MapId[] = ['uracher-kessel', 'graukarte-1km'];
export const mapById = (id: unknown): MapSpec | undefined => MAPS.find((m) => m.id === id);
