/**
 * Was die Fabriken eines Werkorts in Abwesenheit geschafft haben. Rein und ohne Uhr: Die Zeit gibt der Aufrufer herein, und gleiche
 * Eingaben ergeben Zeichen für Zeichen denselben Stand.
 */
import { TICKS_PER_SECOND, catchUp, extraEntries, loadFactory, saveFactory, type Factory, type SavedFactory, type SiteSpec } from '@brett-und-blatt/fabrik';
import type { Plant, Worksite } from './worksite';

const MINUTE_MS = 60_000;
const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Kürzere Lücken rechnet das Gerät selbst. So bekommt ein laufendes Spiel keine neue Revision, nur weil jemand zuschaut. */
export const ABSENCE_FROM_MS = 5 * MINUTE_MS;
/** Länger arbeitet eine Fabrik nicht allein weiter, wie am Gerät. */
export const ABSENCE_MAX_MS = 30 * 24 * 60 * MINUTE_MS;
/**
 * Rechenbudget je Werkort (gerechnete Takte mal Größe). Eine Zeitgrenze ginge nicht: Beim Anbieter steht die Uhr still, solange
 * gerechnet wird. Vier volle Orte brauchen rund 3 Millionen und bleiben damit genau; Messwerte in `docs/spiele/gruppenstand.md`.
 */
const WORK_LIMIT = 10_000_000;
/** Laden und Sichern zählt das Budget nicht mit. Vier volle Orte haben rund 600.000 Zeichen. */
const MAX_PLANT_CHARS = 1_000_000;

/** Die Orte, auf denen eine Fabrik steht; `null`, wenn sie nicht nachgeholt wird. */
export type PlantSites = (plant: string, saved: SavedFactory) => readonly SiteSpec[] | null;

/**
 * Zusatzeinträge weiterreichen. Der Boden wird hier nicht mitgegraben: `abgegraben` hält je Ort und Vorkommen fest, bis wohin er
 * gefolgt ist, damit das Gerät den Rest nachholt.
 */
function extras(saved: SavedFactory, before: Factory): SavedFactory {
  const kept = extraEntries(saved);
  if (kept.abgegraben === undefined) {
    const dug = before.sites.flatMap((site) => [...site.deposits.values()].filter((d) => d.mined > 0).map((d) => [site.id, d.id, d.mined]));
    if (dug.length > 0) kept.abgegraben = JSON.stringify(dug);
  }
  return kept;
}

export interface Absence {
  /** Uhrzeiten in Millisekunden. */
  from: number;
  until: number;
  /** Wurde etwas geschätzt statt genau gerechnet? */
  estimated: boolean;
}

/** `null`, wenn sich nichts geändert hat. Was sich nicht lesen lässt, bleibt, wie es ist. Die Revision zählt der Aufrufer weiter. */
export function catchUpWorksite(worksite: Worksite, now: number, sites: PlantSites): { worksite: Worksite; absence: Absence } | null {
  let absence: Absence | null = null;
  let spent = 0;
  const plants = worksite.plants.map((plant): Plant => {
    const from = plant.computedUntil;
    const specs = sites(plant.id, plant.saved);
    if (!specs || from === null || now - from < ABSENCE_FROM_MS) return plant;
    if (Object.values(plant.saved).reduce((sum, text) => sum + text.length, 0) > MAX_PLANT_CHARS) return plant;
    const loaded = loadFactory(specs, plant.saved);
    if (!loaded.ok) return plant;
    const ticks = Math.floor(Math.min(now - from, ABSENCE_MAX_MS) / TICK_MS);
    const kept = extras(plant.saved, loaded.factory);
    const before = spent;
    const { factory, estimated } = catchUp(loaded.factory, ticks, { spent: (work) => (spent = before + work) / WORK_LIMIT });
    // Der Rest eines Takts bleibt für das nächste Mal; was über die Höchstdauer hinausgeht, verfällt.
    const until = now - from > ABSENCE_MAX_MS ? now : from + ticks * TICK_MS;
    absence = { from: Math.min(from, absence?.from ?? from), until: Math.max(until, absence?.until ?? until), estimated: estimated > 0 || (absence?.estimated ?? false) };
    return { ...plant, saved: saveFactory(factory, kept), computedUntil: until };
  });
  return absence && { worksite: { ...worksite, plants }, absence };
}
