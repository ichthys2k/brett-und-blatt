import { PING_KINDS, PING_LIMIT, PING_WINDOW, clampToMap, formationSlots, nearestFree, type Formation } from '@brett-und-blatt/strategie/light';
import { BUILDINGS, BUILDINGS_MAX, CHAIN_MAX, QUEUE_MAX, UNITS, UPGRADE_DEFS } from './data';
import { B, U, buildingDef, canPay, jobCost, nodeFor, pay, runtimeOf, scarce, tell, unitDef, type LandBuilding, type LandState, type LandUnit, type Order, type Team } from './state';
import { makeBuilding, removeBuilding } from './sim';
import { BUILDING_KINDS, UNIT_KINDS, UPGRADES, type LandCommand } from './types';
import { nextOrder, setOrder, targetable } from './units';
import { canPlace, snapBuilding } from './view';

/* Befehle eines Teams prüfen und ausführen. Menschen und Bots gehen denselben Weg. */

/** Hängt an die Kette an oder ersetzt sie. */
function give(u: LandUnit, o: Order, q = false): void {
  if (q && u.orders.length > 0) {
    if (u.orders.length < CHAIN_MAX) u.orders.push(o);
    return;
  }
  setOrder(u, o);
  if (o.k === 'gather') u.node = o.id;
}

function mine(s: LandState, team: Team, ids: readonly number[]): LandUnit[] {
  const { units } = runtimeOf(s);
  const out: LandUnit[] = [];
  for (const id of new Set(ids)) {
    const u = units.get(id);
    if (u && u.team === team && !u.wet) out.push(u);
  }
  return out;
}

/** Wo die Kette einer Figur endet (für Plätze angehängter Befehle). */
function endOf(u: LandUnit, q: boolean): { x: number; z: number; r: number } {
  if (q) for (let k = u.orders.length - 1; k >= 0; k -= 1) {
    const o = u.orders[k]!;
    if (o.k === 'go' || o.k === 'vor') return { x: o.gx, z: o.gz, r: u.r };
  }
  return u;
}

function marchAll(s: LandState, list: LandUnit[], x: number, z: number, how: 'go' | 'vor', q: boolean, f: Formation = 'haufen'): void {
  if (list.length === 0) return;
  const { map } = runtimeOf(s);
  const [cx, cz] = clampToMap(map, x, z, 0.8);
  const [gx, gz] = nearestFree(map, cx, cz) ?? [cx, cz];
  const slots = formationSlots(map, list.map((u) => endOf(u, q)), gx, gz, f);
  const v = Math.min(...list.map((u) => unitDef(u).speed));
  list.forEach((u, i) => {
    const [sx, sz] = slots[i]!;
    give(u, how === 'go' ? { k: 'go', x: sx, z: sz, gx, gz } : { k: 'vor', x: sx, z: sz, gx, gz, v }, q);
  });
}

export function knownBuilding(s: LandState, team: Team, id: number): LandBuilding | undefined {
  const b = runtimeOf(s).buildings.get(id);
  return b && (b.team === team || s.memory[team - 1]!.some((m) => m.id === id)) ? b : undefined;
}

function use(s: LandState, team: Team, list: LandUnit[], id: number, q: boolean): void {
  const rt = runtimeOf(s);
  const place = rt.land.resources[id - 1];
  if (place) {
    const workers = list.filter((u) => u.kind === U.bauer);
    if (s.resSeen[team - 1]![id - 1]! > 0) for (const u of workers) give(u, { k: 'gather', id }, q);
    marchAll(s, list.filter((u) => u.kind !== U.bauer), place.x, place.z, 'go', q);
    return;
  }
  const t = rt.units.get(id);
  if (t) {
    if (t.team !== team) {
      if (!targetable(s, team, t)) return;
      for (const u of list) if (unitDef(u).splash) give(u, { k: 'wet', id }, q);
      marchAll(s, list.filter((u) => !unitDef(u).splash), t.x, t.z, 'go', q);
    } else for (const u of list) if (u !== t) give(u, { k: 'follow', id }, q);
    return;
  }
  const b = knownBuilding(s, team, id);
  if (!b) return;
  if (b.team !== team) {
    if (b.kind === B.haus) marchAll(s, list, b.x, b.z, 'vor', q);
    else for (const u of list) give(u, { k: 'dye', id }, q);
    return;
  }
  const open = b.done < 1 || b.hold < buildingDef(b).hold - 0.5;
  const rest: LandUnit[] = [];
  for (const u of list) {
    if (u.kind === U.bauer && u.load > 0 && b.done >= 1 && buildingDef(b).dropOff) give(u, { k: 'drop', id }, q);
    else if (u.kind === U.bauer && open) give(u, { k: 'build', id }, q);
    else if (b.kind === B.haus && u.dry < u.max) give(u, { k: 'home' }, q);
    else if (b.kind === B.brunnen && b.done >= 1) give(u, { k: 'follow', id }, q);
    else rest.push(u);
  }
  marchAll(s, rest, b.x, b.z, 'go', q);
}

