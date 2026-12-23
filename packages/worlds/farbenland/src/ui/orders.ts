import { FLAG_UNBUILT, FLAG_WET, type ActorView } from '@brett-und-blatt/strategie/light';
import { BUILDINGS, JUMP, QUEEN, QUEUE_MAX, UNITS, UPGRADE_DEFS } from '../data';
import type { BuildingKind, LandAbility, LandCommand, ResourceKind, UnitKind, UpgradeId } from '../types';
import { buildingOf, isResource, kindName, missingText, unitOf } from './kinds';
import type { LandSession, Targeting } from './session';

/*
 * Übersetzt Klicks und Knöpfe in Befehle. Reine Entscheidungen aus der Sicht des Spielers; geprüft wird beim Host.
 */

export type OrderTone = 'gehen' | 'nass' | 'arbeiten';
export interface Order {
  commands: LandCommand[];
  tone: OrderTone;
  x: number;
  z: number;
}

const queue = (q: boolean): { q?: true } => (q ? { q: true } : {});

/** Rechtsklick bzw. Antippen mit Auswahl: das Naheliegende am Ziel. */
export function contextOrder(s: LandSession, target: ActorView | undefined, x: number, z: number, q = false): Order | null {
  const units = s.selectedUnits();
  if (units.length === 0) {
    const commands = rallyCommands(s, target, x, z);
    return commands.length > 0 ? { commands, tone: 'gehen', x, z } : null;
  }
  const all = units.map((v) => v.id).slice(0, 80);
  const workers = units.filter((v) => unitOf(v.kind) === 'bauer').map((v) => v.id).slice(0, 80);
  const others = units.filter((v) => unitOf(v.kind) !== 'bauer').map((v) => v.id).slice(0, 80);
  const go = (ids: number[]): LandCommand => ({ c: 'go', u: ids, x, z, f: s.formation, ...queue(q) });
  if (!target) return { commands: [go(all)], tone: 'gehen', x, z };
  const use = (ids: number[]): LandCommand => ({ c: 'use', u: ids, id: target.id, ...queue(q) });
  const at = { x: target.x, z: target.z };
  if (isResource(target.kind)) {
    if (workers.length === 0) return { commands: [go(all)], tone: 'gehen', x, z };
    return { commands: [use(workers), ...(others.length > 0 ? [go(others)] : [])], tone: 'arbeiten', ...at };
  }
  const building = buildingOf(target.kind);
  if (target.team !== s.team) {
    if (building === 'haus') return { commands: [{ c: 'advance', u: all, x, z, f: s.formation, ...queue(q) }], tone: 'nass', ...at };
    if (!building && target.flags & FLAG_WET) return { commands: [go(all)], tone: 'gehen', x, z };
    return { commands: [use(all)], tone: 'nass', ...at };
  }
  if (building) {
    const work = (target.flags & FLAG_UNBUILT) !== 0 || target.dry < 0.995;
    const busy = work || BUILDINGS[building].dropOff;
    if (busy && workers.length > 0) return { commands: [use(workers), ...(others.length > 0 ? [go(others)] : [])], tone: 'arbeiten', ...at };
    if (building === 'brunnen' && !work) return { commands: [use(all)], tone: 'arbeiten', ...at };
    return { commands: [go(all)], tone: 'gehen', x, z };
  }
  const followers = all.filter((id) => id !== target.id);
  if (unitOf(target.kind) === 'dame' && followers.length > 0) return { commands: [use(followers)], tone: 'arbeiten', ...at };
  return { commands: [go(all)], tone: 'gehen', x, z };
}

/**
 * Antippen mit gewählten Figuren auf ein eigenes Gebäude: Es wird ausgewählt (#tablet). Nur wenn Bauern dabei sind und
 * am Haus noch gebaut oder ausgebessert werden muss, bleibt das Antippen ein Arbeitsauftrag.
 */
export function tapSelects(s: LandSession, target: ActorView): boolean {
  if (!s.isOwnBuilding(target.id)) return false;
  const work = (target.flags & FLAG_UNBUILT) !== 0 || target.dry < 0.995;
  return !work || s.selectedKinds().every((k) => k !== 'bauer');
}

export function rallyCommands(s: LandSession, target: ActorView | undefined, x: number, z: number): LandCommand[] {
  return s
    .selectedBuildings()
    .filter((b) => BUILDINGS[buildingOf(b.kind)!].trains.length > 0 && b.id !== target?.id)
    .map((b) => ({ c: 'rally', id: b.id, x: target ? target.x : x, z: target ? target.z : z, ...(target && isResource(target.kind) ? { t: target.id } : {}) }));
}

