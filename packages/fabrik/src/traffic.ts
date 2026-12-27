/**
 * Versand und Empfang zwischen den Orten. Je Verbindung fährt ein Zug: Er lädt am eigenen Ort erst,
 * wenn die Ladung voll ist, entlädt am Ziel, soweit dort Platz ist, und kehrt leer zurück. Orte
 * tauschen nur Nachrichten mit einem Ankunftstakt, der mindestens 800 Takte in der Zukunft liegt.
 */
import { schedule } from './site';
import type { Route, Site } from './site';
import { changeStock } from './step';
import { MIN_TRAVEL_TICKS } from './types';
import type { RouteSpec, TrainMessage } from './types';

/** Feste Ordnung der Ankünfte, auch bei gleichem Takt. */
const compare = (a: TrainMessage, b: TrainMessage): number =>
  a.arrive - b.arrive || (a.kind === b.kind ? 0 : a.kind === 'cargo' ? -1 : 1) || a.owner - b.owner || a.route - b.route;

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
    if (route.closed) site.routes.delete(route.id);
    else route.docked = true;
  }
  for (let moved = true; moved; ) {
    moved = false;
    for (const train of site.waiting) {
      const room = Math.max(0, site.spec.stockLimit - site.stock[train.ware]!);
      const n = Math.min(room, train.load);
      if (n === 0) continue;
      train.load -= n;
      changeStock(site, train.ware, n);
      moved = true;
    }
    for (const train of site.waiting.filter((t) => t.load === 0)) {
      site.outbox.push({
        ...train, kind: 'return', to: train.owner, depart: site.tick, arrive: site.tick + train.arrive - train.depart,
      });
    }
    site.waiting = site.waiting.filter((t) => t.load > 0);
    for (const route of site.routes.values()) {
      if (!route.docked || site.stock[route.ware]! < route.capacity) continue;
      route.docked = false;
      if (route.lastDepart > 0) route.round = site.tick - route.lastDepart;
      route.lastDepart = site.tick;
      changeStock(site, route.ware, -route.capacity);
      site.outbox.push({
        kind: 'cargo', owner: site.id, route: route.id, to: route.to, ware: route.ware,
        load: route.capacity, depart: site.tick, arrive: site.tick + route.travelTicks,
      });
      moved = true;
    }
  }
}

export const openRoute = (id: number, spec: RouteSpec): Route => ({
  id, to: spec.to, ware: spec.ware, capacity: spec.capacity, travelTicks: spec.travelTicks,
  closed: false, docked: true, lastDepart: 0, round: 0,
});

export const validRoute = (site: Pick<Site, 'id' | 'spec' | 'stock'>, spec: RouteSpec): boolean =>
  spec.to !== site.id && Number.isInteger(spec.travelTicks) && spec.travelTicks >= MIN_TRAVEL_TICKS
  && Number.isInteger(spec.capacity) && spec.capacity > 0 && spec.capacity <= site.spec.stockLimit
  && site.stock[spec.ware] !== undefined;
