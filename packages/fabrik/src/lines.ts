/**
 * Linien zwischen den Orten: Regeln, Fahrzeuge und was die Oberfläche anzeigt. Gerechnet wird in `traffic.ts`.
 * Durchsatz = Fahrzeuge × Ladung ÷ Umlauf; damit die Fahrzeuge nicht im Pulk fahren, liegt zwischen zwei Abfahrten
 * mindestens Umlauf ÷ Fahrzeuge.
 */
import type { BuildingNode, Route, Site } from './site';
import { wake, schedule } from './site';
import { MIN_TRAVEL_TICKS, TICKS_PER_MINUTE, TICKS_PER_SECOND } from './types';
import type { RouteSpec } from './types';

export const MAX_VEHICLES = 32;

export interface VehicleLoad {
  /** Wie in `packages/bahn` (`VehicleKind`), dazu Träger und Kahn. */
  key: string;
  name: string;
  /** Waren je Fahrt. */
  load: number;
  /** Takte zum Be- oder Entladen, zählen zur Fahrt. */
  handling: number;
}

/** Startwerte. `RouteSpec.vehicle` ist der Platz in dieser Liste, ab 1; nie umsortieren. */
export const VEHICLE_LOADS: readonly VehicleLoad[] = [
  { key: 'porter', name: 'Träger', load: 5, handling: 40 },
  { key: 'donkey', name: 'Esel', load: 10, handling: 60 },
  { key: 'ox-cart', name: 'Ochsenwagen', load: 30, handling: 160 },
  { key: 'coach', name: 'Pferdekutsche', load: 15, handling: 80 },
  { key: 'lorry', name: 'Loren', load: 40, handling: 120 },
  { key: 'barge', name: 'Kahn', load: 80, handling: 300 },
  { key: 'train', name: 'Zug', load: 100, handling: 200 },
  { key: 'griffin', name: 'Greifenpost', load: 8, handling: 60 },
  // Zwölf davon tragen mit der Mindestfahrzeit so viel wie eine einfache Bahn.
  { key: 'belt', name: 'Band', load: 14, handling: 0 },
];

/** Das Band über den Rand: eine Linie zwischen zwei Übergaben, die wie eine Bahn aussieht. */
const BAND = VEHICLE_LOADS.findIndex((v) => v.key === 'belt') + 1;
const BAND_VEHICLES = 12;
export const isBand = (route: Pick<RouteSpec, 'vehicle'>): boolean => route.vehicle === BAND;
export const bandSpec = ({ to, ware, from, stop }: Required<Pick<RouteSpec, 'to' | 'ware' | 'from' | 'stop'>>): RouteSpec =>
  lineSpec({ to, ware, vehicle: 'belt', count: BAND_VEHICLES, travel: { there: 0, back: 0 }, partial: true, from, stop })!;

export const vehiclesOf = (route: RouteSpec): number => route.vehicles ?? 1;
/** Kleinster Abstand zweier Abfahrten, 0 bei einem Fahrzeug. */
export const gapOf = (route: RouteSpec): number =>
  vehiclesOf(route) > 1 ? Math.floor((route.travelTicks + (route.backTicks ?? route.travelTicks)) / vehiclesOf(route)) : 0;

/** Nur die Angaben der Linie, ohne ihren Zustand. Vorgaben werden weggelassen. */
export function specOf(route: RouteSpec): RouteSpec {
  const { to, ware, capacity, travelTicks, vehicles, backTicks, partial, from, stop, vehicle } = route;
  return {
    to, ware, capacity, travelTicks,
    ...(vehicles !== undefined && vehicles !== 1 ? { vehicles } : {}),
    ...(backTicks !== undefined && backTicks !== travelTicks ? { backTicks } : {}),
    ...(partial ? { partial } : {}),
    ...(from !== undefined ? { from } : {}),
    ...(stop !== undefined ? { stop } : {}),
    ...(vehicle ? { vehicle } : {}),
  };
}

const isId = (n: unknown): boolean => Number.isInteger(n) && (n as number) >= 1 && (n as number) < 2 ** 31;
const isTravel = (n: number): boolean => Number.isInteger(n) && n >= MIN_TRAVEL_TICKS && n < 2 ** 31;

