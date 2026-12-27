import { isBlockedAt } from '@brett-und-blatt/strategie/light';
import { laneProgress, type Lane } from './arena';
import { gap, moduleById, nextId, runtimeOf } from './core';
import { mapOf } from './maps';
import { kindIndex, type ArenaState, type Helper, type Hero, type Thing, type ThingKind, type Unit } from './types';

/*
 * Aufgestellte Dinge (Schafe, Schneefässer, Dominosteine) und zusätzliche Helfer. Was ein Ding tut, steht in der Datei
 * seiner Figur (`HeroModule.thing`); hier liegen nur Anlegen, Suchen, Zählen und der gemeinsame Schritt.
 */

export function addThing(s: ArenaState, h: Hero, kind: ThingKind, x: number, z: number, t: number, more: Partial<Thing> = {}): Thing {
  const made: Thing = { id: nextId(s), kind, team: h.team, by: h.id, x, z, yaw: h.yaw, t, mode: 0, tx: 0, tz: 0, fuse: 0, n: 0, vis: 3, hits: [], ...more };
  (s.things ??= []).push(made);
  return made;
}

export const thingsOf = (s: ArenaState, by: number): Thing[] => (s.things ?? []).filter((t) => t.by === by);

export function removeThing(s: ArenaState, thing: Thing): void {
  if (s.things) s.things = s.things.filter((t) => t !== thing);
}

/** Behält höchstens `max` eigene Dinge, die `match` erfüllt: die ältesten gehen zuerst. */
export function capThings(s: ArenaState, by: number, match: (t: Thing) => boolean, max: number): void {
  const mine = thingsOf(s, by).filter(match);
  for (const old of mine.slice(0, Math.max(0, mine.length - max))) removeThing(s, old);
}

export function stepThings(s: ArenaState, dt: number): void {
  const list = [...(s.things ?? [])];
  // Abwechselnd vor- und rückwärts, damit keine Seite immer zuerst dran ist.
  if (s.tick % 2 === 0) list.reverse();
  const gone = new Set<Thing>();
  for (const thing of list) {
    const owner = s.heroes.find((h) => h.id === thing.by);
    thing.t -= dt;
    if (!owner || thing.t <= 0 || !(moduleById(owner)?.thing?.(s, thing, owner, dt) ?? true)) gone.add(thing);
  }
  if (gone.size > 0) s.things = s.things!.filter((t) => !gone.has(t));
}

/** Gegner (Figuren und Helfer) im Umkreis eines Punkts. */
export function foesNear(s: ArenaState, team: number, at: { x: number; z: number }, r: number): Unit[] {
  const out: Unit[] = [];
  for (const h of s.heroes) if (h.team !== team && h.wet <= 0 && !h.leap && gap(h, at) <= r + h.r) out.push(h);
  for (const h of s.helpers) if (h.team !== team && h.dry > 0 && gap(h, at) <= r + h.r) out.push(h);
  return out;
}

export const freeSpot = (s: ArenaState, x: number, z: number): boolean => Math.abs(x) < 35 && Math.abs(z) < 35 && !isBlockedAt(runtimeOf(s).map, x, z);

/** Ein zusätzlicher Helfer (oder Riese) auf dem nächsten Weg; er läuft von dort weiter Richtung Gegner. */
export function addHelper(s: ArenaState, by: Hero, x: number, z: number, dry: number, amt: number, giant = false): Helper {
  const map = mapOf(s);
  let lane = 0 as Lane;
  for (let i = 1; i < map.lanes.length; i += 1) if (laneProgress(i as Lane, x, z, map.lanes).d < laneProgress(lane, x, z, map.lanes).d) lane = i as Lane;
  const line = map.lanes[lane]!;
  const along = (px: number, pz: number): number => laneProgress(lane, px, pz, map.lanes).s * (by.team === 1 ? 1 : -1);
  const here = along(x, z);
  let wp = 1;
  while (wp < line.length - 1 && along(...(line[by.team === 1 ? wp : line.length - 1 - wp]! as [number, number])) <= here + 0.5) wp += 1;
  const made: Helper = {
    id: nextId(s), team: by.team, sort: 'helfer', kind: giant ? kindIndex('riese') : kindIndex('baeuerchen'), x, z, yaw: by.yaw, r: giant ? 0.75 : 0.35, speed: 0, goal: null, arrive: 0.5, moving: false,
    dry, max: dry, guard: 0, cd: 0.5, tgt: 0, act: 0, buffs: [], vis: 3, lane, wp: Math.min(5, wp), life: 0, amt, by: by.id,
  };
  s.helpers.push(made);
  runtimeOf(s).byId.set(made.id, made);
  return made;
}
