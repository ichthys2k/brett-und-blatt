import { faceTo, lineFree, seedNumber, nextRandom, setBlocked, steerStep, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { spawnOf, type Lane } from './arena';
import { BALL_RULES } from './ball';
import { freshBakery, isGiant, stepBakery } from './bakery';
import { BELL_RULES, freshBells, stepSlides } from './bells';
import { freshEvent, stepEvent } from './events';
import { mapOf, type MapSpec } from './maps';
import { flagsOf, snowOf } from './score';
import { SNOWGIANT_RULES, freshSnowGiant, isSnowGiant, stepSnowGiant } from './snowgiant';
import { land, skillTargets } from './abilities';
import { areaStepOf } from './helden';
import { think } from './bot';
import {
  FX, addArea, addBuff, atHome, buff, dropBuff, dryUp, emit, fxConfetti, fxRing, fxSparkle, fxSplash, gainXp, gap, hasBuff, heroDef, inBrush, inSafe, isFoe, isThaw, isUp, landing, moduleOf, news, nextId, reach,
  refreshStats, refreshVisible, refreshVision, reindex, runtimeOf, sees, skillHit, soak, t10, throwBall,
} from './core';
import { HEROES, HERO_IDS, isHeroId, type HeroId, type HeroRole } from './heroes';
import { buyAuto, spendAuto } from './shop';
import { stepThings } from './things';
import { TUNE } from './tuning';
import { WARN_AREAS, kindIndex, type Area, type ArenaKindId, type ArenaOptions, type ArenaState, type Fixed, type Helper, type Hero, type Shot, type Unit, type UnitSort } from './types';

/* Ablauf der Runde: Aufbau, ein Rechenschritt, Einkauf und Aufstellung. */

const EMPTY_STATS = { arm: 0, craft: 0, every: 1, range: 5, speed: 4, regen: 0, maxPuste: 100, pusteRegen: 0, haste: 0, sight: 10, cookies: 0 };

function unit<S extends UnitSort>(id: number, team: 0 | 1 | 2, sort: S, kind: ArenaKindId, x: number, z: number, r: number, max: number, guard: number): Unit & { sort: S } {
  return { id, team, sort, kind: kindIndex(kind), x, z, yaw: team === 2 ? -Math.PI / 2 : Math.PI / 2, r, speed: 0, goal: null, arrive: 0.3, moving: false, dry: max, max, guard, cd: 0, tgt: 0, act: 0, buffs: [], vis: 3 };
}

/* ---------- Aufbau ---------- */

/** Jedes Team soll gemischt sein: fehlende Aufgaben zuerst. */
const WANT: readonly (readonly HeroRole[])[] = [['Schutz', 'Flink', 'Anführer'], ['Hilfe', 'Weite', 'Tempo', 'Retterin'], ['Flink', 'Glück', 'Weite', 'Schabernack', 'Späher', 'Aufbau', 'Falle', 'Baumeister', 'Störer', 'Trickser']];

export function fillPicks(taken: readonly HeroId[], count: number, holder: { rng: number }): HeroId[] {
  const team = [...taken];
  const out: HeroId[] = [];
  while (out.length < count) {
    const free = HERO_IDS.filter((h) => !team.includes(h));
    let best = free[0]!;
    let bestScore = -Infinity;
    for (const h of free) {
      const role = HEROES[h].role;
      let score = nextRandom(holder) * 2.5;
      for (const group of WANT) if (group.includes(role) && !team.some((t) => group.includes(HEROES[t].role))) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = h;
      }
    }
    team.push(best);
    out.push(best);
  }
  return out;
}

export function makeHero(slot: number, id: HeroId, by: string, options: ArenaOptions): Hero {
  const team = slot < 3 ? 1 : 2;
  const [hx, hz] = spawnOf(team);
  const nth = slot % 3;
  const x = hx - Math.sign(hx) * (nth === 1 ? 1.5 : 0.4);
  // Punktsymmetrische Startplätze.
  const z = hz + (nth - 1) * 1.6 * (team === 1 ? 1 : -1);
  const h: Hero = {
    ...unit(slot + 1, team, 'held', id, x, z, 0.45, 1, 0),
    team, hero: HERO_IDS.indexOf(id), slot, by, bot: options.bots, puste: 0, level: 1, xp: 0, cookies: TUNE.hero.start, points: 1, ranks: [0, 0, 0, 0], cds: [0, 0, 0, 0], items: [-1, -1, -1, -1, -1, -1],
    order: { k: 'none' }, stick: null, wet: 0, recall: 0, leap: null, pause: 0, hurtAt: -99, hurtBy: [-99, -99, -99], naughty: -99, reveal: 0, throws: 0, trail: null, autoLevel: true, autoBuy: true, waited: 0, homeFor: 0,
    made: [0, 0, 0, 0], s: { ...EMPTY_STATS }, brain: { lane: 0, next: 0, rest: false, hx: 0, hz: 0, hUntil: 0 }, hs: [0, 0, 0, 0],
  };
  refreshStats(h);
  h.dry = h.max;
  h.puste = h.s.maxPuste;
  return h;
}

