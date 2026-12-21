import { clampToMap, faceTo, flowDirection, isBlockedAt, nearestFree } from '@brett-und-blatt/strategie/light';
import { DRYING, GATHER, JUMP, QUEEN, TERRAIN_SPEED, UPGRADE_FX } from './data';
import { B, U, buildingDef, buildingSeen, dropFor, earn, edgeGap, emit, foeOf, gap, hasUp, homeOf, nodeFor, runtimeOf, scarce, seen, shareOf, spotAt, t10, tell, unitDef, type LandBuilding, type LandState, type LandUnit, type Order, type Team } from './state';

/* Was Figuren tun: Aufträge abarbeiten, sammeln, bauen, Wasser werfen, umfärben, trocknen. */

export function rest(u: LandUnit): void {
  u.spot = null;
  u.work = 0;
  u.tgt = 0;
  u.sub = 0;
  u.goal = null;
  u.anchored = false;
  u.stuck = 0;
  u.still = 0;
  u.away = false;
  u.px = u.x;
  u.pz = u.z;
}
export function setOrder(u: LandUnit, o: Order | null): void {
  u.orders = o ? [o] : [];
  rest(u);
}
/** Nächster Auftrag der Kette; Bauern ohne Auftrag suchen sich nach getaner Arbeit selbst etwas. */
export function nextOrder(s: LandState, u: LandUnit): void {
  const done = u.orders.shift();
  rest(u);
  if (u.orders.length > 0 || u.kind !== U.bauer || !done) return;
  if (done.k === 'build') {
    const site = s.buildings.filter((b) => b.team === u.team && b.done < 1 && b.id !== done.id && gap(b, u.x, u.z) < 16).sort((a, b) => gap(a, u.x, u.z) - gap(b, u.x, u.z) || a.id - b.id)[0];
    if (site) u.orders = [{ k: 'build', id: site.id }];
    else goGather(s, u, null);
  } else if (done.k === 'drop') {
    if (u.node && s.res[u.node - 1]!.left > 0) u.orders = [{ k: 'gather', id: u.node }];
    else goGather(s, u, null);
  }
}

/** Schickt einen Bauern zum nächsten Rohstoff; `false`, wenn das Team keinen mehr kennt. */
export function goGather(s: LandState, u: LandUnit, kind: 0 | 1 | null, from: { x: number; z: number } = u, limit = 90): boolean {
  const want = kind ?? scarce(s, u.team);
  const id = nodeFor(s, u, want, from, limit) || (kind === null || limit >= 90 ? nodeFor(s, u, (1 - want) as 0 | 1, from, limit) : 0);
  if (!id) return false;
  setOrder(u, { k: 'gather', id });
  u.node = id;
  return true;
}

export const targetable = (s: LandState, team: Team, t: LandUnit | undefined): t is LandUnit => t !== undefined && t.team !== team && !t.wet && !t.leap && seen(s, team, t.x, t.z);

function acquire(s: LandState, u: LandUnit, radius: number): number {
  const rt = runtimeOf(s);
  let best = 0;
  let bestD = Infinity;
  rt.grid.near(u.x, u.z, radius + 0.8, (t, d2) => {
    if (t.team === u.team || t.wet || t.leap) return;
    let d = Math.sqrt(d2) - t.r;
    if (d > radius) return;
    if (!seen(s, u.team, t.x, t.z)) return;
    if (t.kind === U.bauer) d += 1.5;
    d += (t.dry / t.max) * 2;
    if (t.id === u.tgt) d -= 1;
    if (d < bestD || (d === bestD && t.id < best)) {
      bestD = d;
      best = t.id;
    }
  });
  return best;
}

/** Wirft auf eine Figur in Reichweite; `true`, wenn sie in Reichweite ist. */
function throwAt(s: LandState, u: LandUnit, t: LandUnit): boolean {
  const splash = unitDef(u).splash!;
  if (gap(u, t.x, t.z) > splash.range + t.r + u.r) return false;
  if (u.cd > 0) return true;
  u.cd = splash.every;
  u.act = 0.45;
  launch(s, u.team, u.x, u.z, t, splash.power, splash.radius, u.kind === U.turmwagen ? 14 : u.kind === U.bube ? 5 : 8);
  return true;
}
export function launch(s: LandState, team: Team, x: number, z: number, t: LandUnit, power: number, radius: number, size: number): void {
  const time = 0.18 + gap(t, x, z) / 13;
  s.shots.push({ t: time, team, id: radius > 0 ? 0 : t.id, x: t.x, z: t.z, power, radius });
  emit(s, team, 'wurf', [[x, z], [t.x, t.z]], [Math.round(time * 100), team, size]);
}

