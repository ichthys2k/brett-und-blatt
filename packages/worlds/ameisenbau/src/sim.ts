import { faceTo, steerStep } from '@brett-und-blatt/strategie/light';
import { botStep } from './bot';
import { BUILD_WORK, DEW, DIG_WORK, DRY, FIND_CRUMBS, GARDEN_EVERY, GATHER_EVERY, LOAD_BONUS_MAX, LOAD_MAX, REGROW, ROOM_KINDS, SOURCES, UNITS } from './data';
import { HOMES, blockCentre, isOpen } from './map';
import { FX, NEWS, addFx, addNews, bestSource, canDig, colonyOf, digSpots, look, nearestDrop, newUnit, openBlock, roomAt, roomsOf, runtimeOf, sheltered, unseenSpot, wayTo, type AntState, type AntUnit, type Team } from './state';

/* Ein Rechenschritt der Runde. Alles ändert den Stand an Ort und Stelle; nur der Host rechnet. */

/** Gutschrift: zum Ausgeben und für den Wintervorrat. */
export function earn(s: AntState, team: Team, n: number): void {
  const c = colonyOf(s, team);
  c.crumbs += n;
  c.stored += n;
}

export function step(s: AntState, dt: number): void {
  if (s.over) return;
  s.tick += 1;
  const before = s.time;
  s.time += dt;
  const rt = runtimeOf(s);
  rt.near.fill(s.units.filter((u) => !u.wet));

  for (const src of s.sources) {
    if (src.left >= 1) continue;
    src.rest -= dt;
    if (src.rest <= 0) src.left = Math.round(SOURCES[src.kind].max * REGROW.share);
  }
  for (const team of [1, 2] as const) {
    hatch(s, team, dt);
    for (const r of roomsOf(s, team, 'pilzgarten')) {
      r.timer += dt;
      if (r.timer < GARDEN_EVERY) continue;
      r.timer -= GARDEN_EVERY;
      earn(s, team, 1);
    }
    if (colonyOf(s, team).people.length === 0) botStep(s, team);
  }
  for (const u of s.units) act(s, u, dt);
  steerStep(rt.walk, rt.flows, s.units, dt, rt.grid);
  if (s.tick % 4 === 0) look(s);

  // Letzte Minute und Ende.
  if (s.len - before > 60 && s.len - s.time <= 60) for (const team of [1, 2] as const) addNews(s, team, NEWS.minute);
  const [a, b] = [s.teams[0].stored, s.teams[1].stored];
  const near = Math.round(s.options.goal * 0.8);
  for (const team of [1, 2] as const) {
    const c = colonyOf(s, team);
    if (c.stored >= near && !c.near) {
      c.near = true;
      for (const t of [1, 2] as const) addNews(s, t, NEWS.vorn, 0, 0, team);
    }
  }
  const goal = s.options.goal;
  if (a >= goal || b >= goal || s.time >= s.len) {
    s.over = { winner: a === b ? 0 : a > b ? 1 : 2, why: a >= goal || b >= goal ? 'vorrat' : 'zeit' };
  }
}

function hatch(s: AntState, team: Team, dt: number): void {
  const c = colonyOf(s, team);
  const kind = c.queue[0];
  if (!kind) {
    c.hatch = 0;
    return;
  }
  c.hatch += (dt / UNITS[kind].hatch) * (1 + 0.25 * roomsOf(s, team, 'kinderstube').length);
  if (c.hatch < 1) return;
  c.hatch = 0;
  c.queue.shift();
  const [hx, hz] = HOMES[team];
  const u = newUnit(s, team, kind, hx + (team === 1 ? 0.4 : -0.4), hz + (team === 1 ? -2 : 2));
  addFx(s, FX.schlupf, u.x, u.z);
  addNews(s, team, NEWS.nachwuchs, u.x, u.z, kind === 'arbeiterin' ? 0 : 1);
  // Nachwuchs packt von allein mit an.
  if (kind === 'arbeiterin') u.habit = bestSource(s, u) ?? -1;
  else u.post = guardSpot(team);
}
/** Sammelplatz der Wächterinnen vor dem ersten Ausgang. */
export const guardSpot = (team: Team): [number, number] => (team === 1 ? [-16.5, 4] : [16.5, -4]);

function rest(u: AntUnit): void {
  u.goal = null;
  u.acting = false;
}
function walk(u: AntUnit, x: number, z: number, arrive = 0.3): void {
  if (!u.goal || u.goal[0] !== x || u.goal[1] !== z) u.goal = [x, z];
  u.arrive = arrive;
  u.acting = false;
}
const dist = (u: { x: number; z: number }, x: number, z: number): number => Math.hypot(u.x - x, u.z - z);