function makeFixed(options: ArenaOptions, map: MapSpec): Pick<ArenaState, 'snowmen' | 'banners' | 'camps'> {
  const T = TUNE;
  const snow = T.pace[options.minutes].snow;
  return {
    snowmen: map.snowmen.map((p, i) => ({ ...unit(11 + i, p.team, 'schneemann', 'schneemann', p.x, p.z, 1.1, T.snowman.dry[p.row]! * snow, T.snowman.guard), anchored: true, spot: i, back: 0, hurtAt: -99, mem: 0 })),
    banners: ([1, 2] as const).map((team) => ({ ...unit(20 + team, team, 'fahne', 'teamfahne', ...map.flags[team - 1]!, 1.2, T.banner.dry * snow, T.banner.guard), anchored: true, spot: team, back: 0, hurtAt: -99, mem: 0 })),
    camps: map.camps.map(([x, z], i) => ({ ...unit(31 + i, 0, 'lager', 'lager', x, z, 1, T.camp.dry, 0), anchored: true, dry: 0, spot: i, back: T.camp.first, hurtAt: -99, mem: 0 })),
  };
}

export function createArena(options: ArenaOptions, roster: readonly RosterEntry[], seed: string): ArenaState {
  const map = mapOf({ options });
  const s: ArenaState = {
    tick: 0, time: 0, len: options.minutes * 60, rng: seedNumber(seed), options: { minutes: options.minutes, bots: options.bots, ...(map.id === 'marktplatz' ? {} : { map: map.id }) }, over: null, nextId: 100, serial: 0, waves: 0,
    heroes: [], helpers: [], ...makeFixed(options, map), boons: map.boons.map(() => TUNE.boon.first), shots: [], areas: [], walls: [], fx: [], news: [], notes: [], said: {},
    known: [freshKnown(map), freshKnown(map)],
  };
  if (map.event) {
    s.event = freshEvent(map.event.timing[options.minutes]);
    if (map.event.kind === 'kugel') s.ball = null;
    else if (map.event.kind === 'glocken') s.bells = freshBells();
    else s.snowgiant = freshSnowGiant();
  }
  if (map.bakery) s.bakery = freshBakery();
  const slots: { by: string; pick: HeroId | null }[] = [];
  const perTeam = [1, 2].map((team) => {
    const people = roster.filter((r) => r.team === team).slice(0, 3);
    const used: HeroId[] = [];
    const row = people.map((p) => {
      const pick = isHeroId(p.pick) && !used.includes(p.pick) ? p.pick : null;
      if (pick) used.push(pick);
      return { by: p.id, pick };
    });
    while (row.length < 3) row.push({ by: '', pick: null });
    const rest = fillPicks(used, 3 - used.length, s);
    return row.map((r) => ({ by: r.by, pick: r.pick ?? rest.shift()! }));
  });
  slots.push(...perTeam[0]!, ...perTeam[1]!);
  s.heroes = slots.map((p, i) => makeHero(i, p.pick!, p.by, s.options));
  // Wege der Bots: zwei auf dem einen, eine Figur allein auf dem anderen Weg.
  for (const team of [1, 2]) {
    const pair: Lane = nextRandom(s) < 0.5 ? 0 : 1;
    const solo = Math.floor(nextRandom(s) * 3);
    s.heroes.forEach((h) => {
      if (h.team === team) h.brain.lane = map.lanes.length === 1 ? 0 : h.slot % 3 === solo ? ((1 - pair) as Lane) : pair;
    });
  }
  runtimeOf(s);
  return s;
}

/** Wissen eines Teams: Schneemänner und zwei Fahnen (Prozent), dann Lager und Boni. */
export const freshKnown = (map: MapSpec): number[] => [...Array.from({ length: map.snowmen.length + 2 }, () => 100), ...map.camps.map(() => 0), ...map.boons.map(() => 0)];

/** Beitritt und Weggang: Freie Plätze übernimmt der Bot, Neue übernehmen eine Bot-Figur (möglichst die gewünschte). */
export function applyRoster(s: ArenaState, roster: readonly RosterEntry[]): void {
  for (const h of s.heroes) {
    if (h.by && !roster.some((r) => r.id === h.by && r.team === h.team)) {
      h.by = '';
      h.stick = null;
      h.order = { k: 'none' };
      h.autoBuy = true;
      h.autoLevel = true;
      refreshStats(h);
    }
  }
  for (const r of roster) {
    if (s.heroes.some((h) => h.by === r.id)) continue;
    const free = s.heroes.filter((h) => h.team === r.team && !h.by);
    const h = free.find((f) => HERO_IDS[f.hero] === r.pick) ?? free[0];
    if (!h) continue;
    h.by = r.id;
    h.order = { k: 'none' };
    h.autoBuy = true;
    h.autoLevel = true;
    refreshStats(h);
  }
}

/* ---------- Heldinnen und Helden ---------- */

export function sendHome(h: Hero): void {
  const [x, z] = spawnOf(h.team);
  h.x = x;
  h.z = z;
  h.leap = null;
  h.recall = 0;
  h.order = { k: 'none' };
  h.stick = null;
}

function heroThrow(s: ArenaState, h: Hero, t: Unit): void {
  if (inSafe(s, h)) return;
  if (isSnowGiant(h)) {
    h.cd = h.s.every;
    h.act = 0.4;
    h.pause = Math.max(h.pause, 0.22);
    h.tgt = t.id;
    throwBall(s, h, t, h.s.arm, 13, 0, 18);
    return;
  }
  const id = heroDef(h).id;
  let amt = h.s.arm;
  const hidden = hasBuff(h, 'tarnung') || (inBrush(mapOf(s).layout, h.x, h.z) && h.reveal <= 0);
  if (id === 'joker' && hidden) {
    amt *= 1.6;
    fxSparkle(s, h.x, h.z, 4, h.team);
  }
  if (hasBuff(h, 'schwung')) {
    amt *= 1.5;
    dropBuff(h, 'schwung');
  }
  h.throws += 1;
  const splash = id === 'ente' && h.throws % 3 === 0 ? 1.8 : 0;
  dropBuff(h, 'tarnung');
  dropBuff(h, 'pose');
  h.reveal = 1;
  h.cd = h.s.every;
  h.act = 0.3;
  h.pause = Math.max(h.pause, 0.22);
  h.tgt = t.id;
  amt *= moduleOf(h)?.threw?.(s, h, t) ?? 1;
  throwBall(s, h, t, amt, 15, id === 'herzeline' ? 2 : id === 'ente' ? 1 : 0, 8, splash);
}

