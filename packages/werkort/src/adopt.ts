/**
 * Übernahme einer alten Echazwerk-Fabrik: Sie kommt als Kopie in den Werkort, Zeichen für Zeichen. Der alte Stand wird nur
 * gelesen. Übernommen wird nur in einen Werkort ohne Fabrik, sonst ließen sich Waren beliebig vervielfachen.
 */
import { loadFactory, type SiteSpec } from '@brett-und-blatt/fabrik';
import type { Worksite } from './worksite';

/** Ein alter Stand, wie er auf dem Gerät liegt: die Einträge von `saveFactory`, dazu `zeit` und in den Spielstufen `stufe`. */
export type LegacySave = Readonly<Record<string, string>>;

export type AdoptResult = { ok: true; worksite: Worksite } | { ok: false; reason: 'occupied' | 'newer' | 'broken' };

/** `specs`: die Werkorte mit den Regeln der alten Stufe. */
export function adoptFactory(worksite: Worksite, source: string, legacy: LegacySave, specs: readonly SiteSpec[], now: number): AdoptResult {
  if (worksite.plant) return { ok: false, reason: 'occupied' };
  const { zeit, stufe, ...saved } = legacy;
  const read = loadFactory(specs, saved);
  if (!read.ok) return { ok: false, reason: read.reason === 'newer' ? 'newer' : 'broken' };
  const time = Number(zeit ?? NaN);
  const plant = {
    saved,
    computedUntil: Number.isSafeInteger(time) && time > 0 ? time : null,
    anchors: [],
    origin: { source, adoptedAt: now, level: stufe ?? null },
  };
  return { ok: true, worksite: { ...worksite, plant } };
}