/** Passt die Form? Ob die Halteplätze stehen, prüft sie bewusst nicht: Ein abgerissener darf keinen Spielstand unladbar machen. */
export const validRoute = (site: Pick<Site, 'id' | 'spec' | 'stock'>, spec: RouteSpec): boolean =>
  spec.to !== site.id && isTravel(spec.travelTicks) && (spec.backTicks === undefined || isTravel(spec.backTicks))
  && Number.isInteger(spec.capacity) && spec.capacity > 0 && spec.capacity <= site.spec.stockLimit
  && Number.isInteger(vehiclesOf(spec)) && vehiclesOf(spec) >= 1 && vehiclesOf(spec) <= MAX_VEHICLES
  && (spec.partial === undefined || spec.partial === true)
  && (spec.from === undefined || isId(spec.from)) && (spec.stop === undefined || isId(spec.stop))
  && (spec.vehicle === undefined || (Number.isInteger(spec.vehicle) && spec.vehicle >= 0 && spec.vehicle <= VEHICLE_LOADS.length))
  && site.stock[spec.ware] !== undefined;

/** Das Lager mit dieser Nummer, falls es steht. */
export function storeAt(site: Pick<Site, 'buildings'>, id: number | undefined): BuildingNode | null {
  const b = id === undefined ? undefined : site.buildings.get(id);
  return b?.type.kind === 'store' ? b : null;
}

/** Für neue Linien: Der Start-Halt steht, und eine volle Ladung passt hinein. */
export function loadable(site: Pick<Site, 'buildings'>, spec: RouteSpec): boolean {
  if (spec.from === undefined) return true;
  const b = site.buildings.get(spec.from);
  return b?.type.kind === 'store' && (spec.partial === true || spec.capacity <= b.type.capacity!);
}

/** Lädt eine Linie aus diesem Lager, oder wartet ein Wagen darauf, hinein zu entladen? */
export function usedByLine(site: Site, id: number): boolean {
  for (const route of site.routes.values()) if (route.from === id) return true;
  return site.waiting.some((train) => train.stop === id);
}

/** Nach einem Eingriff oder dem Laden: Verkehr wecken und Wecker für Linien, die auf ihren Abstand warten. */
export function armLines(site: Site): void {
  wake(site, site.traffic);
  for (const route of site.routes.values()) {
    const gap = gapOf(route);
    if (gap > 0 && route.lastDepart > 0 && route.lastDepart + gap > site.tick) schedule(site, site.traffic, route.lastDepart + gap);
  }
}

/** Waren je Minute, wenn immer volle Ladungen bereitliegen und am Ziel Platz ist. */
export const perMinute = (spec: RouteSpec): number =>
  Math.floor((vehiclesOf(spec) * spec.capacity * TICKS_PER_MINUTE) / (spec.travelTicks + (spec.backTicks ?? spec.travelTicks)));

export interface LineSpecOptions {
  to: number;
  ware: number;
  /** Fahrzeugart aus `VEHICLE_LOADS`. */
  vehicle: string;
  count: number;
  /** Reine Fahrzeit in Takten, etwa aus `travelTicks` von `packages/bahn`. */
  travel: { there: number; back: number };
  partial?: boolean;
  from?: number;
  stop?: number;
}

/** Baut die Angaben einer Linie: Ladung nach Fahrzeug, Fahrzeit samt Laden auf ganze Sekunden und mindestens 40 s. */
export function lineSpec({ to, ware, vehicle, count, travel, partial, from, stop }: LineSpecOptions): RouteSpec | null {
  const index = VEHICLE_LOADS.findIndex((v) => v.key === vehicle);
  const v = VEHICLE_LOADS[index];
  if (!v) return null;
  const ticks = (way: number): number => Math.max(MIN_TRAVEL_TICKS, Math.ceil((way + v.handling) / TICKS_PER_SECOND) * TICKS_PER_SECOND);
  return specOf({
    to, ware, capacity: v.load, travelTicks: ticks(travel.there), backTicks: ticks(travel.back), vehicles: count, vehicle: index + 1,
    ...(partial ? { partial: true as const } : {}), ...(from !== undefined ? { from } : {}), ...(stop !== undefined ? { stop } : {}),
  });
}

/** Wo es eng ist: `goods` es fehlt Ware, `vehicles` alle unterwegs (mehr Fahrzeuge oder ein besserer Weg helfen), `destination` am Ziel ist kein Platz. */
export type LineState = 'goods' | 'vehicles' | 'destination';

export function lineState(site: Site, target: Site, route: Route): LineState {
  if (target.waiting.some((t) => t.owner === site.id && t.route === route.id)) return 'destination';
  if (route.docked < 1) return 'vehicles';
  const have = route.from === undefined ? site.stock[route.ware]! : (storeAt(site, route.from)?.input[route.ware] ?? 0);
  return have >= (route.partial ? 1 : route.capacity) ? 'vehicles' : 'goods';
}
