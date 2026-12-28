/**
 * Eine Fabrik aus mehreren Orten. Jeder Ort rechnet allein, bis zu 800 Takte über den ältesten
 * anderen hinaus. Weiter kann ihn in dieser Zeit kein Zug beeinflussen.
 */
import { applyCommand } from './commands';
import type { Command, CommandResult, Edit } from './commands';
import type { Site } from './site';
import { advanceSite } from './step';
import { receive } from './traffic';
import { MIN_TRAVEL_TICKS } from './types';
import type { SiteId, Tick } from './types';

export interface Factory {
  /** Nach Kennung geordnet. */
  sites: Site[];
}

/** Befehl mit Ort. */
export interface FactoryCommand {
  site: SiteId;
  command: Command;
}
export type FactoryResult = { ok: true; undo: FactoryCommand } | Extract<CommandResult, { ok: false }>;

export const createFactory = (sites: readonly Site[]): Factory => ({ sites: [...sites].sort((a, b) => a.id - b.id) });
export const siteOf = (factory: Factory, id: SiteId): Site | undefined => factory.sites.find((site) => site.id === id);

/** Bis hierher darf der Ort allein rechnen, ohne auf die anderen zu warten. */
export function horizon(factory: Factory, site: Site): Tick {
  let limit = Infinity;
  for (const other of factory.sites) if (other !== site) limit = Math.min(limit, other.tick + MIN_TRAVEL_TICKS);
  return limit;
}

/** Rechnet einen Ort weiter, höchstens bis zu seinem Horizont, und übergibt die abgefahrenen Züge. */
export function advanceOne(factory: Factory, site: Site, to: Tick): void {
  advanceSite(site, Math.min(to, horizon(factory, site)));
  deliver(factory, site);
}

function deliver(factory: Factory, site: Site): void {
  for (const message of site.outbox.splice(0)) receive(siteOf(factory, message.to)!, message);
}

/** Rechnet alle Orte bis `to`, immer den am weitesten zurückliegenden zuerst. */
export function advanceFactory(factory: Factory, to: Tick): void {
  for (;;) {
    const site = factory.sites.reduce((a, b) => (b.tick < a.tick ? b : a));
    if (site.tick >= to) return;
    advanceOne(factory, site, to);
  }
}

export function applyFactoryCommand(factory: Factory, { site: id, command }: FactoryCommand): FactoryResult {
  const site = siteOf(factory, id);
  if (!site) return { ok: false, reason: 'unknown' };
  const routes = command.kind === 'route' || command.kind === 'reroute' ? [command.route] : command.kind === 'edit' ? (command.edit.addRoutes ?? []) : [];
  if (routes.some((route) => !siteOf(factory, route.to))) return { ok: false, reason: 'route' };
  // Ein neues Ziel muss ein Lager sein. Die Rücknahme stellt auch Linien wieder her, deren Halteplatz inzwischen fehlt.
  if (command.kind !== 'edit' && routes.some((route) => route.stop !== undefined && siteOf(factory, route.to)!.buildings.get(route.stop)?.type.kind !== 'store')) {
    return { ok: false, reason: 'route' };
  }
  const result = applyCommand(site, command);
  if (!result.ok) return result;
  const edit: Edit = result.undo;
  return { ok: true, undo: { site: id, command: { kind: 'edit', edit } } };
}