/** Nächstes Wurfziel in Reichweite: gegnerische Helden zuerst bei gleichem Abstand; Lager nur, wenn schon begonnen. */
function nearFoe(s: ArenaState, h: Hero, range: number): Unit | null {
  let best: Unit | null = null;
  let bestD = Infinity;
  const look = (t: Unit, extra: number): void => {
    const d = reach(h, t);
    if (d > range || !sees(h.team, t) || !isFoe(s, h.team, t)) return;
    const score = d + extra - (t.id === h.tgt ? 1 : 0);
    if (score < bestD) {
      bestD = score;
      best = t;
    }
  };
  for (const t of s.heroes) look(t, 0);
  for (const t of s.helpers) look(t, 1.5);
  for (const t of s.snowmen) look(t, 4);
  for (const t of s.banners) look(t, 3);
  for (const t of s.camps) if (t.id === h.tgt) look(t, 5);
  return best;
}

/** Zwischenziel: bei freier Sicht geradeaus, damit nur auf Umwegen ein Flussfeld nötig ist. */
function headFor(s: ArenaState, h: Hero, x: number, z: number, arrive = 0.25): void {
  const { map } = runtimeOf(s);
  const d = Math.hypot(x - h.x, z - h.z);
  h.arrive = arrive;
  if (d > 6.5 && lineFree(map, h.x, h.z, x, z, 0.4)) {
    h.goal = [h.x + ((x - h.x) / d) * 6, h.z + ((z - h.z) / d) * 6];
    h.arrive = 0.05;
  } else h.goal = d > 6.5 ? [Math.round(x + 0.5) - 0.5, Math.round(z + 0.5) - 0.5] : [x, z];
}

function engage(s: ArenaState, h: Hero, t: Unit): void {
  if (reach(h, t) <= h.s.range) {
    h.goal = null;
    faceTo(h, t.x, t.z, 0.05);
    if (h.cd <= 0) heroThrow(s, h, t);
  } else headFor(s, h, t.x, t.z, h.s.range * 0.6);
}

