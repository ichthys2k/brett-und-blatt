/**
 * Übernahme einer alten Echazwerk-Fabrik: Sie kommt als Kopie neben die eigene, Zeichen für Zeichen. Der alte Stand wird nur
 * gelesen. Jeder alte Platz lässt sich einmal übernehmen; eine vorhandene Kopie wird nie ersetzt.
 */
import { loadFactory, type SiteSpec } from '@brett-und-blatt/fabrik';
import type { Plant, Worksite } from './worksite';

/** Ein alter Stand, wie er auf dem Gerät liegt: die Einträge von `saveFactory`, dazu `zeit` und in den Spielstufen `stufe`. */
export type LegacySave = Readonly<Record<string, string>>;

export type AdoptResult = { ok: true; worksite: Worksite } | { ok: false; reason: 'taken' | 'newer' | 'broken' };

/** `source`: Kennung des alten Platzes. `specs`: die Werkorte mit den Regeln der alten Stufe. */
export function adoptFactory(worksite: Worksite, source: string, legacy: LegacySave, specs: readonly SiteSpec[], now: number): AdoptResult {
  if (worksite.plants.some((plant) => plant.id === source)) return { ok: false, reason: 'taken' };
  const { zeit, stufe, ...saved } = legacy;
  const read = loadFactory(specs, saved);
  if (!read.ok) return { ok: false, reason: read.reason === 'newer' ? 'newer' : 'broken' };
  const time = Number(zeit ?? NaN);
  const plant: Plant = {
    id: source,
    saved,
    computedUntil: Number.isSafeInteger(time) && time > 0 ? time : null,
    anchors: [],
    origin: { adoptedAt: now, level: stufe ?? null },
  };
  return { ok: true, worksite: { ...worksite, plants: [...worksite.plants, plant] } };
}