function act(s: AntState, u: AntUnit, dt: number): void {
  const def = UNITS[u.kind];
  u.speed = def.speed * (u.wet ? 1.25 : u.load > 0 ? 0.9 : 1);
  u.cool = Math.max(0, u.cool - dt);
  u.calm += dt;
  if (u.wet) return dryUp(s, u, dt);
  if (u.dry < 1) {
    const rate = sheltered(u) ? DRY.nest : u.calm > DRY.wait ? DRY.outside : 0;
    u.dry = Math.min(1, u.dry + rate * dt);
  }
  const o = u.orders[0];
  if (!o) return free(s, u, dt);
  u.idle = 0;
  const done = () => {
    // Nach Graben und Einrichten sammelt sie weiter, auch wenn sie vorher nur gewartet hat.
    if (u.orders.length === 1 && (o.k === 'dig' || o.k === 'make') && u.habit < 0) u.habit = bestSource(s, u) ?? -1;
    u.orders.shift();
    u.work = 0;
    rest(u);
  };
  switch (o.k) {
    case 'go':
      walk(u, o.x, o.z);
      if (dist(u, o.x, o.z) <= 0.45 || (u.stuck ?? 0) > 1.2) {
        if (u.kind === 'waechterin') u.post = [o.x, o.z];
        done();
      }
      return;
    case 'adv': {
      const foe = u.kind === 'waechterin' ? target(s, u, 5.5) : null;
      if (foe) return splash(s, u, foe);
      walk(u, o.x, o.z);
      if (dist(u, o.x, o.z) <= 0.6 || (u.stuck ?? 0) > 1.2) {
        u.post = [o.x, o.z];
        done();
      }
      return;
    }
    case 'foe': {
      const foe = runtimeOf(s).byId.get(o.id);
      if (!foe || foe.wet || sheltered(foe)) return done();
      return splash(s, u, foe);
    }
    case 'bring':
      if (u.load <= 0) return done();
      return deliver(s, u);
    case 'gather':
      return gather(s, u, o.id, dt);
    case 'dig':
      return dig(s, u, o.b, dt, done);
    case 'make': {
      const room = roomAt(s, o.b);
      if (!room || room.done >= 1 || room.team !== u.team) return done();
      const [x, z] = blockCentre(o.b);
      if (dist(u, x, z) > 1.9) return walk(u, x, z, 1.2);
      rest(u);
      u.acting = true;
      faceTo(u, x, z, dt);
      room.done = Math.min(1, room.done + dt / BUILD_WORK);
      if (room.done < 1) return;
      addFx(s, FX.fertig, x, z, u.team);
      addNews(s, u.team, NEWS.kammer, x, z, ROOM_KINDS.indexOf(room.kind));
      return done();
    }
  }
}

/** Ohne Auftrag: Arbeiterinnen gehen zurück zu ihrer Futterstelle, Wächterinnen passen an ihrem Standort auf. */
function free(s: AntState, u: AntUnit, dt: number): void {
  if (u.kind === 'arbeiterin') {
    rest(u);
    u.idle += dt;
    if (u.habit >= 0 && u.idle > 0.4) u.orders = [{ k: 'gather', id: u.habit }];
    return;
  }
  const post = u.post ?? guardSpot(u.team);
  const foe = target(s, u, DEW.sightIdle);
  if (foe && Math.hypot(foe.x - post[0], foe.z - post[1]) < DEW.leash) return splash(s, u, foe);
  if (dist(u, post[0], post[1]) > 1.6) walk(u, post[0], post[1], 1.2);
  else rest(u);
}

function dryUp(s: AntState, u: AntUnit, dt: number): void {
  const [hx, hz] = HOMES[u.team];
  u.ghost = true;
  walk(u, hx, hz, 2);
  if (dist(u, hx, hz) > 2.6) return;
  rest(u);
  u.dry = Math.min(1, u.dry + DRY.home * dt);
  if (u.dry < 1) return;
  u.wet = false;
  u.ghost = false;
  addFx(s, FX.trocken, u.x, u.z);
}

