/*
 * An einem Großprojekt arbeiten (#2577, Z5): aus dem Vorrat bringen und richtig zählen, allein und gemeinsam gleich. Rechnet nur mit
 * ganzen Zahlen, denn in der gemeinsamen Welt tun es alle Geräte und der Server. Regeln in `projects.ts`.
 */
import type { Hill } from './hill';
import { isClear, progressOf, type Place, type Project } from './projects';
import { NO_PURSE, available, withdraw, type Purse } from './shared/cost';

/** Der Beutel zählt hier nie, nur Baulager und Lager; öffentlich nur der eigene Teil. */
const storesOnly = (purse: Purse | null): Purse => ({ ...purse, ...NO_PURSE });

/** Was der laufende Abschnitt gleich aus dem Vorrat des Platzes (Baulager und Lager) bekommen könnte. */
export const inStock = ({ project, site }: Hill, purse: Purse | null = null): { ware: number; n: number }[] => (project ? progressOf(project, site.delivered).needs : [])
  .map(({ ware, have, want }) => ({ ware, n: Math.min(want - have, available(site, storesOnly(purse), ware)) })).filter(({ n }) => n > 0);

/** Bringt es zur Baustelle. */
export function bringStock(hill: Hill, purse: Purse | null = null): string | null {
  if (!hill.project) return 'Hier gibt es kein Großprojekt.';
  const goods = inStock(hill, purse);
  if (goods.length === 0) return 'Im Vorrat ist gerade nichts, was die Baustelle braucht.';
  // `counted` rechnet heraus, was der Kern beim Holen als geliefert zählt; hier kommt die Ware wirklich an.
  for (const { ware, n } of goods) {
    withdraw(hill.site, ware, n, storesOnly(purse));
    hill.project.since[ware]! -= n;
  }
  return null;
}

/** Der Abschnitt, auf den die Baustelle wartet, ist selbst gebaut. */
export function placeSection(hill: Hill): string | null {
  const { project, site } = hill;
  if (!project || !progressOf(project, site.delivered).byHand) return 'Hier wartet nichts darauf, gebaut zu werden.';
  delete project.toBuild;
  return null;
}

/**
 * Führt einen Umbau aus und hält die Baustelle dabei richtig: Der Kern zählt auch als geliefert, was beim Bauen aus einem Lager
 * bezahlt wird; das soll hier nicht zählen. Und baut jemand auf die Baustelle, weicht sie an die Stelle, die `elsewhere` nennt.
 */
export function counted<T>(hills: readonly Hill[], act: () => T, elsewhere: (hill: Hill, project: Project) => Place | null): T {
  const before = new Map<Project, number[]>();
  for (const { project, site } of hills) if (project) before.set(project, [...site.delivered]);
  const result = act();
  for (const hill of hills) {
    const { project, site } = hill;
    const old = project && before.get(project);
    if (!old) continue;
    for (const ware of Object.keys(project.since).map(Number)) project.since[ware]! += site.delivered[ware]! - old[ware]!;
    if (!project.place || !isClear(hill, project.kind, project.place)) project.place = elsewhere(hill, project);
  }
  return result;
}