/** Klick im Zielmodus. `null`: hier geht es nicht. */
export function targetOrder(s: LandSession, t: Targeting, x: number, z: number, target: ActorView | undefined, q = false): Order | null {
  const u = s.unitIds();
  switch (t.mode) {
    case 'go':
      return u.length ? { commands: [{ c: 'go', u, x, z, f: s.formation, ...queue(q) }], tone: 'gehen', x, z } : null;
    case 'advance': {
      const foe = target && target.team !== 0 && target.team !== s.team && buildingOf(target.kind) !== 'haus' && !(target.flags & FLAG_WET);
      if (foe && u.length) return { commands: [{ c: 'use', u, id: target.id, ...queue(q) }], tone: 'nass', x: target.x, z: target.z };
      return u.length ? { commands: [{ c: 'advance', u, x, z, f: s.formation, ...queue(q) }], tone: 'nass', x, z } : null;
    }
    case 'patrol':
      return u.length ? { commands: [{ c: 'patrol', u, x, z }], tone: 'gehen', x, z } : null;
    case 'rally': {
      const commands = rallyCommands(s, target, x, z);
      return commands.length ? { commands, tone: 'gehen', x, z } : null;
    }
    case 'ability': {
      const who = readyFor(s, t.ability);
      if (who.length === 0) return null;
      return { commands: [{ c: 'ability', u: who.map((v) => v.id), a: t.ability, x, z }], tone: t.ability === 'sprung' ? 'gehen' : 'arbeiten', x, z };
    }
    case 'build': {
      const w = s.unitIds('bauer');
      return w.length ? { commands: [{ c: 'build', u: w, b: t.building, x, z, ...queue(q) }], tone: 'arbeiten', x, z } : null;
    }
    case 'ping':
      return { commands: [{ c: 'ping', k: t.ping, x, z }], tone: 'gehen', x, z };
  }
}

export const ABILITY_OF: Partial<Record<UnitKind, LandAbility>> = { springer: 'sprung', dame: 'farbregen' };
export const ABILITY: Readonly<Record<LandAbility, { name: string; hint: string; range: number; radius: number; cooldown: number; unit: UnitKind }>> = {
  sprung: { name: 'Sprung', hint: 'Springer setzen über Hindernisse', range: JUMP.range, radius: 1.2, cooldown: JUMP.cooldown, unit: 'springer' },
  farbregen: { name: 'Farbregen', hint: 'Färbt einen großen Kreis', range: QUEEN.rainRange, radius: QUEEN.rainRadius, cooldown: QUEEN.rainCooldown, unit: 'dame' },
};

/** Gewählte Figuren, deren Fähigkeit bereit ist. */
export function readyFor(s: LandSession, a: LandAbility): ActorView[] {
  return s.selectedUnits().filter((v) => unitOf(v.kind) === ABILITY[a].unit && s.note(v.id).cooldown <= 0);
}

/** Warum eine Figur gerade nicht bestellt werden kann (`null` = geht). */
export function trainBlock(s: LandSession, k: UnitKind, queued = 0): string | null {
  const def = UNITS[k];
  if (def.max !== undefined) {
    const have = s.book.list.filter((v) => v.team === s.team && unitOf(v.kind) === k).length + (s.frame?.q ?? []).filter((r) => r.slice(2).some((c) => unitOf(c) === k && c < 10)).length;
    if (have >= def.max) return `Dein Team hat schon eine ${def.name}`;
  }
  const stock = s.stock();
  if (stock.used + def.supply > stock.supply) return 'Zu wenig Plätze: Baue eine Hütte';
  const miss = missingText(def, stock);
  if (miss) return miss;
  if (queued >= QUEUE_MAX) return 'Die Reihe ist voll';
  return null;
}

/** Fertiges Gebäude mit der kürzesten Reihe, das `k` herstellt; aus `among` oder allen eigenen. */
export function trainerFor(s: LandSession, k: UnitKind, among?: readonly ActorView[]): ActorView | null {
  const list = (among && among.length > 0 ? among : s.ownBuildings()).filter((b) => !(b.flags & FLAG_UNBUILT) && BUILDINGS[buildingOf(b.kind)!].trains.includes(k));
  let best: ActorView | null = null;
  let bestLoad = Infinity;
  for (const b of list) {
    const q = s.queueOf(b.id);
    const load = q.jobs.length - q.progress;
    if (load < bestLoad) {
      best = b;
      bestLoad = load;
    }
  }
  return best;
}

export function buildBlock(s: LandSession, b: BuildingKind): string | null {
  const def = BUILDINGS[b];
  if (def.needs && s.ownBuildings(def.needs, true).length === 0) return `Braucht eine fertige ${BUILDINGS[def.needs].name}`;
  return missingText(def, s.stock());
}

export function upgradeBlock(s: LandSession, k: UpgradeId, index: number): string | null {
  if (s.frame?.up.includes(index)) return 'Schon fertig';
  if ((s.frame?.q ?? []).some((r) => r.slice(2).includes(10 + index))) return 'Wird gerade gemacht';
  return missingText(UPGRADE_DEFS[k], s.stock());
}

export const gatherCommand = (u: number[], k?: ResourceKind): LandCommand => ({ c: 'gather', u, ...(k ? { k } : {}) });
export const resourceName = (kind: number): string => (kindName(kind) === 'farbblume' ? 'Farbblume' : 'Baum');
