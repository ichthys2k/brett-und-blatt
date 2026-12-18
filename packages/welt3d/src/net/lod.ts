/*
 * Detailstufe für Fernfiguren (#1764, M5), rein und ohne three.js.
 *
 * Bis `LOD_FULL_DISTANCE` (25 m) wird eine Figur voll gezeichnet (Animation, Haustier, Namensschild); darüber vereinfacht
 * (gemeinsame Geometrie, keine Animation) und jenseits `LOD_HIDDEN_DISTANCE` (80 m, wie der Posenradius des Servers)
 * gar nicht. Bei vielen Figuren schrumpft die volle Stufe, damit die Zeichenaufrufe im Rahmen bleiben (`LOD_DRAW_BUDGET`).
 */

export type FigureDetail = 'full' | 'simple' | 'hidden';

export const LOD_FULL_DISTANCE = 25;
export const LOD_HIDDEN_DISTANCE = 80;
/** Zeichenaufrufe, die alle Fernfiguren zusammen höchstens kosten dürfen (volle Figur etwa 12, einfache 1 über Instancing). */
export const LOD_DRAW_BUDGET = 160;
export const LOD_FULL_DRAW_COST = 12;
/** Es bleiben mindestens so viele volle Figuren in der Nähe, auch bei 64 Spielern. */
export const LOD_MIN_FULL = 4;

/** Wie viele Figuren höchstens in voller Stufe gezeichnet werden, wenn `count` Figuren sichtbar sind. */
export function fullDetailBudget(count: number): number {
  if (!(count > 0)) return 0;
  const simple = Math.max(0, count - LOD_MIN_FULL);
  // Einfache Figuren kosten je einen Aufruf (instanziert: höchstens ein Aufruf für alle, hier vorsichtig je Figur).
  const room = Math.floor((LOD_DRAW_BUDGET - Math.min(simple, count)) / LOD_FULL_DRAW_COST);
  return Math.max(Math.min(LOD_MIN_FULL, count), Math.min(count, room));
}

/**
 * Detailstufe einer Figur im Abstand `distance` (m) bei `count` sichtbaren Fernfiguren. Die Zahl der vollen Figuren
 * deckelt `fullDetailBudget`: wer innerhalb des Budgets liegt, bekommt `full`; das entscheidet `lodAssign` für die Gruppe.
 */
export function lodFor(distance: number, count: number): FigureDetail {
  if (!Number.isFinite(distance)) return 'hidden';
  if (distance > LOD_HIDDEN_DISTANCE) return 'hidden';
  if (distance > LOD_FULL_DISTANCE) return 'simple';
  return fullDetailBudget(count) > 0 ? 'full' : 'simple';
}

/**
 * Weist einer ganzen Gruppe die Stufen zu: die nächsten Figuren innerhalb von 25 m bekommen `full`, höchstens so viele
 * wie das Zeichenbudget zulässt, alle anderen `simple`, weit entfernte `hidden`.
 */
export function lodAssign<T extends { id: string; distance: number }>(figures: readonly T[]): Map<string, FigureDetail> {
  const out = new Map<string, FigureDetail>();
  const visible = figures.filter((f) => Number.isFinite(f.distance) && f.distance <= LOD_HIDDEN_DISTANCE);
  const budget = fullDetailBudget(visible.length);
  const nearest = [...visible].sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : 1));
  let full = 0;
  for (const f of figures) out.set(f.id, 'hidden');
  for (const f of nearest) {
    if (f.distance <= LOD_FULL_DISTANCE && full < budget) {
      out.set(f.id, 'full');
      full += 1;
    } else out.set(f.id, 'simple');
  }
  return out;
}

/** Ungefähre Zeichenaufrufe der Gruppe (volle Figuren 12, einfache 1) – für Prüfungen und die Anzeige. */
export function estimateDrawCalls(assign: ReadonlyMap<string, FigureDetail>): number {
  let calls = 0;
  for (const d of assign.values()) calls += d === 'full' ? LOD_FULL_DRAW_COST : d === 'simple' ? 1 : 0;
  return calls;
}