/** Wirft im Vorbeigehen auf das beste Ziel in Reichweite, ohne die Laufrichtung zu ändern. */
function snipe(s: LandState, u: LandUnit, turn: boolean): boolean {
  const splash = unitDef(u).splash;
  if (!splash) return false;
  const t = runtimeOf(s).units.get(u.tgt);
  if (targetable(s, u.team, t) && throwAt(s, u, t)) {
    if (turn) faceTo(u, t.x, t.z, 0.05);
    return true;
  }
  if ((s.tick + u.id) % 5 === 0) u.tgt = acquire(s, u, splash.range + u.r);
  return false;
}

/** Geht auf Fremde in der Nähe zu und macht sie nass; `true`, solange die Figur damit beschäftigt ist. */
function engage(s: LandState, u: LandUnit, radius: number): boolean {
  const splash = unitDef(u).splash;
  if (!splash) return false;
  if ((s.tick + u.id) % 5 === 0) u.tgt = acquire(s, u, radius);
  const t = runtimeOf(s).units.get(u.tgt);
  if (!targetable(s, u.team, t)) {
    u.tgt = 0;
    return false;
  }
  if (throwAt(s, u, t)) {
    u.goal = null;
    faceTo(u, t.x, t.z, 0.05);
  } else walk(u, t.x, t.z, 0.4);
  return true;
}

function walk(u: LandUnit, x: number, z: number, arrive: number): void {
  u.goal = [x, z];
  u.arrive = arrive;
}

/** Läuft an den Rand eines Rechtecks; `true`, sobald die Figur dort steht. */
function atEdge(s: LandState, u: LandUnit, x: number, z: number, cells: number, slack: number, mates: () => LandUnit[]): boolean {
  const half = cells / 2;
  const d = Math.hypot(Math.max(0, Math.abs(u.x - x) - half), Math.max(0, Math.abs(u.z - z) - half));
  // Im Feld des Platzes angekommen genügt: Dicht an einer Wand endet das Flussfeld dort.
  const off = u.spot ? gap(u, ...u.spot) : Infinity;
  if (off < 0.75 || (d <= slack && (u.spot === null || (u.stuck ?? 0) > 0.3))) {
    u.goal = null;
    return true;
  }
  const rt = runtimeOf(s);
  if (!u.spot || isBlockedAt(rt.map, ...u.spot)) u.spot = spotAt(rt, u, x, z, cells, mates(), u.team === 2);
  if (!u.spot) return false;
  walk(u, u.spot[0], u.spot[1], 0.3);
  return false;
}

/** Färbt ein fremdes Gebäude um; `false`, wenn es nichts (mehr) umzufärben gibt. */
function dye(s: LandState, u: LandUnit, b: LandBuilding | undefined): boolean {
  if (!b || b.team === u.team || b.kind === B.haus) return false;
  const mates = (): LandUnit[] => s.units.filter((o) => o.team === u.team && (o.sub === b.id || (o.orders[0]?.k === 'dye' && o.orders[0].id === b.id)));
  const splash = unitDef(u).splash;
  // Springer, Turmwagen und Dame halten den anderen dabei das Wasser vom Leib.
  if (splash && splash.range > 3 && snipe(s, u, false) && edgeGap(u, b) < splash.range - 1) {
    if (edgeGap(u, b) < u.r + 0.75) b.dye += unitDef(u).recolor;
    u.goal = null;
    return true;
  }
  if (!atEdge(s, u, b.x, b.z, buildingDef(b).cells, u.r + 0.75, mates)) return true;
  faceTo(u, b.x, b.z, 0.05);
  b.dye += unitDef(u).recolor;
  u.act = 0.2;
  if (splash) snipe(s, u, false);
  return true;
}

