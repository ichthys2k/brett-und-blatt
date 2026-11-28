/*
 * Pflanzen des Hofs (#988, Plan `docs/spiele/brezelbach-hof.md` Abschnitt 4): die fünf Gaben, die in Brezelbach schon beim Erntedank
 * vorkommen. Jede braucht eine feste Zeit **und** eine feste Zahl Gießungen; keine ist zufällig, nichts verwelkt.
 */

export type BasePlantId = 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis';
export type HybridId = 'honigweizen' | 'salzweizen' | 'apfelweizen' | 'kuerbisweizen' | 'honigsalz' | 'honigapfel' | 'honigkuerbis' | 'salzapfel' | 'salzkuerbis' | 'apfelkuerbis';
export type PlantId = BasePlantId | HybridId;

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
  /** Eine Kreuzung (Phase H3): aus diesen zwei Grundpflanzen; fehlt bei den Grundpflanzen. */
  parents?: readonly [BasePlantId, BasePlantId];
}

const MIN = 60_000;
const HOUR = 60 * MIN;

export const BASE_PLANTS: readonly Plant[] = [
  { id: 'weizen', name: 'Weizen', emoji: '🌾', growMs: 20 * MIN, water: 2, yield: 3 },
  { id: 'honig', name: 'Honigblume', emoji: '🌼', growMs: 45 * MIN, water: 3, yield: 3 },
  { id: 'salz', name: 'Salzkraut', emoji: '🌿', growMs: 90 * MIN, water: 3, yield: 2 },
  { id: 'aepfel', name: 'Apfelbaum', emoji: '🍎', growMs: 4 * HOUR, water: 4, yield: 4 },
  { id: 'kuerbis', name: 'Kürbis', emoji: '🎃', growMs: 8 * HOUR, water: 5, yield: 5 },
];

/** Die Kreuzungen (Phase H3): fest und vorher sichtbar, nie vom Zufall abhängig. Name und Zeichen je Paar, Werte aus den Eltern. */
const HYBRID_DATA: readonly { id: HybridId; name: string; emoji: string; parents: readonly [BasePlantId, BasePlantId] }[] = [
  { id: 'honigweizen', name: 'Honigkorn', emoji: '🌻', parents: ['weizen', 'honig'] },
  { id: 'salzweizen', name: 'Salzähre', emoji: '🧂', parents: ['weizen', 'salz'] },
  { id: 'apfelweizen', name: 'Apfelähre', emoji: '🍞', parents: ['weizen', 'aepfel'] },
  { id: 'kuerbisweizen', name: 'Kürbiskorn', emoji: '🥜', parents: ['weizen', 'kuerbis'] },
  { id: 'honigsalz', name: 'Salzblüte', emoji: '🌸', parents: ['honig', 'salz'] },
  { id: 'honigapfel', name: 'Honigapfel', emoji: '🍯', parents: ['honig', 'aepfel'] },
  { id: 'honigkuerbis', name: 'Honigkürbis', emoji: '🧡', parents: ['honig', 'kuerbis'] },
  { id: 'salzapfel', name: 'Salzapfel', emoji: '🍏', parents: ['salz', 'aepfel'] },
  { id: 'salzkuerbis', name: 'Salzkürbis', emoji: '🌰', parents: ['salz', 'kuerbis'] },
  { id: 'apfelkuerbis', name: 'Herbstfrucht', emoji: '🍂', parents: ['aepfel', 'kuerbis'] },
];

const baseOf = (id: BasePlantId): Plant => BASE_PLANTS.find((p) => p.id === id)!;

/** Eine Kreuzung wächst eineinhalbmal so lang wie der Durchschnitt der Eltern, braucht so oft Wasser wie die durstigere Mutterpflanze und bringt etwas mehr. */
export const HYBRIDS: readonly Plant[] = HYBRID_DATA.map((h): Plant => {
  const [a, b] = [baseOf(h.parents[0]), baseOf(h.parents[1])];
  return {
    id: h.id,
    name: h.name,
    emoji: h.emoji,
    growMs: Math.round(((a.growMs + b.growMs) / 2) * 1.5),
    water: Math.max(a.water, b.water),
    yield: Math.ceil((a.yield + b.yield) / 2) + 1,
    parents: h.parents,
  };
});

/** Alle Pflanzen: erst die Grundpflanzen, dann die Kreuzungen (die Reihenfolge gilt für Bitmasken). */
export const PLANTS: readonly Plant[] = [...BASE_PLANTS, ...HYBRIDS];

/** Was entsteht, wenn man zwei Grundpflanzen kreuzt (in beliebiger Reihenfolge); `undefined`, wenn nichts. */
export function crossResult(a: unknown, b: unknown): Plant | undefined {
  if (a === b) return undefined;
  return HYBRIDS.find((h) => h.parents && ((h.parents[0] === a && h.parents[1] === b) || (h.parents[0] === b && h.parents[1] === a)));
}

/** Nummer einer Pflanze in `PLANTS` (für Bitmasken), -1 wenn unbekannt. */
export const plantIndex = (id: unknown): number => PLANTS.findIndex((p) => p.id === id);

const BY_ID = new Map(PLANTS.map((p) => [p.id, p]));
export const plantById = (id: unknown): Plant | undefined => BY_ID.get(id as PlantId);
export const isPlantId = (id: unknown): id is PlantId => BY_ID.has(id as PlantId);