function heroStep(s: ArenaState, h: Hero, dt: number): void {
  const rt = runtimeOf(s);
  h.goal = null;
  h.ghost = false;
  h.anchored = false;
  h.act = Math.max(0, h.act - dt);
  if (h.wet > 0) {
    h.wet -= dt;
    h.ghost = true;
    h.speed = 7;
    h.goal = atHome(h) ? null : [...spawnOf(h.team)];
    if (h.wet <= 0) {
      h.wet = 0;
      sendHome(h);
      h.ghost = false;
      h.dry = h.max;
      h.puste = h.s.maxPuste;
      h.hurtAt = -99;
    }
    return;
  }
  h.cd = Math.max(0, h.cd - dt);
  h.reveal = Math.max(0, h.reveal - dt);
  // „Fünf Früchte“ lässt die ersten drei Fähigkeiten schneller bereit werden.
  const fruit = 1 + buff(h, 'fruechte');
  for (let i = 0; i < 4; i += 1) h.cds[i] = Math.max(0, h.cds[i]! - dt * (i < 3 ? fruit : 1));
  moduleOf(h)?.step?.(s, h, dt);
  const calm = s.time - h.hurtAt > 6;
  let regen = h.s.regen * (calm ? 2.5 : 1);
  const giant = isSnowGiant(h);
  if (hasBuff(h, 'kakao')) regen += h.max * 0.045;
  if (HERO_IDS[h.hero] !== 'herzeline' && s.heroes.some((o) => o.team === h.team && o.wet <= 0 && HERO_IDS[o.hero] === 'herzeline' && gap(o, h) <= 6)) regen += 3 + o2(s, h);
  const home = atHome(h);
  if (home) {
    regen += h.max * TUNE.homeDry;
    h.homeFor += dt;
    if ((!h.by || h.autoBuy) && h.homeFor > (h.by ? 1.5 : 0.3)) buyAuto(h);
  } else h.homeFor = 0;
  // Der Schneeriese trocknet nicht von selbst.
  if (!giant) h.dry = Math.min(h.max, h.dry + regen * dt);
  h.puste = Math.min(h.s.maxPuste, h.puste + (h.s.pusteRegen + (home ? h.s.maxPuste * 0.25 : 0)) * dt);
  h.cookies += (TUNE.hero.income + h.s.cookies) * dt;
  gainXp(s, h, TUNE.hero.xpIncome * dt);
  if (h.points > 0 && (h.by ? h.autoLevel && s.time - h.waited >= TUNE.autoLevelAfter : true)) spendAuto(h);

  if (h.leap) {
    const l = h.leap;
    l.t += dt;
    const k = Math.min(1, l.t / l.d);
    h.x = l.fx + (l.tx - l.fx) * k;
    h.z = l.fz + (l.tz - l.fz) * k;
    h.act = 0.2;
    if (k >= 1) {
      h.leap = null;
      land(s, h, l);
    }
    return;
  }
  // „Aussetzen“: kurz gar nichts (ein Flug geht noch zu Ende).
  if (hasBuff(h, 'aussetzen')) {
    h.recall = 0;
    return;
  }
  if (h.trail) {
    h.trail.t -= dt;
    h.trail.next -= dt;
    if (h.trail.next <= 0 && h.moving) {
      h.trail.next = 0.35;
      addArea(s, { kind: 'spur', team: h.team, by: h.id, x: h.x, z: h.z, r: 1.2, t: 2.5, eff: { slow: h.trail.v } });
    }
    if (h.trail.t <= 0) h.trail = null;
  }
  if (h.stick) {
    h.stick.t -= dt;
    if (h.stick.t <= 0) h.stick = null;
  }
  if (h.recall > 0) {
    h.recall -= dt;
    if (h.recall <= 0) {
      fxSparkle(s, h.x, h.z, 1, h.team);
      sendHome(h);
      fxSparkle(s, h.x, h.z, 1, h.team);
    }
    return;
  }
  h.pause = Math.max(0, h.pause - dt);
  if (h.stick) {
    if (h.pause > 0) return;
    const { dx, dz } = h.stick;
    // An Hindernissen in kleinen Winkeln vorbeirutschen.
    for (const a of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const vx = dx * Math.cos(a) - dz * Math.sin(a);
      const vz = dx * Math.sin(a) + dz * Math.cos(a);
      if (!lineFree(rt.map, h.x, h.z, h.x + vx * 0.7, h.z + vz * 0.7, 0.3)) continue;
      h.goal = [h.x + vx * 0.9, h.z + vz * 0.9];
      h.arrive = 0.02;
      h.speed = h.s.speed * Math.min(1, Math.hypot(dx, dz)) * Math.max(0.35, Math.cos(a));
      return;
    }
    return;
  }
  const o = h.order;
  if (o.k === 'target') {
    const t = rt.byId.get(o.id);
    // Wer im Nebel verschwindet, ist als Ziel verloren; feste Dinge kennt man auch so.
    if (!t || !isFoe(s, h.team, t) || (!sees(h.team, t) && t.sort !== 'schneemann' && t.sort !== 'fahne' && t.sort !== 'lager')) h.order = { k: 'none' };
    else if (h.pause > 0) return;
    else {
      engage(s, h, t);
      return;
    }
  }
  if (h.pause > 0) return;
  if (o.k === 'move') {
    if (Math.hypot(o.x - h.x, o.z - h.z) < 0.35 || (h.stuck ?? 0) > 1.5) h.order = { k: 'none' };
    else headFor(s, h, o.x, o.z);
    return;
  }
  if (o.k === 'advance') {
    const t = nearFoe(s, h, h.s.range + 1.5);
    if (t) engage(s, h, t);
    else if (Math.hypot(o.x - h.x, o.z - h.z) < 0.6 || (h.stuck ?? 0) > 1.5) h.order = { k: 'none' };
    else headFor(s, h, o.x, o.z);
    return;
  }
  // Wer steht, wirft von selbst auf Gegner in Reichweite (nicht getarnt).
  if (h.cd <= 0 && !hasBuff(h, 'tarnung')) {
    const t = nearFoe(s, h, h.s.range);
    if (t) {
      faceTo(h, t.x, t.z, 0.05);
      heroThrow(s, h, t);
    }
  }
}
/** Herzelines Wärme wächst mit ihrer Stufe. */
const o2 = (s: ArenaState, h: Hero): number => 0.7 * (s.heroes.find((o) => o.team === h.team && HERO_IDS[o.hero] === 'herzeline')?.level ?? 0);

/* ---------- Helfer, Schneemänner, Lager ---------- */

function spawnWave(s: ArenaState): void {
  s.waves += 1;
  const n = s.waves;
  const map = mapOf(s);
  // Beide Teams und Wege abwechselnd, damit keine Seite in der Reihenfolge vorn liegt.
  for (const lane of map.lanes.map((_, i) => i as Lane)) {
    for (const team of n % 2 ? ([1, 2] as const) : ([2, 1] as const)) {
      const sx = team === 1 ? 1 : -1;
      const line = map.lanes[lane]!;
      const [bx, bz] = team === 1 ? line[0]! : line[line.length - 1]!;
      const zs = lane === 0 ? -1 : 1;
      const count = (n % 3 === 0 ? 4 : 3) + map.waveExtra;
      for (let i = 0; i < count; i += 1) {
        if (s.helpers.length >= TUNE.maxHelpers) break;
        const sled = i === 3 && n % 3 === 0;
        const T = sled ? TUNE.sledge : TUNE.helper;
        const x = bx + sx * (1.2 - i * 0.55);
        const z = bz + zs * (3.4 - i * 0.9);
        const h: Helper = { ...unit(nextId(s), team, 'helfer', sled ? 'schlitten' : 'baeuerchen', x, z, sled ? 0.5 : 0.35, T.dry + T.dryUp * n, 0), lane, wp: 1, life: 0, amt: T.arm + T.armUp * n, by: 0 };
        h.speed = T.speed;
        s.helpers.push(h);
      }
    }
  }
}

const wayPoint = (s: ArenaState, h: Helper): readonly [number, number] => {
  const map = mapOf(s);
  const line = map.lanes[h.lane]!;
  if (h.wp >= line.length - 1) return map.flags[h.team === 1 ? 1 : 0];
  return line[h.team === 1 ? h.wp : line.length - 1 - h.wp]!;
};