function nearBuilding(s: LandState, u: LandUnit, radius: number): number {
  let best = 0;
  let bestD = radius;
  for (const b of s.buildings) {
    if (b.team === u.team || b.kind === B.haus) continue;
    const d = edgeGap(u, b);
    if (d >= bestD || !buildingSeen(s, u.team, b)) continue;
    bestD = d;
    best = b.id;
  }
  return best;
}

/** Unterwegs um Fremdes kümmern (Vorrücken, Streife). */
function busyOnWay(s: LandState, u: LandUnit): boolean {
  const splash = unitDef(u).splash;
  if (splash && engage(s, u, splash.range + (splash.range > 3 ? 2.5 : 3))) return true;
  if (u.kind === U.bauer) return false;
  if (!u.sub && (s.tick + u.id) % 10 === 0) {
    u.sub = nearBuilding(s, u, 7);
    if (u.sub) u.spot = null;
  }
  if (!u.sub) return false;
  if (dye(s, u, runtimeOf(s).buildings.get(u.sub))) return true;
  u.sub = 0;
  u.spot = null;
  u.goal = null;
  return false;
}

/** Gemeinsam zum Gruppenziel, das letzte Stück zum eigenen Platz; `true` am Ziel. */
function march(u: LandUnit, o: { x: number; z: number; gx: number; gz: number }): boolean {
  const d = gap(u, o.x, o.z);
  const stuck = u.stuck ?? 0;
  if (d < 0.45 || (stuck > 0.1 && d < 0.8) || (stuck > 0.6 && d < 2.5) || (stuck > 1.6 && d < 5) || stuck > 6 || u.still > 3) return true;
  // Einmal in der Nähe, gilt nur noch der eigene Platz; sonst pendelte die Figur an der Grenze zwischen beiden Zielen.
  if (!u.spot && d > 9 && gap(u, o.gx, o.gz) > 9) walk(u, o.gx, o.gz, 0.3);
  else {
    u.spot = [o.x, o.z];
    walk(u, o.x, o.z, 0.3);
  }
  return false;
}

export function haul(s: LandState, u: LandUnit): boolean {
  const rt = runtimeOf(s);
  let b = u.sub ? rt.buildings.get(u.sub) : undefined;
  if (!b || b.team !== u.team || b.done < 1) {
    const found = dropFor(s, u);
    if (!found) return false;
    b = found;
    u.sub = b.id;
    u.spot = null;
  }
  if (!atEdge(s, u, b.x, b.z, buildingDef(b).cells, 1, () => [])) return false;
  earn(s, u.team, u.loadKind, u.load);
  u.load = 0;
  u.sub = 0;
  u.spot = null;
  return true;
}

function gather(s: LandState, u: LandUnit, o: Extract<Order, { k: 'gather' }>, dt: number): void {
  const rt = runtimeOf(s);
  if (u.load > 0) {
    if (haul(s, u) && u.orders.length > 1) nextOrder(s, u);
    return;
  }
  if (u.orders.length > 1 && u.work === 0) {
    nextOrder(s, u);
    return;
  }
  const r = s.res[o.id - 1]!;
  const place = rt.land.resources[o.id - 1]!;
  if (r.left <= 0) {
    const kind = place.kind === 'baum' ? 1 : 0;
    // Erst in der Nähe dieselbe Art, dann irgendwo das, was fehlt.
    if (!goGather(s, u, kind, u, 18)) {
      tell(s, u.team, 'leer', place.x, place.z, kind, 12);
      if (!goGather(s, u, null)) setOrder(u, null);
    }
    return;
  }
  u.node = o.id;
  if (!atEdge(s, u, place.x, place.z, 1, 1.05, () => s.units.filter((v) => v.team === u.team && v.orders[0]?.k === 'gather' && v.orders[0].id === o.id && v.load === 0))) return;
  faceTo(u, place.x, place.z, dt);
  u.act = 0.2;
  u.work += dt;
  if (u.work < GATHER.seconds) return;
  u.work = 0;
  u.spot = null;
  u.load = Math.min(GATHER.carry, Math.ceil(r.left));
  u.loadKind = place.kind === 'baum' ? 1 : 0;
  r.left = Math.max(0, r.left - u.load);
  r.at = s.time;
}