/** Führt einen geprüften Befehl für ein Team aus; Unerlaubtes bleibt wirkungslos. `true`, wenn etwas geschah. */
export function execute(s: LandState, team: Team, c: LandCommand): boolean {
  if (s.over) return false;
  const rt = runtimeOf(s);
  const own = (id: number): LandBuilding | undefined => {
    const b = rt.buildings.get(id);
    return b?.team === team ? b : undefined;
  };
  switch (c.c) {
    case 'go':
    case 'advance':
      marchAll(s, mine(s, team, c.u), c.x, c.z, c.c === 'go' ? 'go' : 'vor', c.q === true, c.f);
      return true;
    case 'use':
      use(s, team, mine(s, team, c.u), c.id, c.q === true);
      return true;
    case 'patrol': {
      const [x, z] = nearestFree(rt.map, ...clampToMap(rt.map, c.x, c.z, 0.8)) ?? [c.x, c.z];
      const list = mine(s, team, c.u);
      const slots = formationSlots(rt.map, list, x, z);
      list.forEach((u, i) => give(u, { k: 'patrol', x: slots[i]![0], z: slots[i]![1], x2: u.x, z2: u.z }));
      return true;
    }
    case 'stop':
      for (const u of mine(s, team, c.u)) setOrder(u, null);
      return true;
    case 'hold':
      for (const u of mine(s, team, c.u)) give(u, { k: 'hold' });
      return true;
    case 'home':
      for (const u of mine(s, team, c.u)) give(u, { k: 'home' });
      return true;
    case 'gather':
      for (const u of mine(s, team, c.u)) {
        if (u.kind !== U.bauer) continue;
        const kind = c.k ? (c.k === 'baum' ? 1 : 0) : scarce(s, team);
        const id = nodeFor(s, u, kind) || nodeFor(s, u, null);
        if (id) give(u, { k: 'gather', id });
        else tell(s, team, 'leer', u.x, u.z, kind, 5);
      }
      return true;
    case 'ability': {
      const [x, z] = clampToMap(rt.map, c.x, c.z, 0.8);
      const kind = c.a === 'sprung' ? U.springer : U.dame;
      const list = mine(s, team, c.u).filter((u) => u.kind === kind && u.acd <= 0 && !u.leap);
      if (c.a === 'farbregen') for (const u of list) give(u, { k: 'rain', x, z });
      else {
        const slots = list.length > 1 ? formationSlots(rt.map, list, x, z) : [nearestFree(rt.map, x, z) ?? [x, z]];
        list.forEach((u, i) => give(u, { k: 'jump', x: slots[i]![0], z: slots[i]![1] }));
      }
      return list.length > 0;
    }
    case 'build': {
      const workers = mine(s, team, c.u).filter((u) => u.kind === U.bauer);
      const def = BUILDINGS[c.b];
      if (workers.length === 0 || c.b === 'haus') return false;
      const [x, z] = snapBuilding(c.b, c.x, c.z);
      if (def.needs && !s.buildings.some((b) => b.team === team && b.done >= 1 && BUILDING_KINDS[b.kind] === def.needs)) return false;
      if (!canPay(s, team, def)) {
        tell(s, team, 'vorrat', x, z, s.stock[team - 1]![0] < def.color ? 0 : 1, 2);
        return false;
      }
      if (s.buildings.filter((b) => b.team === team).length >= BUILDINGS_MAX || !canPlace(rt.land, c.b, x, z, rt.map.blocked, s.vision[team - 1]!, team)) {
        tell(s, team, 'bauplatz', x, z, 0, 1);
        return false;
      }
      pay(s, team, def);
      const b = makeBuilding(s, team, BUILDING_KINDS.indexOf(c.b), x, z, 0);
      for (const u of workers) give(u, { k: 'build', id: b.id }, c.q === true);
      return true;
    }
    case 'train': {
      const b = own(c.id);
      const def = UNITS[c.k];
      if (!b || b.done < 1 || !buildingDef(b).trains.includes(c.k)) return false;
      const code = UNIT_KINDS.indexOf(c.k);
      let done = false;
      for (let i = 0; i < (c.n ?? 1) && b.jobs.length < QUEUE_MAX; i += 1) {
        if (def.max !== undefined) {
          let have = s.units.filter((u) => u.team === team && u.kind === code).length;
          for (const o of s.buildings) if (o.team === team) have += o.jobs.filter((j) => j.k === code).length;
          if (have >= def.max) break;
        }
        if (!canPay(s, team, def)) {
          if (!done) tell(s, team, 'vorrat', b.x, b.z, s.stock[team - 1]![0] < def.color ? 0 : 1, 2);
          break;
        }
        pay(s, team, def);
        b.jobs.push({ k: code, left: def.train, on: false });
        done = true;
      }
      return done;
    }
    case 'upgrade': {
      const b = own(c.id);
      const code = UPGRADES.indexOf(c.k);
      if (!b || b.done < 1 || b.kind !== B.burg || b.jobs.length >= QUEUE_MAX || s.ups[team - 1]!.includes(code)) return false;
      if (s.buildings.some((o) => o.team === team && o.jobs.some((j) => j.k === 10 + code))) return false;
      if (!canPay(s, team, UPGRADE_DEFS[c.k])) {
        tell(s, team, 'vorrat', b.x, b.z, s.stock[team - 1]![0] < UPGRADE_DEFS[c.k].color ? 0 : 1, 2);
        return false;
      }
      pay(s, team, UPGRADE_DEFS[c.k]);
      b.jobs.push({ k: 10 + code, left: UPGRADE_DEFS[c.k].time, on: false });
      return true;
    }
    case 'cancel': {
      const b = own(c.id);
      if (!b) return false;
      if (b.done < 1) {
        pay(s, team, buildingDef(b), 1);
        removeBuilding(s, b);
        for (const u of s.units) if (u.orders[0]?.k === 'build' && u.orders[0].id === b.id) nextOrder(s, u);
        return true;
      }
      const [j] = b.jobs.splice(c.n ?? b.jobs.length - 1, 1);
      if (!j) return false;
      pay(s, team, jobCost(j.k), 1);
      return true;
    }
    case 'rally': {
      const b = own(c.id);
      if (!b || buildingDef(b).trains.length === 0) return false;
      const [x, z] = clampToMap(rt.map, c.x, c.z, 0.8);
      const place = c.t ? rt.land.resources[c.t - 1] : undefined;
      b.rally = place ? { x: place.x, z: place.z, t: c.t! } : { x, z, t: 0 };
      return true;
    }
    default:
      return false;
  }
}

/** Zeichen und Sätze ans Team: höchstens vier in zehn Sekunden je Person. */
export function speak(s: LandState, memberId: string, c: Extract<LandCommand, { c: 'ping' | 'phrase' }>): void {
  const by = s.people.findIndex((p) => p.id === memberId);
  const who = s.people[by];
  if (!who) return;
  const list = (s.said[memberId] ?? []).filter((t) => s.time - t < PING_WINDOW);
  if (list.length >= PING_LIMIT) return;
  list.push(s.time);
  s.said[memberId] = list;
  s.serial += 1;
  const { map } = runtimeOf(s);
  if (c.c === 'ping') {
    const [x, z] = clampToMap(map, c.x, c.z);
    s.notes.push({ n: s.serial, at: s.time, team: who.team, by, ping: PING_KINDS.includes(c.k) ? c.k : 'hierhin', x, z });
  } else s.notes.push({ n: s.serial, at: s.time, team: who.team, by, phrase: c.i, x: 0, z: 0 });
}