function helperStep(s: ArenaState, h: Helper, dt: number): void {
  h.goal = null;
  h.act = Math.max(0, h.act - dt);
  if (h.sort === 'doppel') {
    h.life -= dt;
    if (h.life <= 0 || h.dry <= 0) burst(s, h);
    return;
  }
  const rt = runtimeOf(s);
  const sled = h.kind === 1;
  // Der Riesen-Mutschelmann kümmert sich nur um Schneemänner und Fahne und zerbröselt mit der Zeit.
  const giant = isGiant(h);
  const T = giant ? TUNE.bakery.giant : sled ? TUNE.sledge : TUNE.helper;
  if (giant) {
    h.life -= dt;
    if (h.life <= 0) {
      h.dry = 0;
      fxSparkle(s, h.x, h.z, 1, h.team);
      return;
    }
  }
  const slow = buff(h, 'langsam');
  h.speed = hasBuff(h, 'schreck') || hasBuff(h, 'fest') ? 0 : T.speed * (1 - slow) * (1 + buff(h, 'flott')) * (hasBuff(h, 'wirr') ? 0.5 : 1);
  h.cd = Math.max(0, h.cd - dt);
  let t = h.tgt ? rt.byId.get(h.tgt) : undefined;
  if (t && (!isFoe(s, h.team, t) || !sees(h.team, t) || reach(h, t) > T.range + 2)) t = undefined;
  if ((s.tick + h.id) % 6 === 0 || (!t && h.tgt)) {
    let best: Unit | undefined;
    let bestD = T.range + 1.5;
    const look = (u: Unit, extra: number): void => {
      if (u.team === h.team || u.team === 0) return;
      const d = reach(h, u) + extra;
      if (d < bestD && isFoe(s, h.team, u) && sees(h.team, u)) {
        bestD = d;
        best = u;
      }
    };
    if (!giant) for (const u of s.helpers) look(u, sled ? 1.5 : 0);
    for (const u of s.snowmen) look(u, sled ? 0 : 0.5);
    for (const u of s.banners) look(u, 0);
    if (!giant) for (const u of s.heroes) look(u, 1.4);
    t = best ?? t;
  }
  h.tgt = t?.id ?? 0;
  if (t) {
    if (reach(h, t) <= T.range) {
      faceTo(h, t.x, t.z, dt);
      if (h.cd <= 0 && !hasBuff(h, 'wirr') && !hasBuff(h, 'schreck') && !inSafe(s, h)) {
        h.cd = T.every;
        h.act = 0.3;
        throwBall(s, h, t, h.amt, 11, giant ? 5 : 0, giant ? 18 : sled ? 11 : 6);
      }
    } else {
      h.goal = t.sort === 'held' || t.sort === 'helfer' ? [t.x, t.z] : wayPoint(s, h);
      h.arrive = 0.5;
    }
    return;
  }
  const w = wayPoint(s, h);
  if (h.wp < 5 && gap(h, { x: w[0], z: w[1] }) < 2.8) h.wp += 1;
  h.goal = wayPoint(s, h);
  h.arrive = 0.5;
}

function burst(s: ArenaState, d: Helper): void {
  d.dry = 0;
  d.life = 0;
  fxConfetti(s, d.x, d.z, 2.2, d.team);
  const src = s.heroes.find((h) => h.id === d.by) ?? null;
  for (const t of skillTargets(s, d.team)) if (reach(d, t) <= 2.2) skillHit(s, t, d.amt, { slow: 0.3, slowT: 1 }, src);
}

function snowmanStep(s: ArenaState, f: Fixed, dt: number): void {
  if (f.dry <= 0) return;
  const T = TUNE.snowman;
  f.cd = Math.max(0, f.cd - dt);
  f.act = Math.max(0, f.act - dt);
  const rt = runtimeOf(s);
  let t = f.tgt ? rt.byId.get(f.tgt) : undefined;
  if (t && (!isFoe(s, f.team, t) || !sees(f.team, t) || reach(f, t) > T.range)) t = undefined;
  // Wer hier Freunde nass macht, wird zuerst beworfen.
  const cheeky = s.heroes.find((h) => h.team !== f.team && s.time - h.naughty < 1.2 && isFoe(s, f.team, h) && sees(f.team, h) && reach(f, h) <= T.range && s.heroes.some((o) => o.team === f.team && s.time - o.hurtBy[h.slot % 3]! < 1.2 && gap(o, f) < T.range + 4));
  if (cheeky) t = cheeky;
  else if (!t || (t.sort === 'held' && (s.tick + f.id) % 10 === 0)) {
    let best: Unit | undefined;
    let bestD = Infinity;
    const look = (u: Unit, extra: number): void => {
      const d = reach(f, u);
      if (d > T.range || !isFoe(s, f.team, u) || !sees(f.team, u)) return;
      if (d + extra < bestD) {
        bestD = d + extra;
        best = u;
      }
    };
    for (const u of s.helpers) look(u, u.sort === 'doppel' ? -5 : 0);
    for (const u of s.heroes) look(u, 20);
    t = best;
  }
  if ((t?.id ?? 0) !== f.tgt) {
    f.tgt = t?.id ?? 0;
    f.mem = 0;
  }
  if (!t) return;
  faceTo(f, t.x, t.z, dt);
  if (f.cd > 0) return;
  f.cd = T.every;
  f.act = 0.35;
  let amt = T.arm + T.armUp * s.time;
  if (t.sort === 'held' && !isSnowGiant(t)) {
    amt *= Math.min(T.streakMax, 1 + T.streak * f.mem);
    f.mem += 1;
  } else if (t.kind === 0) amt *= 1.1;
  throwBall(s, f, t, amt, 13, 0, 18);
}