function build(s: LandState, u: LandUnit, b: LandBuilding | undefined): void {
  if (!b || b.team !== u.team || (b.done >= 1 && b.hold >= buildingDef(b).hold - 0.01)) {
    nextOrder(s, u);
    return;
  }
  if (!atEdge(s, u, b.x, b.z, buildingDef(b).cells, 1.1, () => s.units.filter((o) => o.team === u.team && o.orders[0]?.k === 'build' && o.orders[0].id === b.id))) return;
  faceTo(u, b.x, b.z, 0.05);
  b.hands += 1;
  u.act = 0.2;
}

/** Heim und dort trocknen; `true`, wenn die Figur trocken beim Haus steht. */
function goHome(s: LandState, u: LandUnit): boolean {
  const h = homeOf(s, u.team);
  const d = edgeGap(u, h);
  const there = u.spot !== null && gap(u, ...u.spot) < 1;
  if (d > DRYING.homeRange - 2.5 && !there && !(d < DRYING.homeRange && (u.stuck ?? 0) > 0.5)) {
    if (!u.spot) u.spot = spotAt(runtimeOf(s), u, h.x, h.z, buildingDef(h).cells + 2) ?? spotAt(runtimeOf(s), u, h.x, h.z, buildingDef(h).cells);
    if (u.spot) walk(u, u.spot[0], u.spot[1], 0.8);
    return false;
  }
  u.goal = null;
  return u.dry >= u.max;
}

export function rallyUnit(s: LandState, u: LandUnit, b: LandBuilding): void {
  const rt = runtimeOf(s);
  const r = b.rally;
  if (r?.t && u.kind === U.bauer && s.res[r.t - 1] && s.res[r.t - 1]!.left > 0) {
    setOrder(u, { k: 'gather', id: r.t });
    u.node = r.t;
    return;
  }
  if (u.kind === U.bauer && (!r || r.t) && goGather(s, u, null)) return;
  const l = Math.hypot(b.x, b.z) || 1;
  const out = buildingDef(b).cells / 2 + 2.6;
  // Ohne Sammelpunkt ein paar Schritte Richtung Kartenmitte, leicht gefächert.
  const side = ((u.id % 5) - 2) * 1.1;
  const [x, z] = r ? [r.x, r.z] : clampToMap(rt.map, b.x - (b.x / l) * out - (b.z / l) * side, b.z - (b.z / l) * out + (b.x / l) * side, 1);
  const [fx, fz] = nearestFree(rt.map, x, z) ?? [u.x, u.z];
  setOrder(u, { k: 'go', x: fx, z: fz, gx: fx, gz: fz });
}

function runWet(s: LandState, u: LandUnit, dt: number): void {
  if (goHomeWet(s, u)) {
    u.dry = Math.min(u.max, u.dry + (u.max / DRYING.wetSeconds) * dt);
    if (u.dry < u.max) return;
    u.wet = false;
    rest(u);
    emit(s, u.team, 'trocken', [[u.x, u.z]], []);
    rallyUnit(s, u, homeOf(s, u.team));
  }
}
function goHomeWet(s: LandState, u: LandUnit): boolean {
  const h = homeOf(s, u.team);
  if (edgeGap(u, h) < 1.4 || (u.spot && gap(u, ...u.spot) < 0.75) || (edgeGap(u, h) < 3 && u.dry > 0)) {
    u.goal = null;
    return true;
  }
  if (!u.spot) u.spot = spotAt(runtimeOf(s), u, h.x, h.z, buildingDef(h).cells);
  if (u.spot) walk(u, u.spot[0], u.spot[1], 0.5);
  return false;
}

/** Macht eine Figur nass. */
export function soak(s: LandState, t: LandUnit, power: number, team: Team): void {
  if (t.wet || s.over) return;
  t.dry -= power;
  t.hurtAt = s.time;
  tell(s, t.team, 'figuren', t.x, t.z, 0, 9);
  if (t.dry > 0) return;
  t.dry = 0;
  t.wet = true;
  t.load = 0;
  t.leap = null;
  setOrder(t, null);
  emit(s, team, 'platsch', [[t.x, t.z]], [t10(1), team]);
}

