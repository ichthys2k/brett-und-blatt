/**
 * Versand und Empfang zwischen den Orten. Ein Fahrzeug einer Linie lädt am eigenen Ort (Bestand oder Halteplatz), entlädt am
 * Ziel, soweit dort Platz ist, und kehrt leer zurück. Orte tauschen nur Nachrichten mit einem Ankunftstakt, der mindestens
 * 800 Takte in der Zukunft liegt.
 */
import { gapOf, specOf, storeAt, vehiclesOf } from './lines';
import { schedule, wake } from './site';
import { carry } from './stops';
import type { Route, Site } from './site';
import { changeStock } from './step';
import type { RouteSpec, TrainMessage } from './types';

/** Feste Ordnung der Ankünfte, auch bei gleichem Takt. */
const compare = (a: TrainMessage, b: TrainMessage): number =>
  a.arrive - b.arrive || (a.kind === b.kind ? 0 : a.kind === 'cargo' ? -1 : 1) || a.owner - b.owner || a.route - b.route || a.depart - b.depart;

/** Übergibt dem Ort einen Zug, der später ankommt. */
export function receive(site: Site, message: TrainMessage): void {
  if (message.arrive <= site.tick) throw new Error('Zug kommt in der Vergangenheit an');
  site.inbox.push(message);
  site.inbox.sort(compare);
  schedule(site, site.traffic, message.arrive);
}

export function visitTraffic(site: Site): void {
  while (site.inbox.length > 0 && site.inbox[0]!.arrive <= site.tick) {
    const train = site.inbox.shift()!;
    if (train.kind === 'cargo') {
      site.waiting.push(train);
      continue;
    }
    const route = site.routes.get(train.route);
    if (!route) continue;
    route.docked++;
    if (route.closed && route.docked === vehiclesOf(route)) site.routes.delete(route.id);
  }
  for (let moved = true; moved; ) {
    moved = false;
    for (const train of site.waiting) {
      if (unload(site, train)) moved = true;
    }
    for (const train of site.waiting.filter((t) => t.load === 0)) {
      site.outbox.push({
        ...train, kind: 'return', to: train.owner, depart: site.tick, arrive: site.tick + (train.back ?? train.arrive - train.depart),
      });
    }
    site.waiting = site.waiting.filter((t) => t.load > 0);
    for (const route of site.routes.values()) {
      if (depart(site, route)) moved = true;
    }
    for (const stop of site.stops) {
      if (carry(site, stop)) moved = true;
    }
  }
}

/** Entlädt, soweit Platz ist: in das Lager des Halts, ohne Halt (oder nach dessen Abriss) in den Bestand. */
function unload(site: Site, train: TrainMessage): boolean {
  const store = storeAt(site, train.stop);
  const room = !store ? site.spec.stockLimit - site.stock[train.ware]!
    : store.filter >= 0 && store.filter !== train.ware ? 0
      : store.type.capacity! - store.input.reduce((sum, n) => sum + n, 0);
  const n = Math.min(Math.max(0, room), train.load);
  if (n === 0) return false;
  train.load -= n;
  if (store) {
    store.input[train.ware]! += n;
    wake(site, store);
  } else changeStock(site, train.ware, n);
  return true;
}

function depart(site: Site, route: Route): boolean {
  if (route.closed || route.docked < 1) return false;
  const gap = gapOf(route);
  if (gap > 0 && route.lastDepart > 0 && site.tick < route.lastDepart + gap) return false;
  const store = storeAt(site, route.from);
  // Ist der Halt abgerissen, wartet die Linie.
  if (route.from !== undefined && !store) return false;
  const have = store ? store.input[route.ware]! : site.stock[route.ware]!;
  const load = route.partial ? Math.min(have, route.capacity) : have >= route.capacity ? route.capacity : 0;
  if (load <= 0) return false;
  route.docked--;
  if (vehiclesOf(route) === 1 && route.lastDepart > 0) route.round = site.tick - route.lastDepart;
  route.lastDepart = site.tick;
  if (store) {
    store.input[route.ware]! -= load;
    wake(site, store);
  } else changeStock(site, route.ware, -load);
  const back = route.backTicks ?? route.travelTicks;
  site.outbox.push({
    kind: 'cargo', owner: site.id, route: route.id, to: route.to, ware: route.ware,
    load, depart: site.tick, arrive: site.tick + route.travelTicks,
    ...(back !== route.travelTicks ? { back } : {}), ...(route.stop !== undefined ? { stop: route.stop } : {}),
  });
  if (gap > 0) schedule(site, site.traffic, site.tick + gap);
  return true;
}

export const openRoute = (id: number, spec: RouteSpec): Route => ({
  ...specOf(spec), id, closed: false, docked: spec.vehicles ?? 1, lastDepart: 0, round: 0,
});