function campStep(s: ArenaState, c: Fixed, dt: number): void {
  if (c.dry <= 0) {
    c.back -= dt;
    if (c.back <= 0) {
      c.back = 0;
      c.max = TUNE.camp.dry + (TUNE.camp.dryUp * s.time) / 60;
      c.dry = c.max;
      c.tgt = 0;
      c.mem = 0;
    }
    return;
  }
  c.cd = Math.max(0, c.cd - dt);
  c.act = Math.max(0, c.act - dt);
  if (s.time - c.hurtAt > 5) {
    c.dry = Math.min(c.max, c.dry + c.max * 0.2 * dt);
    c.mem = 0;
    return;
  }
  const t = runtimeOf(s).byId.get(c.mem);
  if (!t || !isUp(t) || reach(c, t) > TUNE.camp.range + 1.5) return;
  faceTo(c, t.x, t.z, dt);
  if (c.cd > 0) return;
  c.cd = TUNE.camp.every;
  c.act = 0.35;
  throwBall(s, c, t, TUNE.camp.arm * (1 + s.time / 400), 11, 0, 9);
}

/* ---------- Würfe und Flächen ---------- */

function shotStep(s: ArenaState, p: Shot, dt: number): boolean {
  const rt = runtimeOf(s);
  const src = rt.byId.get(p.by) ?? null;
  const step = p.speed * dt;
  if (p.home) {
    const t = rt.byId.get(p.home);
    if (!t || !isUp(t)) return false;
    const d = gap(p, t);
    // Wer inzwischen weit weg ist (Heimweg, Rochade), wird nicht quer über den Platz verfolgt.
    if (d > 14) return false;
    p.left -= step;
    if (d > step + t.r * 0.5 && p.left > 0) {
      p.x += ((t.x - p.x) / d) * step;
      p.z += ((t.z - p.z) / d) * step;
      return true;
    }
    if (!src && t.sort !== 'held' && t.sort !== 'helfer') return false;
    // Der Werfer kann schon weg sein; der Schneeball kommt trotzdem an.
    soak(s, t, p.amt, src ?? { ...t, id: 0, sort: 'helfer', kind: 0, team: p.team }, false);
    if (p.splash > 0) {
      fxSplash(s, t.x, t.z, p.splash, p.team, 1);
      for (const o of skillTargets(s, p.team)) if (o !== t && gap(o, t) <= p.splash + o.r) skillHit(s, o, p.amt * 0.5, {}, src as Hero | null);
    }
    return false;
  }
  p.x += p.dx * step;
  p.z += p.dz * step;
  p.left -= step;
  const hero = src && src.sort === 'held' ? (src as Hero) : null;
  for (const t of skillTargets(s, p.team)) {
    if (p.hits.includes(t.id) || gap(p, t) > p.r + t.r) continue;
    let amt = p.amt;
    if (p.fan) for (const o of s.shots) if (o !== p && o.fan === p.fan && o.hits.includes(t.id)) amt = p.amt / 3;
    p.hits.push(t.id);
    // Breite Wellen schieben zur Seite weg und mit, schmale nur mit.
    const cross = (t.x - p.x) * p.dz - (t.z - p.z) * p.dx;
    const out = p.r > 1.4 ? Math.sign(cross || 1) * 0.6 : 0;
    skillHit(s, t, amt, p.eff, hero, p.dx + p.dz * out, p.dz - p.dx * out);
    fxSplash(s, t.x, t.z, 0.8, p.team, p.look === 1 ? 1 : 0);
    if (!p.pierce) {
      if (p.fan) {
        // Der Fächer merkt sich Treffer, bis alle Karten gelandet sind.
        p.left = 0;
      }
      emit(s, p.team, [[p.x, p.z]], [FX.stop, p.id, t10(p.x), t10(p.z)]);
      return false;
    }
  }
  // Würfel und Karten prallen an Hecken ab, Wellen und der Riesenwürfel rollen darüber.
  if (!p.pierce && !lineFree(rt.map, p.x, p.z, p.x, p.z, 0.05)) {
    if (p.bounce && hero && moduleOf(hero)?.bounce?.(s, p, step)) return p.left > 0;
    fxSplash(s, p.x, p.z, 0.6, p.team, 0);
    emit(s, p.team, [[p.x, p.z]], [FX.stop, p.id, t10(p.x), t10(p.z)]);
    return false;
  }
  return p.left > 0;
}

function inLine(a: Area, x: number, z: number, extra: number): boolean {
  const lx = a.x2 - a.x;
  const lz = a.z2 - a.z;
  const len = Math.hypot(lx, lz) || 1;
  const k = Math.max(0, Math.min(1, ((x - a.x) * lx + (z - a.z) * lz) / (len * len)));
  return Math.hypot(a.x + lx * k - x, a.z + lz * k - z) <= a.r + extra;
}

