/* Welche Teile der Welt zu den Schauplätzen draußen gehören und welche Orte schon gezeichnet werden. Ohne three. */
import type { WeltTeil } from '../spec';

export interface OrtsGruppe {
  id: string;
  /** Mitte der Teile und größter Abstand eines Teils von ihr (m). */
  x: number;
  z: number;
  radius: number;
  teile: readonly WeltTeil[];
}

/** Trennt die Teile der Orte `ids` (`spielort-<id>-…`) vom Rest. */
export function trenneSpielorte(teile: readonly WeltTeil[], ids: readonly string[]): { rest: WeltTeil[]; gruppen: OrtsGruppe[] } {
  const rest: WeltTeil[] = [];
  const je = new Map<string, WeltTeil[]>(ids.map((id) => [id, []]));
  for (const t of teile) {
    const id = t.from.startsWith('spielort-') ? ids.find((i) => t.from.startsWith(`spielort-${i}-`)) : undefined;
    if (id === undefined) rest.push(t);
    else je.get(id)!.push(t);
  }
  const gruppen: OrtsGruppe[] = [];
  for (const [id, eigene] of je) {
    if (!eigene.length) continue;
    const xs = eigene.map((t) => t.pos[0]);
    const zs = eigene.map((t) => t.pos[2]);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    gruppen.push({ id, x, z, radius: Math.max(...eigene.map((t) => Math.hypot(t.pos[0] - x, t.pos[2] - z))), teile: eigene });
  }
  return { rest, gruppen };
}

/** Die bisher gezeigten Orte und alle, die jetzt näher als `weite` sind. Ohne Neues kommt `da` selbst zurück. */
export function naheOrte(gruppen: readonly OrtsGruppe[], x: number, z: number, weite: number, da: ReadonlySet<string>): ReadonlySet<string> {
  const neu = gruppen.filter((g) => !da.has(g.id) && Math.hypot(g.x - x, g.z - z) - g.radius < weite);
  return neu.length ? new Set([...da, ...neu.map((g) => g.id)]) : da;
}
