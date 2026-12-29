import { GRAUKARTE_1KM, type MapSpec } from '../map';
import { ACHALM } from './achalm';
import { ARENA_ID, VOELKER_ID, arena, voelkerwiese } from './arena';
import { LICHTENSTEIN } from './lichtenstein';
import { MUTSCHELBACH, MUTSCHELBACH_MAPS, REGIONS, type MutschelbachId } from './mutschelbach';
import { URACHER_KESSEL } from './urach';

export { REGIONS, installMutschelbach, isMutschelbach, mutschelbachParts, type MutschelbachId } from './mutschelbach';
export { ACHALM, ARENA_ID, MUTSCHELBACH, LICHTENSTEIN, URACHER_KESSEL, VOELKER_ID };

/** Karten der Aufstellung, die erste ist der Standard. */
export const MAPS = [URACHER_KESSEL, ACHALM, LICHTENSTEIN, ...MUTSCHELBACH_MAPS, GRAUKARTE_1KM] as const satisfies readonly MapSpec[];
export type MapId = 'uracher-kessel' | 'achalm' | 'lichtenstein' | MutschelbachId | 'graukarte-1km';
export const MAP_IDS: readonly MapId[] = ['uracher-kessel', 'achalm', 'lichtenstein', ...REGIONS.map((r) => r.id), 'graukarte-1km'];
/** Karte zur Kennung. Die Arena steht nicht zur Wahl (sie gehört fest zu ihrer Spielart), lässt sich aber laden. */
export const mapById = (id: unknown): MapSpec | undefined => (id === ARENA_ID ? arena().map : id === VOELKER_ID ? voelkerwiese().map : MAPS.find((m) => m.id === id));

/** Pflichtvermerk für alle Karten mit Höhen aus dem Geländemodell des Landes. */
export const LGL_SOURCE = 'Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (Geländemodell verkleinert und in der Höhe gestaucht)';

/** Hinweis zur Karte in der Aufstellung; `km` ist die Kantenlänge des Ausschnitts. */
export const MAP_NOTES: Readonly<Partial<Record<MapId, { text: (km: string) => string; source: string }>>> = {
  'uracher-kessel': { text: (km) => `Echte Landschaft rund um Bad Urach im Winter; jede Runde spielt in einem anderen Ausschnitt von ${km} km Kantenlänge.`, source: LGL_SOURCE },
  achalm: { text: (km) => `Der Reutlinger Hausberg im Winter: eine kleine Karte für kurze Runden mit langen Rodelhängen. Der Berg ist immer dabei, der Ausschnitt von ${km} km Kantenlänge wechselt.`, source: LGL_SOURCE },
  ...Object.fromEntries(REGIONS.map((r) => [r.id, { text: (km: string) => `Zum Ausprobieren: die aktuelle offene Welt Mutschelbach im Winter, Gebiet „${r.label}“; die Gewässer sind zugefroren. Jede Runde spielt in einem Ausschnitt von ${km} km Kantenlänge.`, source: 'Häuser und Bäume: Kenney (CC0)' }])),
  lichtenstein: { text: (km) => `Schloss, Tal und Hochfläche am Albtrauf über Honau im Winter. Das Schloss auf der Felskante ist immer dabei, der Ausschnitt von ${km} km Kantenlänge wechselt.`, source: LGL_SOURCE },
};