function shuffleFoes(s: ArenaState, a: Area, hero: Hero | null): void {
  const foes = s.heroes.filter((h) => h.team !== a.team && h.wet <= 0 && !h.leap && !hasBuff(h, 'festung') && !isSnowGiant(h) && Math.hypot(h.x - a.x, h.z - a.z) <= a.r + 0.4);
  const spots = foes.map((h) => [h.x, h.z] as const);
  // Wer allein im Kreis steht, landet auf der anderen Seite des Jokers.
  if (foes.length === 1) [foes[0]!.x, foes[0]!.z] = landing(s, 2 * a.x - foes[0]!.x, 2 * a.z - foes[0]!.z);
  else {
    const turn = 1 + Math.floor(nextRandom(s) * (foes.length - 1));
    foes.forEach((h, i) => ([h.x, h.z] = spots[(i + turn) % spots.length]!));
  }
  fxConfetti(s, a.x, a.z, a.r, a.team);
  for (const h of foes) fxSparkle(s, h.x, h.z, 4, a.team);
  for (const t of skillTargets(s, a.team)) if (Math.hypot(t.x - a.x, t.z - a.z) <= a.r + 0.4) skillHit(s, t, a.amt, a.eff, hero);
}

function areaStep(s: ArenaState, a: Area, dt: number): boolean {
  a.t -= dt;
  const src = (s.heroes.find((h) => h.id === a.by) as Hero | undefined) ?? null;
  const own = areaStepOf(a.kind);
  if (own) return own(s, a, dt, src);
  if (WARN_AREAS.includes(a.kind)) {
    if (a.t > 0) return true;
    if (a.kind === 'mischen') shuffleFoes(s, a, src);
    else {
      for (const t of skillTargets(s, a.team)) if (Math.hypot(t.x - a.x, t.z - a.z) <= a.r + t.r * 0.6) skillHit(s, t, a.amt, a.eff, src);
      if (a.kind === 'konfetti') fxConfetti(s, a.x, a.z, a.r, a.team);
      else fxSplash(s, a.x, a.z, a.r, a.team, a.kind === 'platscher' ? 1 : 0);
    }
    return false;
  }
  if (a.kind === 'festung' && src) {
    if (src.wet > 0) return false;
    a.x = src.x;
    a.z = src.z;
  }
  a.beat -= dt;
  if (a.beat > 0) return a.t > 0;
  a.beat += 0.25;
  const near = (u: Unit): boolean => (a.kind === 'rutsche' ? inLine(a, u.x, u.z, 0.2) : Math.hypot(u.x - a.x, u.z - a.z) <= a.r + 0.2);
  for (const u of s.heroes) {
    if (u.wet > 0 || !near(u)) continue;
    if (u.team === a.team) {
      if (a.amt > 0) dryUp(s, u, a.amt * 0.25, src);
      if (a.kind === 'teppich') addBuff(u, 'flott', 0.4, 0.25);
      if (a.kind === 'rutsche') addBuff(u, 'flott', 0.4, a.v);
    } else if (a.kind === 'festung') addBuff(u, 'langsam', 0.4, 0.3);
    else if (a.kind === 'teppich') addBuff(u, 'langsam', 0.4, 0.15);
    else if (a.eff.slow) addBuff(u, 'langsam', 0.5, a.eff.slow);
  }
  for (const u of s.helpers) {
    if (!near(u)) continue;
    if (u.team !== a.team && a.eff.slow) addBuff(u, 'langsam', 0.5, a.eff.slow);
    else if (u.team === a.team && a.kind === 'rutsche') addBuff(u, 'flott', 0.4, a.v);
    else if (u.team === a.team && a.amt > 0) dryUp(s, u, a.amt * 0.12, null);
  }
  return a.t > 0;
}

/* ---------- Ein Schritt ---------- */

function buffStep(u: Unit, dt: number): void {
  if (u.buffs.length === 0) return;
  for (const b of u.buffs) b.t -= dt;
  if (u.buffs.some((b) => b.t <= 0)) u.buffs = u.buffs.filter((b) => b.t > 0);
}

/** Durchläuft die Liste je Schritt vor- oder rückwärts, damit keine Seite immer zuerst dran ist. */
function fair<T>(s: ArenaState, list: readonly T[], run: (item: T) => void): void {
  if (s.tick % 2) for (let i = 0; i < list.length; i += 1) run(list[i]!);
  else for (let i = list.length - 1; i >= 0; i -= 1) run(list[i]!);
}

function remember(s: ArenaState): void {
  const rt = runtimeOf(s);
  const map = mapOf(s);
  const fixed = map.snowmen.length + 2;
  for (const team of [1, 2] as const) {
    const k = s.known[team - 1]!;
    [...s.snowmen, ...s.banners].forEach((f, i) => {
      if (f.team === team || sees(team, f) || f.dry <= 0) k[i] = Math.ceil((100 * f.dry) / f.max);
    });
    s.camps.forEach((c, i) => {
      if (sees(team, c)) k[fixed + i] = c.dry > 0 ? 1 : 0;
    });
    map.boons.forEach((b, i) => {
      if (rt.vision[team - 1]![(Math.floor(b.z) + 36) * 72 + Math.floor(b.x) + 36] === 2) k[fixed + map.camps.length + i] = s.boons[i]! <= 0 ? 1 : 0;
    });
  }
}

