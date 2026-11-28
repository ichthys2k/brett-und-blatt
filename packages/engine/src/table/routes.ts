/**
 * Wege mit Wahl (Tisch-Baukasten S3b, #966): Führen mehrere Züge über denselben Weg (Umwandlung beim Schach,
 * verschiedene Sprungwege bei der Dame), endet jeder dieser Wege mit einem Wahlknopf mit dem Zugtext.
 */
import { spotKey, type ActionKind, type ButtonsZone, type Spot, type TableAction } from './types';

export interface Route {
  path: Spot[];
  move: number;
  label: string;
}

/** Handlungen aus Wegen; gleiche Wege bekommen Wahlknöpfe in der Zone `zoneId` (zurückgegeben, falls nötig). */
export function routeActions(routes: readonly Route[], kind: ActionKind = 'move', zoneId = 'wahl'): { actions: TableAction[]; choices: ButtonsZone | null } {
  const groups = new Map<string, Route[]>();
  for (const r of routes) {
    const key = r.path.map(spotKey).join('>');
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const actions: TableAction[] = [];
  const labels: string[] = [];
  for (const g of groups.values()) {
    if (g.length === 1) actions.push({ kind, path: g[0]!.path, move: g[0]!.move });
    else
      for (const r of g) {
        actions.push({ kind, path: [...r.path, { zone: zoneId, at: labels.length }], move: r.move });
        labels.push(r.label);
      }
  }
  return { actions, choices: labels.length ? { kind: 'buttons', id: zoneId, buttons: labels.map((label) => ({ label })) } : null };
}