/** Tempo mit Boden und Schuhen. */
export function speedOf(s: LandState, u: LandUnit): number {
  let v = unitDef(u).speed;
  if (hasUp(s, u.team, 'schuhe')) v *= UPGRADE_FX.speed;
  if (u.wet) return v * DRYING.wetSpeed;
  const { land } = runtimeOf(s);
  const g = s.ground[Math.max(0, Math.min(63, Math.floor(u.z + 32))) * land.map.size + Math.max(0, Math.min(63, Math.floor(u.x + 32)))];
  if (g === u.team) v *= TERRAIN_SPEED.own;
  else if (g === foeOf(u.team)) v *= TERRAIN_SPEED.foe;
  const o = u.orders[0];
  // Beim Vorrücken bleibt die Gruppe zusammen.
  return o?.k === 'vor' && !u.tgt && !u.sub ? Math.min(v, o.v * TERRAIN_SPEED.own) : v;
}

export function runUnit(s: LandState, u: LandUnit, dt: number): void {
  const rt = runtimeOf(s);
  u.cd = Math.max(0, u.cd - dt);
  u.acd = Math.max(0, u.acd - dt);
  u.act = Math.max(0, u.act - dt);
  u.slip = Math.max(0, u.slip - dt);
  if (u.leap) {
    const l = u.leap;
    const k = Math.min(1, dt / Math.max(l.t, dt));
    u.x += (l.x - u.x) * k;
    u.z += (l.z - u.z) * k;
    l.t -= dt;
    u.goal = null;
    if (l.t <= 0) {
      [u.x, u.z] = [l.x, l.z];
      u.leap = null;
      if (u.orders[0]?.k === 'jump') nextOrder(s, u);
      else {
        u.spot = null;
        u.px = u.x;
        u.pz = u.z;
      }
    }
  } else if (u.wet) runWet(s, u, dt);
  else {
    const o = u.orders[0];
    if (!o) idle(s, u);
    else runOrder(s, u, o, dt);
  }
  // Festgefahrene Figuren schlüpfen kurz an den anderen vorbei.
  if (!u.wet && (u.stuck ?? 0) > 1.1 && u.goal && u.slip <= 0) u.slip = 0.9;
  unstick(s, u, dt);
  const first = u.orders[0]?.k;
  u.ghost = (u.wet || u.leap !== null || u.slip > 0 || (u.kind === U.bauer && (first === 'gather' || first === 'drop'))) && !isBlockedAt(rt.map, u.x, u.z);
  u.speed = speedOf(s, u);
}

/**
 * An Ecken kann eine Figur zwischen „geradeaus“ und Flussfeld pendeln, ohne als festgefahren zu gelten. Kommt sie in zwei
 * Sekunden nicht vom Fleck, läuft sie kurz von Feldmitte zu Feldmitte.
 */
function unstick(s: LandState, u: LandUnit, dt: number): void {
  if (u.via) {
    u.via.t -= dt;
    if (!u.goal || u.via.t <= 0 || gap(u, u.via.x, u.via.z) < 0.25) u.via = null;
    else u.goal = [u.via.x, u.via.z];
  }
  if ((s.tick + u.id) % 40 !== 0) return;
  const still = u.goal !== null && gap(u, u.lx, u.lz) < 0.6 && gap(u, ...u.goal) > 0.8;
  u.still = still ? u.still + 1 : 0;
  u.lx = u.x;
  u.lz = u.z;
  if (!still) return;
  const { map, flows } = runtimeOf(s);
  const field = flows.get(u.goal![0], u.goal![1]);
  let [x, z] = [Math.floor(u.x) + 0.5, Math.floor(u.z) + 0.5];
  for (let k = 0; k < 2; k += 1) {
    const dir = flowDirection(map, field, x, z);
    if (!dir) break;
    x = Math.floor(x + dir[0] * 1.2) + 0.5;
    z = Math.floor(z + dir[1] * 1.2) + 0.5;
  }
  u.via = { x, z, t: 1.5 };
}

function idle(s: LandState, u: LandUnit): void {
  u.goal = null;
  const splash = unitDef(u).splash;
  if (splash && gap(u, u.px, u.pz) < 7 && engage(s, u, splash.range + (splash.range > 3 ? 1 : 3))) {
    u.away = true;
    return;
  }
  if (!u.away) {
    u.px = u.x;
    u.pz = u.z;
    return;
  }
  if (gap(u, u.px, u.pz) < 0.8 || (u.stuck ?? 0) > 1) u.away = false;
  else walk(u, u.px, u.pz, 0.6);
}