export function tickArena(s: ArenaState, dt: number): void {
  if (s.over) return;
  const rt = runtimeOf(s);
  const before = isThaw(s);
  s.tick += 1;
  s.time += dt;
  if (!before && isThaw(s)) news(s, 'tauwetter', 0);
  if (s.time >= TUNE.firstWave + s.waves * TUNE.waveEvery) spawnWave(s);
  reindex(s, rt);
  if (s.tick % 5 === 0) refreshVision(s, rt);
  refreshVisible(s, rt);
  if (s.tick % 5 === 0) remember(s);

  for (const h of s.heroes) {
    buffStep(h, dt);
    refreshStats(h);
  }
  for (const h of s.helpers) buffStep(h, dt);
  for (const c of s.camps) buffStep(c, dt);
  fair(s, s.heroes, (h) => {
    if (!h.by) think(s, h);
  });
  fair(s, s.heroes, (h) => heroStep(s, h, dt));
  fair(s, [...s.helpers], (h) => {
    if (h.dry > 0 || h.sort === 'doppel') helperStep(s, h, dt);
  });
  fair(s, s.snowmen, (f) => snowmanStep(s, f, dt));
  for (const f of s.banners) if (s.time - f.hurtAt > 6) f.dry = Math.min(f.max, f.dry + TUNE.banner.regen * dt);
  for (const c of s.camps) campStep(s, c, dt);
  boonStep(s, dt);
  ovenStep(s, dt);

  // Rückwärts bzw. vorwärts wirken lassen, dann aufräumen; Fächer behalten ihre Treffer, bis alle Karten weg sind.
  const gone = new Set<Shot>();
  fair(s, [...s.shots], (p) => {
    if (p.fan && p.left <= 0) return;
    if (!shotStep(s, p, dt)) {
      p.left = 0;
      if (!p.fan) gone.add(p);
    }
  });
  s.shots = s.shots.filter((p) => !gone.has(p) && !(p.fan && p.left <= 0 && !s.shots.some((o) => o.fan === p.fan && o.left > 0)));
  s.areas = s.areas.filter((a) => areaStep(s, a, dt));
  if (s.walls.length > 0) {
    for (const w of s.walls) {
      w.t -= dt;
      if (w.t <= 0) for (const c of w.cells) if (!s.walls.some((o) => o !== w && o.t > 0 && o.cells.includes(c))) setBlocked(rt.map, c % 72, Math.floor(c / 72), false);
    }
    s.walls = s.walls.filter((w) => w.t > 0);
  }
  if (s.helpers.some((h) => h.dry <= 0)) s.helpers = s.helpers.filter((h) => h.dry > 0);

  steerStep(rt.map, rt.flows, bodies(s), dt, rt.grid);
  if (s.things) stepThings(s, dt);
  // Nach dem Laufen, damit niemand in der Kugel stecken bleibt.
  const spec = mapOf(s).event;
  if (spec && s.event && !s.over) stepEvent(s, s.event, spec.timing[s.options.minutes], spec.kind === 'kugel' ? BALL_RULES : spec.kind === 'glocken' ? BELL_RULES : SNOWGIANT_RULES, dt);
  if (s.bells && !s.over) stepSlides(s, dt);
  if (s.bakery && !s.over) stepBakery(s, dt);
  if (s.snowgiant && !s.over) stepSnowGiant(s, dt);

  s.fx = s.fx.filter((f) => s.time - f.at < 0.8);
  s.news = s.news.filter((f) => s.time - f.at < 3);
  s.notes = s.notes.filter((f) => s.time - f.at < 5);
  if (!s.over && s.time >= s.len) s.over = verdict(s);
}

function bodies(s: ArenaState): Unit[] {
  const out: Unit[] = [];
  const add = (u: Unit): void => {
    if (u.sort === 'held' && (u as Hero).leap) return;
    out.push(u);
  };
  if (s.tick % 2) {
    s.heroes.forEach(add);
    s.helpers.forEach(add);
  } else {
    for (let i = s.helpers.length - 1; i >= 0; i -= 1) add(s.helpers[i]!);
    for (let i = 5; i >= 0; i -= 1) add(s.heroes[i]!);
  }
  for (const c of s.camps) if (c.dry > 0) out.push(c);
  return out;
}

function boonStep(s: ArenaState, dt: number): void {
  mapOf(s).boons.forEach((b, i) => {
    if (s.boons[i]! > 0) {
      s.boons[i] = Math.max(0, s.boons[i]! - dt);
      return;
    }
    let taker: Hero | null = null;
    for (const h of s.heroes) if (h.wet <= 0 && !h.leap && gap(h, b) < 1.2 && (!taker || gap(h, b) < gap(taker, b))) taker = h;
    if (!taker) return;
    s.boons[i] = TUNE.boon.back;
    if (b.kind === 'punsch') addBuff(taker, 'punsch', TUNE.boon.punsch, 0.3);
    else addBuff(taker, 'kakao', TUNE.boon.kakao, 1);
    fxRing(s, b.x, b.z, 1.6, 0.5, 1, taker.team);
  });
}

/** Der Ofen des anderen Teams taut Schnee vom Dach: Wer dort eindringt, wird schnell nass. */
function ovenStep(s: ArenaState, dt: number): void {
  if (s.tick % 10 !== 0) return;
  for (const h of s.heroes) {
    if (h.wet > 0 || h.leap) continue;
    const other = h.team === 1 ? 2 : 1;
    if (!atHome({ x: h.x, z: h.z, team: other })) continue;
    fxSplash(s, h.x, h.z, 1, other, 1);
    soak(s, h, 90 * dt * 20 * 0.5, null, true);
  }
}

function verdict(s: ArenaState): NonNullable<ArenaState['over']> {
  const f = flagsOf(s, 1) - flagsOf(s, 2);
  if (f !== 0) return { winner: f > 0 ? 1 : 2, why: 'fahnen' };
  const k = snowOf(s, 1) - snowOf(s, 2);
  if (k !== 0) return { winner: k > 0 ? 1 : 2, why: 'schneekraft' };
  return { winner: 0, why: 'gleich' };
}


export { flagsOf, snowOf };
