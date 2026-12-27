/**
 * Wasserkraft: Ein Wasserrad treibt über Wellen alles an, was an Rad oder Welle grenzt. Eine Welle reicht auch über ein
 * einzelnes Bahnfeld hinweg. Wie die Bahnen wird das allein aus dem Bau abgeleitet, nie gespeichert.
 */
import { neighbour } from './grid';
import type { BuildingNode, Site } from './site';
import { footprint } from './topology';

/** Gibt die Kraft weiter. An Rad und Welle schließt keine Bahn an. */
export const isDrive = (kind: string): boolean => kind === 'wheel' || kind === 'shaft';

/** Ruft `link` für jede Verbindung vom Rad aus auf; `over` ist das überquerte Bahnfeld oder -1. */
export function walkPower(site: Site, link: (from: BuildingNode, to: BuildingNode, over: number) => void): void {
  const todo: BuildingNode[] = [];
  for (const b of site.buildings.values()) if (b.type.kind === 'wheel') todo.push(b);
  const seen = new Set<BuildingNode>(todo);
  while (todo.length > 0) {
    const from = todo.pop()!;
    for (const cell of footprint(site, from.at, from.type)!) {
      for (let dir = 0; dir < 4; dir++) {
        let near = neighbour(cell, dir, site.width, site.height);
        if (near < 0) continue;
        let over = -1;
        if (!site.owner[near] && (site.lanes[near * 2] || site.lanes[near * 2 + 1])) {
          over = near;
          near = neighbour(near, dir, site.width, site.height);
          if (near < 0) continue;
        }
        const to = site.buildings.get(site.owner[near]!);
        if (!to || to === from) continue;
        link(from, to, over);
        if (isDrive(to.type.kind) && !seen.has(to)) {
          seen.add(to);
          todo.push(to);
        }
      }
    }
  }
}

/** Setzt für jede Werkstatt, ob sie angetrieben ist. Quellen bleiben, wie sie sind. */
export function updatePower(site: Site): void {
  for (const b of site.buildings.values()) b.powered = false;
  walkPower(site, (_, to) => {
    if (to.recipe && to.recipe.inputs.length > 0) to.powered = true;
  });
}