function runOrder(s: LandState, u: LandUnit, o: Order, dt: number): void {
  const rt = runtimeOf(s);
  const more = u.orders.length > 1;
  switch (o.k) {
    case 'go':
      snipe(s, u, false);
      if (march(u, o)) nextOrder(s, u);
      break;
    case 'vor':
      if (!busyOnWay(s, u) && march(u, o)) nextOrder(s, u);
      break;
    case 'patrol':
      if (more) nextOrder(s, u);
      else if (!busyOnWay(s, u) && march(u, { ...o, gx: o.x, gz: o.z })) {
        [o.x, o.x2] = [o.x2, o.x];
        [o.z, o.z2] = [o.z2, o.z];
        u.spot = null;
        u.stuck = 0;
      }
      break;
    case 'wet': {
      const t = rt.units.get(o.id);
      if (!targetable(s, u.team, t)) {
        nextOrder(s, u);
        break;
      }
      u.tgt = t.id;
      if (throwAt(s, u, t)) {
        u.goal = null;
        faceTo(u, t.x, t.z, dt);
      } else walk(u, t.x, t.z, 0.4);
      break;
    }
    case 'dye':
      if (!dye(s, u, rt.buildings.get(o.id))) nextOrder(s, u);
      break;
    case 'build':
      build(s, u, rt.buildings.get(o.id));
      break;
    case 'gather':
      gather(s, u, o, dt);
      break;
    case 'drop':
      if (u.load <= 0 || haul(s, u)) nextOrder(s, u);
      break;
    case 'follow': {
      const mate = rt.units.get(o.id);
      const b = rt.buildings.get(o.id);
      const t = mate ?? b;
      if (more || !t || t.team !== u.team || (mate && mate.wet) || (b && u.dry >= u.max)) {
        nextOrder(s, u);
        break;
      }
      const near = mate ? 2.4 : buildingDef(b!).cells / 2 + 2.2;
      if (gap(u, t.x, t.z) > near + (u.goal ? 0 : 1)) walk(u, t.x, t.z, near);
      else u.goal = null;
      snipe(s, u, !u.goal);
      break;
    }
    case 'hold':
      if (more) {
        nextOrder(s, u);
        break;
      }
      u.goal = null;
      u.anchored = true;
      snipe(s, u, true);
      break;
    case 'home':
      snipe(s, u, false);
      if (goHome(s, u)) nextOrder(s, u);
      break;
    case 'jump': {
      const d = gap(u, o.x, o.z);
      if (d > JUMP.range + 0.2) {
        if ((u.stuck ?? 0) > 1.5 && u.acd <= 0) leap(s, u, o.x, o.z);
        else walk(u, o.x, o.z, 0.3);
      } else if (u.acd <= 0) leap(s, u, o.x, o.z);
      else nextOrder(s, u);
      break;
    }
    case 'rain':
      if (u.acd > 0) nextOrder(s, u);
      else if (gap(u, o.x, o.z) <= QUEEN.rainRange) {
        u.acd = QUEEN.rainCooldown;
        u.act = 1;
        s.rains.push({ x: o.x, z: o.z, t: QUEEN.rainSeconds, team: u.team });
        emit(s, u.team, 'regen', [[o.x, o.z]], [t10(QUEEN.rainRadius), t10(QUEEN.rainSeconds), u.team]);
        nextOrder(s, u);
      } else walk(u, o.x, o.z, 1);
      break;
  }
}

function leap(s: LandState, u: LandUnit, x: number, z: number): void {
  const { map } = runtimeOf(s);
  const d = gap(u, x, z);
  const k = d > JUMP.range ? JUMP.range / d : 1;
  const [cx, cz] = clampToMap(map, u.x + (x - u.x) * k, u.z + (z - u.z) * k, 1);
  const [lx, lz] = nearestFree(map, cx, cz) ?? [u.x, u.z];
  u.acd = JUMP.cooldown;
  u.act = 0.5;
  u.leap = { x: lx, z: lz, t: 0.45 };
  emit(s, u.team, 'sprung', [[u.x, u.z], [lx, lz]], [u.team]);
}

/** Vorsprung in Promille (Anzeige, Bot). */
export const leadOf = (s: LandState, team: Team): number => shareOf(s, team) - shareOf(s, foeOf(team));