function gather(s: AntState, u: AntUnit, id: number, dt: number): void {
  const src = s.sources[id];
  if (!src) return void u.orders.shift();
  u.habit = id;
  if (u.load >= LOAD_MAX || (src.left < 1 && u.load > 0)) return deliver(s, u);
  if (src.left < 1) {
    // Leer: zur nächsten Stelle; ist keine bekannt, auf die Suche gehen, sonst warten, bis etwas nachwächst.
    const next = bestSource(s, u);
    const look = next === null ? unseenSpot(s, u) : null;
    if (next !== null) u.orders[0] = { k: 'gather', id: next };
    else if (look) u.orders.unshift({ k: 'go', x: look[0], z: look[1] });
    else if (dist(u, src.x, src.z) > 3) walk(u, src.x, src.z, 2.6);
    else rest(u);
    return;
  }
  if (dist(u, src.x, src.z) > SOURCES[src.kind].r + 0.95) return walk(u, src.x, src.z, SOURCES[src.kind].r + 0.75);
  rest(u);
  u.acting = true;
  faceTo(u, src.x, src.z, dt);
  u.work += dt;
  if (u.work < GATHER_EVERY) return;
  u.work = 0;
  u.load += 1;
  src.left -= 1;
  if (src.left < 1) src.rest = REGROW.after;
}

function deliver(s: AntState, u: AntUnit): void {
  const [x, z] = nearestDrop(s, u);
  if (dist(u, x, z) > 2) return walk(u, x, z, 1.7);
  const n = u.load + Math.min(LOAD_BONUS_MAX, roomsOf(s, u.team, 'vorratskammer').length);
  u.load = 0;
  u.work = 0;
  rest(u);
  earn(s, u.team, n);
  addFx(s, FX.abgabe, u.x, u.z, u.team, n);
  if (u.orders[0]?.k === 'bring') u.orders.shift();
}

function dig(s: AntState, u: AntUnit, b: number, dt: number, done: () => void): void {
  if (!canDig(s, b)) {
    if (isOpen(s.ground[b])) return done();
    addNews(s, u.team, NEWS.wege, ...blockCentre(b));
    return done();
  }
  const [cx, cz] = blockCentre(b);
  if (dist(u, cx, cz) > 2.75) {
    let best = null as [number, number] | null;
    let way = Infinity;
    for (const p of digSpots(s, b)) {
      const w = wayTo(s, u, p[0], p[1]);
      if (w < way) {
        way = w;
        best = p;
      }
    }
    if (!best) return done();
    return walk(u, best[0], best[1], 0.5);
  }
  rest(u);
  u.acting = true;
  faceTo(u, cx, cz, dt);
  s.dig[b] = s.dig[b]! - dt / DIG_WORK;
  u.work += dt;
  if (u.work > 0.8) {
    u.work = 0;
    addFx(s, FX.graben, (u.x + cx) / 2, (u.z + cz) / 2);
  }
  if (s.dig[b]! > 0) return;
  openBlock(s, b);
  addFx(s, FX.frei, cx, cz);
  if (runtimeOf(s).map.finds[b]) {
    earn(s, u.team, FIND_CRUMBS);
    addFx(s, FX.fund, cx, cz);
    addNews(s, u.team, NEWS.fund, cx, cz, FIND_CRUMBS);
  }
  done();
}

function target(s: AntState, u: AntUnit, radius: number): AntUnit | null {
  let best: AntUnit | null = null;
  let score = Infinity;
  runtimeOf(s).near.near(u.x, u.z, radius, (o, d2) => {
    if (o.team === u.team || o.wet || sheltered(o)) return;
    // Wächterinnen zuerst: Sie spritzen zurück.
    const v = Math.sqrt(d2) - (o.kind === 'waechterin' ? 2 : 0);
    if (v < score) {
      score = v;
      best = o;
    }
  });
  return best;
}

function splash(s: AntState, u: AntUnit, foe: AntUnit): void {
  const d = dist(u, foe.x, foe.z);
  if (d > DEW.range) return walk(u, foe.x, foe.z, DEW.range * 0.8);
  rest(u);
  u.acting = true;
  faceTo(u, foe.x, foe.z, 0.05);
  if (u.cool > 0) return;
  u.cool = DEW.every;
  addFx(s, FX.tropfen, u.x, u.z, Math.round(foe.x * 10), Math.round(foe.z * 10), u.team);
  foe.dry -= DEW.amount / UNITS[foe.kind].tough;
  foe.calm = 0;
  const c = colonyOf(s, foe.team);
  if (s.time - c.alarm > 12) {
    c.alarm = s.time;
    addNews(s, foe.team, NEWS.nass, foe.x, foe.z);
  }
  if (foe.dry > 0) return;
  foe.dry = 0;
  foe.wet = true;
  // Die Ladung fällt ins Gras; die Futterstelle bleibt gemerkt.
  foe.load = 0;
  foe.orders = [];
  foe.work = 0;
}
