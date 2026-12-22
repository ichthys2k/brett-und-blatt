import { axisWorld, seedNumber, steerStep, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { botStep } from './bot';
import { BUILDINGS, DRYING, DYE, GATHER, LEAD, MILL, QUEEN, START, UNITS, UPGRADE_FX, WELL } from './data';
import { cellsAround } from './land';
import {
  B, U, buildingDef, dropResource, earn, edgeGap, emit, foeOf, freshState, gap, hasUp, homeOf, jobCost, nextId, paintCell, paintDisc, pay, refreshVision, remember, resourceCap, runtimeOf, seen, shareOf, spotAt, supplyOf, t10, tell, unitDef,
  type LandBuilding, type LandState, type LandUnit, type Team,
} from './state';
import { BUILDING_KINDS, UNIT_KINDS, type LandOptions } from './types';
import { buildingCells } from './view';
import { goGather, launch, rallyUnit, runUnit, soak } from './units';

/* Ablauf einer Runde: Anfang, Gebäude, Boden, Wasser, Ende. Ein Schritt ändert den Stand an Ort und Stelle. */

export function makeUnit(s: LandState, team: Team, kind: number, x: number, z: number): LandUnit {
  const def = UNITS[UNIT_KINDS[kind]!];
  const max = def.dry * (hasUp(s, team, 'handtuch') ? UPGRADE_FX.dry : 1);
  const u: LandUnit = {
    id: nextId(s), team, kind, x, z, yaw: team === 1 ? Math.PI * 0.75 : -Math.PI * 0.25, r: def.r, speed: def.speed, goal: null, arrive: 0.3, anchored: false, moving: false, stuck: 0, ghost: false,
    dry: max, max, wet: false, orders: [], load: 0, loadKind: 0, node: 0, cd: 0, acd: 0, act: 0, hurtAt: -99, tgt: 0, sub: 0, px: x, pz: z, away: false, spot: null, work: 0, leap: null, slip: 0, lx: x, lz: z, via: null, still: 0,
  };
  s.units.push(u);
  runtimeOf(s).units.set(u.id, u);
  return u;
}

/** Stellt ein Gebäude hin; der Platz muss geprüft sein. */
export function makeBuilding(s: LandState, team: Team, kind: number, x: number, z: number, done: number): LandBuilding {
  const def = BUILDINGS[BUILDING_KINDS[kind]!];
  const b: LandBuilding = { id: nextId(s), team, kind, x, z, hold: done >= 1 ? def.hold : def.hold * 0.3, done, jobs: [], rally: null, cd: 0, dyedAt: -99, hands: 0, dye: 0, reach: 0, beat: 0, told: -99 };
  s.buildings.push(b);
  const rt = runtimeOf(s);
  rt.buildings.set(b.id, b);
  for (const i of buildingCells(rt.land, BUILDING_KINDS[kind]!, x, z) ?? []) rt.map.blocked[i] = 1;
  rt.map.version += 1;
  return b;
}
export function removeBuilding(s: LandState, b: LandBuilding): void {
  const rt = runtimeOf(s);
  s.buildings.splice(s.buildings.indexOf(b), 1);
  rt.buildings.delete(b.id);
  for (const i of buildingCells(rt.land, BUILDING_KINDS[b.kind]!, b.x, b.z) ?? []) rt.map.blocked[i] = 0;
  rt.map.version += 1;
}

export function createGame(options: LandOptions, roster: readonly RosterEntry[], seed: string): LandState {
  const s = freshState(options, seed);
  s.rng = seedNumber(`${seed}:runde`);
  s.people = roster.map((r) => ({ id: r.id, team: r.team }));
  const { land } = runtimeOf(s);
  for (const team of [1, 2] as const) makeBuilding(s, team, B.haus, ...land.homes[team], 1);
  for (const team of [1, 2] as const) {
    const h = homeOf(s, team);
    const side = team === 1 ? 1 : -1;
    s.stock[team - 1] = [START.color, START.wood];
    paintDisc(s, h.x, h.z, 7, team);
    h.reach = 7;
    for (let k = 0; k < START.bauern; k += 1) makeUnit(s, team, U.bauer, h.x + side * 2.9, h.z - side * (k - 2) * 0.95);
    // Ein Läufer zum Umschauen.
    makeUnit(s, team, U.laeufer, h.x + side * 3.4, h.z - side * 3.4);
  }
  refreshVision(s);
  // Die ersten Bauern gehen gleich an die Arbeit, damit niemand mit Leerlauf anfängt.
  for (const u of s.units) if (u.kind === U.bauer) goGather(s, u, (u.id - (u.team === 1 ? 0 : START.bauern + 1)) % 5 < 3 ? 0 : 1);
  return s;
}

export function applyRoster(s: LandState, roster: readonly RosterEntry[]): void {
  s.people = roster.map((r) => ({ id: r.id, team: r.team }));
}

/* ---------- Gebäude ---------- */

export function refundJobs(s: LandState, b: LandBuilding): void {
  for (const j of b.jobs) pay(s, b.team, jobCost(j.k), 1);
  b.jobs = [];
}

function switchTeam(s: LandState, b: LandBuilding, to: Team): void {
  const from = b.team;
  refundJobs(s, b);
  const { land } = runtimeOf(s);
  b.team = to;
  b.hold = buildingDef(b).hold * DYE.after;
  b.rally = null;
  b.dyedAt = s.time;
  b.reach = 0;
  b.hands = 0;
  b.dye = 0;
  for (const i of buildingCells(land, BUILDING_KINDS[b.kind]!, b.x, b.z, 1) ?? []) paintCell(s, land, i, to);
  remember(s, from, b);
  tell(s, from, 'verloren', b.x, b.z, b.kind);
  tell(s, to, 'gewonnen', b.x, b.z, b.kind);
  emit(s, to, 'fertig', [[b.x, b.z]], [to]);
}

function finishJob(s: LandState, b: LandBuilding, k: number): void {
  if (k >= 10) {
    s.ups[b.team - 1]!.push(k - 10);
    if (k === 12) {
      for (const u of s.units) {
        if (u.team !== b.team) continue;
        const max = unitDef(u).dry * UPGRADE_FX.dry;
        u.dry *= max / u.max;
        u.max = max;
      }
    }
    tell(s, b.team, 'besser', b.x, b.z, k - 10);
    return;
  }
  const rt = runtimeOf(s);
  const toward = b.rally ?? { x: 0, z: 0 };
  const [x, z] = spotAt(rt, toward, b.x, b.z, buildingDef(b).cells) ?? [b.x, b.z];
  const u = makeUnit(s, b.team, k, x, z);
  rallyUnit(s, u, b);
  tell(s, b.team, 'figur', x, z, k);
}

/** Färbt das nächste nicht eigene Feld im Umkreis; Felder näher an einer fremden Mühle bleiben deren Sache. */
function holdGround(s: LandState, b: LandBuilding, radius: number): void {
  const { land } = runtimeOf(s);
  const rivals = s.buildings.filter((o) => o.team !== b.team && o.done >= 1 && (o.kind === B.muehle || o.kind === B.haus) && gap(o, b.x, b.z) < MILL.radius * 2 + 2);
  let best = -1;
  let bestD = Infinity;
  cellsAround(land.map, b.x, b.z, radius, (i, d2) => {
    // Bei gleichem Abstand für Team Blatt das gespiegelte Feld.
    if (d2 > bestD || (d2 === bestD && b.team === 1) || s.ground[i] === b.team || !land.paintable[i]) return;
    const x = axisWorld(land.map, i % land.map.size);
    const z = axisWorld(land.map, Math.floor(i / land.map.size));
    if (rivals.some((r) => (r.x - x) ** 2 + (r.z - z) ** 2 <= d2)) return;
    bestD = d2;
    best = i;
  });
  if (best >= 0) paintCell(s, land, best, b.team);
}

function runBuilding(s: LandState, b: LandBuilding, dt: number): void {
  const def = buildingDef(b);
  const rt = runtimeOf(s);
  if (b.dye > 0) {
    b.dyedAt = s.time;
    b.hold -= b.dye * dt;
    if (s.time - b.told > 9) {
      b.told = s.time;
      tell(s, b.team, 'gebaeude', b.x, b.z, b.kind);
    }
    if (b.hold <= 0) {
      switchTeam(s, b, foeOf(b.team));
      return;
    }
  }
  if (b.hands > 0) {
    // Mehr Hände helfen, aber jede weitere etwas weniger.
    const power = b.hands ** 0.8 * dt;
    if (b.done < 1) {
      const step = Math.min(1 - b.done, power / def.build);
      b.done += step;
      b.hold = Math.min(def.hold, b.hold + step * def.hold * 0.7);
      if (b.done >= 1 - 1e-9) {
        b.done = 1;
        for (const i of buildingCells(rt.land, BUILDING_KINDS[b.kind]!, b.x, b.z, 1) ?? []) paintCell(s, rt.land, i, b.team);
        tell(s, b.team, 'gebaut', b.x, b.z, b.kind);
        emit(s, b.team, 'fertig', [[b.x, b.z]], [b.team]);
      }
    } else b.hold = Math.min(def.hold, b.hold + power * def.hold * DYE.repair);
  }
  b.dye = 0;
  b.hands = 0;
  if (b.done < 1) return;
  if (b.hold < def.hold && s.time - b.dyedAt > DYE.calm) b.hold = Math.min(def.hold, b.hold + def.hold * DYE.self * dt);

  const job = b.jobs[0];
  if (job) {
    if (!job.on) {
      const plan = job.k < 10 ? UNITS[UNIT_KINDS[job.k]!].supply : 0;
      const { used, cap } = plan > 0 ? supplyOf(s, b.team) : { used: 0, cap: 0 };
      if (used + plan <= cap) job.on = true;
      else tell(s, b.team, 'plaetze', b.x, b.z, 0, 20);
    }
    if (job.on) {
      job.left -= dt;
      if (job.left <= 0) {
        b.jobs.shift();
        finishJob(s, b, job.k);
      }
    }
  }

  if (b.kind === B.muehle || b.kind === B.haus) {
    b.beat += dt;
    if (b.kind === B.muehle) {
      earn(s, b.team, 0, MILL.colorPerSecond * dt);
      b.reach = Math.min(MILL.radius, b.reach + dt * 0.35);
    }
    if (b.beat >= MILL.paintEvery) {
      b.beat = 0;
      holdGround(s, b, b.reach);
    }
  } else if (b.kind === B.brunnen) {
    b.cd = Math.max(0, b.cd - dt);
    if (b.cd <= 0) {
      let best: LandUnit | null = null;
      let bestD: number = WELL.range;
      for (const u of s.units) {
        if (u.team === b.team || u.wet || u.leap) continue;
        const d = gap(u, b.x, b.z) - u.r;
        if (d < bestD && seen(s, b.team, u.x, u.z)) {
          bestD = d;
          best = u;
        }
      }
      if (best) {
        b.cd = WELL.every;
        launch(s, b.team, b.x, b.z, best, WELL.power, 0, 9);
      } else b.cd = 0.2;
    }
  }
}

/** Trocknen bei Haus, Brunnen und Dame, von selbst auf eigenem Boden; viermal je Sekunde. */
function dryStep(s: LandState, dt: number): void {
  const { land } = runtimeOf(s);
  const queens = s.units.filter((u) => u.kind === U.dame && !u.wet);
  const wells = s.buildings.filter((b) => b.kind === B.brunnen && b.done >= 1);
  for (const u of s.units) {
    if (u.wet || u.dry >= u.max) continue;
    let rate = 0;
    if (edgeGap(u, homeOf(s, u.team)) <= DRYING.homeRange) rate = DRYING.home;
    for (const w of wells) if (w.team === u.team && gap(w, u.x, u.z) <= WELL.dryRange) rate = Math.max(rate, WELL.dries);
    for (const q of queens) if (q !== u && q.team === u.team && gap(q, u.x, u.z) <= QUEEN.dryRange) rate = Math.max(rate, QUEEN.dries);
    if (s.time - u.hurtAt > DRYING.calm && s.ground[Math.floor(u.z + 32) * land.map.size + Math.floor(u.x + 32)] === u.team) rate = Math.max(rate, DRYING.own);
    u.dry = Math.min(u.max, u.dry + rate * dt);
  }
}

function runShots(s: LandState, dt: number): void {
  if (s.shots.length === 0) return;
  const rt = runtimeOf(s);
  for (const p of s.shots) {
    p.t -= dt;
    if (p.t > 0) continue;
    if (p.radius > 0) {
      emit(s, p.team, 'platsch', [[p.x, p.z]], [t10(p.radius), p.team]);
      const hit: LandUnit[] = [];
      rt.grid.near(p.x, p.z, p.radius + 0.8, (u, d2) => {
        if (u.team !== p.team && !u.leap && Math.sqrt(d2) - u.r <= p.radius) hit.push(u);
      });
      for (const u of hit) soak(s, u, p.power, p.team);
    } else {
      const u = rt.units.get(p.id);
      if (u && !u.leap) soak(s, u, p.power, p.team);
    }
  }
  s.shots = s.shots.filter((p) => p.t > 0);
}

function runRains(s: LandState, dt: number): void {
  if (s.rains.length === 0) return;
  for (const r of s.rains) {
    r.t -= dt;
    // Der Kreis füllt sich von innen nach außen.
    const k = Math.min(1, 1 - r.t / QUEEN.rainSeconds + 0.1);
    if (s.tick % 5 === 0) paintDisc(s, r.x, r.z, QUEEN.rainRadius * k, r.team);
    for (const b of s.buildings) if (b.team !== r.team && b.kind !== B.haus && edgeGap(r, b) < QUEEN.rainRadius) b.dye += QUEEN.rainDye;
  }
  s.rains = s.rains.filter((r) => r.t > 0);
}

function paintTrails(s: LandState): void {
  for (const u of s.units) {
    if (u.wet || u.leap || (s.tick + u.id) % 2 !== 0) continue;
    const { paint } = unitDef(u);
    if (paint <= 0 || !u.moving) continue;
    const { land } = runtimeOf(s);
    const r = paint + (hasUp(s, u.team, 'pinsel') ? UPGRADE_FX.paint : 0);
    paintCell(s, land, Math.floor(u.z + 32) * land.map.size + Math.floor(u.x + 32), u.team);
    if (r > 0.6) paintDisc(s, u.x, u.z, r, u.team);
  }
}

function checkEnd(s: LandState, dt: number): void {
  const a = shareOf(s, 1);
  const b = shareOf(s, 2);
  const top = a >= LEAD.share * 1000 ? 1 : b >= LEAD.share * 1000 ? 2 : 0;
  if (top !== s.lead.team) {
    s.lead = { team: top, t: 0 };
    if (top) for (const team of [1, 2] as const) tell(s, team, 'vorsprung', homeOf(s, top).x, homeOf(s, top).z, top);
  }
  if (top) {
    s.lead.t += dt;
    if (s.lead.t >= LEAD.seconds) {
      s.over = { winner: top, why: 'vorsprung' };
      return;
    }
  }
  if (!s.minute && s.len - s.time <= 60) {
    s.minute = true;
    for (const team of [1, 2] as const) tell(s, team, 'minute', homeOf(s, team).x, homeOf(s, team).z);
  }
  if (s.time < s.len) return;
  s.over = Math.abs(a - b) < 5 ? { winner: 0, why: 'gleich' } : { winner: a > b ? 1 : 2, why: 'flaeche' };
}

export function tickGame(s: LandState, dt: number): void {
  if (s.over) return;
  const rt = runtimeOf(s);
  const before = Math.floor(s.time / 5);
  s.tick += 1;
  s.time += dt;
  const slot = Math.floor(s.time / 5);
  if (slot !== before) for (const list of s.income) list[slot % 12] = 0;
  if (s.tick % 5 === 0) {
    refreshVision(s);
    dryStep(s, dt * 5);
  }
  if (s.tick % 20 === 0) {
    s.res.forEach((r, i) => {
      if (r.left > 0 && rt.land.resources[i]!.kind === 'farbblume' && s.time - r.at > 10) r.left = Math.min(resourceCap(rt.land, i), r.left + GATHER.regrow);
    });
    s.fx = s.fx.filter((f) => s.time - f.at < 0.8);
    s.news = s.news.filter((f) => s.time - f.at < 2);
    s.notes = s.notes.filter((f) => s.time - f.at < 5);
  }
  for (const team of s.tick % 2 === 0 ? ([1, 2] as const) : ([2, 1] as const)) if (!s.people.some((p) => p.team === team)) botStep(s, team);
  rt.grid.fill(s.units);
  runRains(s, dt);
  // Beide Teams kommen abwechselnd zuerst dran.
  const list = s.tick % 2 === 0 ? [...s.units].reverse() : s.units;
  for (const u of list) runUnit(s, u, dt);
  steerStep(rt.map, rt.flows, list, dt, rt.scratch);
  paintTrails(s);
  for (const b of [...s.buildings]) runBuilding(s, b, dt);
  runShots(s, dt);
  s.res.forEach((r, i) => {
    if (r.left <= 0 && r.at !== -1) {
      r.at = -1;
      dropResource(s, i);
    }
  });
  checkEnd(s, dt);
}
