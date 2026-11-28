/*
 * Pflanzen des Hofs (#988, Plan `docs/spiele/brezelbach-hof.md` Abschnitt 4): die fünf Gaben, die in Brezelbach schon beim Erntedank
 * vorkommen. Jede braucht eine feste Zeit **und** eine feste Zahl Gießungen; keine ist zufällig, nichts verwelkt.
 */

export type PlantId = 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis';

export interface Plant {
  id: PlantId;
  name: string;
  emoji: string;
  /** So lange wächst sie mindestens (ms). */
  growMs: number;
  /** So oft muss sie gegossen sein. */
  water: number;
  /** So viel Ernte bringt ein Beet. */
  yield: number;
}

const MIN = 60_000;
const HOUR = 60 * MIN;

export const PLANTS: readonly Plant[] = [
  { id: 'weizen', name: 'Weizen', emoji: '🌾', growMs: 20 * MIN, water: 2, yield: 3 },
  { id: 'honig', name: 'Honigblume', emoji: '🌼', growMs: 45 * MIN, water: 3, yield: 3 },
  { id: 'salz', name: 'Salzkraut', emoji: '🌿', growMs: 90 * MIN, water: 3, yield: 2 },
  { id: 'aepfel', name: 'Apfelbaum', emoji: '🍎', growMs: 4 * HOUR, water: 4, yield: 4 },
  { id: 'kuerbis', name: 'Kürbis', emoji: '🎃', growMs: 8 * HOUR, water: 5, yield: 5 },
];

const BY_ID = new Map(PLANTS.map((p) => [p.id, p]));
export const plantById = (id: unknown): Plant | undefined => BY_ID.get(id as PlantId);
export const isPlantId = (id: unknown): id is PlantId => BY_ID.has(id as PlantId);
