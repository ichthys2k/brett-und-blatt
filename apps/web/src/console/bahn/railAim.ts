/*
 * Die Strecke folgt dem Zeiger: Wohin er zeigt (Maus, gezogener Finger, Bildmitte beim Schieben mit den Knöpfen) und was ein
 * Antippen dort ergäbe. Rein, ohne React, three und DOM.
 */
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { issueText, planRail, type EarthRules, type Peg, type Plan } from './railModel';

export interface Point {
  x: number;
  z: number;
}

/** Auf ganze Meter gerundet; nur ein neuer Meter wird gemeldet. */
export function createAim() {
  let at: Point | null = null;
  const listeners = new Set<() => void>();
  return {
    get: (): Point | null => at,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    set(next: Point | null): void {
      const to = next && { x: Math.round(next.x), z: Math.round(next.z) };
      if (to?.x === at?.x && to?.z === at?.z) return;
      at = to;
      for (const listener of listeners) listener();
    },
  };
}

export interface Preview {
  plan: Plan;
  fits: boolean;
  /** Ein Satz dazu, damit nicht nur die Farbe spricht. */
  line: string;
}

/** Führt die Strecke schon von einem Lager zu einem auf einem anderen Platz? Dann hängt nichts mehr am Zeiger. */
export const joined = ({ from, to }: Pick<Plan, 'from' | 'to'>): boolean => !!from && !!to && from.area !== to.area;

/** Die Strecke mit dem Pflock am Zeiger; `null`, wenn nichts am Zeiger hängt. Geurteilt wird über den Boden und den Anfang. */
export function preview(works: Works, pegs: readonly Peg[], next: Peg | number | null, options: { radius?: number; grade?: number; earth?: EarthRules | null; instead?: Parameters<EarthRules['problems']>[1] } = {}): Preview | null {
  if (pegs.length === 0 || next === null || typeof next === 'number' || joined(planRail(works, pegs, options))) return null;
  const plan = planRail(works, [...pegs, next], options);
  // Zwischen den Lagern fehlt nur noch das Ende; das ist unterwegs kein Fehler.
  const ground = plan.survey.issues.map(issueText)[0] ?? (joined(plan) ? plan.problems[0] : undefined);
  if (!plan.from) return { plan, fits: false, line: plan.problems[0]! };
  if (ground) {
    // Unterwegs zählt nur, was nicht geht; wie man es ändert, sagt Mats nach dem Tippen.
    const why = `Am Zeiger: ${ground.split(/(?<=\.) /)[0]}`;
    return { plan, fits: false, line: pegs.length === 1 && joined(plan) ? `${why} Tippen sucht einen Weg.` : why };
  }
  const length = Math.round((plan.survey.line?.length ?? 0) / 100);
  return { plan, fits: true, line: joined(plan) ? `Am Zeiger: ${length} m bis zum Lager, passt. Tippen plant die Strecke.` : `Am Zeiger: ${length} m, passt.` };
}
