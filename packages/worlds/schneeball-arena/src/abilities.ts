import { nextRandom, yawOf } from '@brett-und-blatt/strategie/light';
import { FX, addArea, addBuff, addShot, buff, buildWall, dropBuff, dryUp, emit, fxDice, fxHearts, fxRing, fxSparkle, fxSplash, gap, hasBuff, heroDef, isUp, landing, moduleOf, reach, runtimeOf, sees, skillHit, t10 } from './core';
import { castSnowGiant, isSnowGiant, snowGiantProblem } from './snowgiant';
import { LOOK, type CastAim, type LineOptions, type SlotIndex } from './helden/types';
import { SLOTS, abilityValue, knightSpots, type AbilityDef } from './heroes';
import { BOT_TUNE } from './tuning';
import type { ArenaState, Hero, Leap, Unit } from './types';

/* Wirkung der Fähigkeiten. `castAbility` prüft Rang, Abklingzeit, Puste und Reichweite selbst. */

export type { CastAim } from './helden/types';

export const LEAP_SECONDS = 0.38;

/** Warum eine Fähigkeit gerade nicht geht (`null` = geht). */
export function castProblem(h: Hero, slot: number, s?: ArenaState): 'rang' | 'nass' | 'wirr' | 'zeit' | 'puste' | 'ort' | null {
  if (isSnowGiant(h)) return snowGiantProblem(s, slot);
  const def = heroDef(h).abilities[SLOTS[slot]!];
  const rank = h.ranks[slot]!;
  if (rank <= 0) return 'rang';
  if (h.wet > 0) return 'nass';
  if (hasBuff(h, 'wirr') || hasBuff(h, 'aussetzen') || h.leap) return 'wirr';
  if (h.cds[slot]! > 0) return 'zeit';
  if (h.puste < def.cost[rank - 1]!) return 'puste';
  if (s && moduleOf(h)?.blocked?.(s, h, slot)) return 'ort';
  return null;
}

/** Alle Gegner (auch Lager), auf die Fähigkeiten wirken. */
export function skillTargets(s: ArenaState, team: number): Unit[] {
  const out: Unit[] = [];
  for (const h of s.heroes) if (h.team !== team && h.wet <= 0 && !h.leap) out.push(h);
  for (const h of s.helpers) if (h.team !== team && h.dry > 0) out.push(h);
  for (const c of s.camps) if (c.dry > 0) out.push(c);
  return out;
}

/** Ohne Zielangabe: nächster sichtbarer Gegner in Reichweite, Held vor Helfer, sonst nach vorn. */
function autoAim(s: ArenaState, h: Hero, def: AbilityDef): [number, number] {
  let best: Unit | null = null;
  let bestD = Infinity;
  const span = Math.max(def.range, 4) + 1;
  for (const t of skillTargets(s, h.team)) {
    if (!sees(h.team, t)) continue;
    const d = gap(h, t);
    if (d > span) continue;
    const score = d + (t.sort === 'held' ? 0 : t.sort === 'lager' ? 24 : 12);
    if (score < bestD) {
      bestD = score;
      best = t;
    }
  }
  if (best) return [best.x, best.z];
  const far = Math.min(def.range || 1, 5);
  return [h.x + Math.sin(h.yaw) * far, h.z + Math.cos(h.yaw) * far];
}

function roll(s: ArenaState): number {
  let p = 1 + Math.floor(nextRandom(s) * 6);
  if (p <= 2) p = 1 + Math.floor(nextRandom(s) * 6);
  return p;
}

/** Bester Freund für Herzkarte und Rochade: der nasseste in Reichweite. */
export function pickFriend(s: ArenaState, h: Hero, range: number, id: number | undefined): Hero | null {
  const ok = (f: Hero): boolean => f !== h && f.team === h.team && isUp(f) && !f.leap && gap(f, h) <= range + 0.5;
  const wish = s.heroes.find((f) => f.id === id);
  if (wish && ok(wish)) return wish;
  if (id === h.id) return null;
  let best: Hero | null = null;
  for (const f of s.heroes) if (ok(f) && (!best || f.dry / f.max < best.dry / best.max)) best = f;
  return best;
}

/** Beginnt einen Rösselsprung Richtung (gx, gz). */
export function knightLeap(s: ArenaState, h: Hero, gx: number, gz: number, slot: 0 | 3, rank: number, left: number): void {
  const spots = knightSpots(h.x, h.z);
  let best = spots[0]!;
  let bestD = Infinity;
  for (const p of spots) {
    if (Math.abs(p[0]) > 35 || Math.abs(p[1]) > 35) continue;
    const d = Math.hypot(p[0] - gx, p[1] - gz);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  startLeap(h, landing(s, best[0], best[1]), slot, rank, left, gx, gz);
}

export function startLeap(h: Hero, to: readonly [number, number], slot: Leap['slot'], rank: number, left: number, gx: number, gz: number, seconds = slot === 1 ? 0.2 : LEAP_SECONDS): void {
  h.leap = { fx: h.x, fz: h.z, tx: to[0], tz: to[1], t: 0, d: seconds, slot, rank, left, gx, gz };
  h.yaw = yawOf(to[0] - h.x, to[1] - h.z);
}

const factor = (h: Hero): number => (h.by ? 1 : BOT_TUNE[h.bot].craft);
/** Zahl der Fähigkeit mit Geschick; Nässe und Trocknen tragen das Handicap der Bots. */
export function power(h: Hero, slot: number, key: string, rank = h.ranks[slot]!): number {
  return abilityValue(heroDef(h).abilities[SLOTS[slot]!], key, rank, h.s.craft) * (key === 'langsam' || key === 'flott' || key === 'takt' || key === 'blind' || key === 'tempo' ? 0.01 : key === 'zeit' || key === 'wirr' ? 1 : factor(h));
}

/** Landung nach einem Sprung: Platscher, Schwung und gegebenenfalls der nächste Sprung. */
export function land(s: ArenaState, h: Hero, leap: Leap): void {
  if (leap.hop) return;
  const own = moduleOf(h);
  if (own) return own.land?.(s, h, leap);
  if (leap.slot === 1) return;
  const slot = leap.slot;
  const def = heroDef(h).abilities[SLOTS[slot]!];
  const amt = power(h, slot, 'nass', leap.rank);
  fxSplash(s, h.x, h.z, def.size, h.team, 0);
  for (const t of skillTargets(s, h.team)) if (reach(h, t) <= def.size) skillHit(s, t, amt, { slow: 0.3, slowT: 0.9 }, h);
  addBuff(h, 'schwung', 5, 0.5);
  if (leap.left > 0) knightLeap(s, h, leap.gx, leap.gz, 3, leap.rank, leap.left - 1);
}

export function castAbility(s: ArenaState, h: Hero, slot: number, aim: CastAim): boolean {
  if (s.over) return false;
  if (isSnowGiant(h)) return castSnowGiant(s, h, slot, aim);
  if (castProblem(h, slot, s)) return false;
  const def = heroDef(h).abilities[SLOTS[slot]!];
  const rank = h.ranks[slot]!;
  const P = (key: string): number => power(h, slot, key, rank);
  let x: number;
  let z: number;
  const wish = aim.id === undefined ? undefined : runtimeOf(s).byId.get(aim.id);
  if (aim.x !== undefined && aim.z !== undefined) [x, z] = [aim.x, aim.z];
  else if (wish && wish.team !== h.team && sees(h.team, wish)) [x, z] = [wish.x, wish.z];
  else [x, z] = autoAim(s, h, def);
  let dx = x - h.x;
  let dz = z - h.z;
  let dist = Math.hypot(dx, dz);
  if (dist < 0.05) {
    dx = Math.sin(h.yaw);
    dz = Math.cos(h.yaw);
    dist = 1;
    if (def.aim !== 'punkt') [x, z] = [h.x + dx, h.z + dz];
  }
  dx /= dist;
  dz /= dist;
  if (def.aim === 'punkt' && Math.hypot(x - h.x, z - h.z) > def.range) {
    // Zu weit gezielt: Die Wirkung landet am Rand der Reichweite.
    x = h.x + dx * def.range;
    z = h.z + dz * def.range;
  }
  // Geblendet zielt man daneben.
  if (def.aim !== 'selbst' && def.aim !== 'freund' && hasBuff(h, 'geblendet')) {
    const turn = (nextRandom(s) < 0.5 ? -1 : 1) * buff(h, 'geblendet') * 0.7;
    const [rx, rz] = [x - h.x, z - h.z];
    [x, z] = [h.x + rx * Math.cos(turn) - rz * Math.sin(turn), h.z + rx * Math.sin(turn) + rz * Math.cos(turn)];
    const l = Math.hypot(rx, rz) || 1;
    [dx, dz] = [(x - h.x) / l, (z - h.z) / l];
  }
  x = Math.max(-35.5, Math.min(35.5, x));
  z = Math.max(-35.5, Math.min(35.5, z));

  h.puste -= def.cost[rank - 1]!;
  h.cds[slot] = def.cooldown[rank - 1]! * (1 - h.s.haste / 100);
  h.recall = 0;
  h.act = 0.35;
  h.pause = Math.max(h.pause, 0.18);
  if (def.aim !== 'selbst') h.yaw = yawOf(dx, dz);
  const id = heroDef(h).id;
  const own = moduleOf(h);
  const key = `${id}-${def.slot}`;
  dropBuff(h, 'pose');
  if (key !== 'joker-e' && !own?.quiet?.includes(slot as SlotIndex)) {
    dropBuff(h, 'tarnung');
    h.reveal = 1;
  }
  // Heimliche Fähigkeiten erfährt nur das eigene Team.
  emit(s, h.team, own?.secret?.includes(slot as SlotIndex) ? [] : [[h.x, h.z]], [FX.cast, h.id, slot, t10(x), t10(z)]);

  /** Wirft etwas geradeaus, dem man ausweichen kann. */
  const line = (look: number, speed: number, amt: number, over: LineOptions & { fan?: number } = {}) => {
    const yaw = yawOf(dx, dz) + (over.yaw ?? 0);
    const vx = Math.sin(yaw);
    const vz = Math.cos(yaw);
    const shot = addShot(s, { team: h.team, by: h.id, look, x: h.x, z: h.z, dx: vx, dz: vz, speed, left: over.left ?? def.range, r: over.r ?? def.size / 2, amt, pierce: over.pierce ?? false, fan: over.fan ?? 0, eff: { push: over.push, slow: over.slow, slowT: over.slowT, fest: over.fest, weich: over.weich } });
    const far = over.left ?? def.range;
    const ex = h.x + vx * far;
    const ez = h.z + vz * far;
    if (look === LOOK.wasser) emit(s, h.team, [[h.x, h.z], [(h.x + ex) / 2, (h.z + ez) / 2], [ex, ez]], [FX.wave, 0, t10(h.x), t10(h.z), t10(ex), t10(ez), t10(def.size), Math.round((far / speed) * 10)]);
    else emit(s, h.team, [[h.x, h.z], [(h.x + ex) / 2, (h.z + ez) / 2], [ex, ez]], [FX.throw, look, t10(h.x), t10(h.z), t10(ex), t10(ez), Math.round((far / speed) * 100), h.team, over.size ?? 14, shot.id]);
    return shot;
  };

  if (own) own.cast({ s, h, slot: slot as SlotIndex, rank, def, aim, x, z, dx, dz, P, line });
  switch (key) {
    case 'roessel-q':
      knightLeap(s, h, x, z, 0, rank, 0);
      break;
    case 'roessel-r':
      knightLeap(s, h, x, z, 3, rank, 2);
      break;
    case 'roessel-w': {
      const yaw = yawOf(dx, dz);
      const amt = P('nass');
      for (const t of skillTargets(s, h.team)) {
        const d = gap(h, t);
        if (d - t.r > def.range) continue;
        let off = Math.abs(yawOf(t.x - h.x, t.z - h.z) - yaw);
        if (off > Math.PI) off = Math.PI * 2 - off;
        if (off <= def.size + Math.asin(Math.min(1, t.r / Math.max(d, 0.4)))) skillHit(s, t, amt, { slow: P('langsam'), slowT: 1.5 }, h);
      }
      emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * def.range), t10(h.z + dz * def.range), 30, 4]);
      break;
    }
    case 'roessel-e':
      addBuff(h, 'flott', 2.5, P('flott'));
      h.trail = { t: 2.5, v: P('langsam'), next: 0 };
      fxRing(s, h.x, h.z, 1.4, 0.4, 0, h.team);
      break;
    case 'bruno-q':
      h.pause = 0.35;
      addArea(s, { kind: 'stampfer', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: 0.35, amt: P('nass'), eff: { slow: P('langsam'), slowT: 1.6 } });
      break;
    case 'bruno-w':
      buildWall(s, h.team, x, z, dx, dz, P('zeit'));
      fxSplash(s, x, z, 2, h.team, 0);
      break;
    case 'bruno-e': {
      // Einen Schneeriesen kann man nicht wegtauschen.
      const friend = pickFriend(s, h, def.range, aim.id);
      const f = friend && !isSnowGiant(friend) ? friend : null;
      const shield = P('schild');
      if (f) {
        const [ax, az] = [h.x, h.z];
        [h.x, h.z] = [f.x, f.z];
        [f.x, f.z] = [ax, az];
        addBuff(f, 'schild', 3.5, shield);
        addBuff(h, 'schild', 2, shield * 0.4);
        fxSparkle(s, f.x, f.z, 3, h.team);
      } else addBuff(h, 'schild', 3.5, shield);
      fxSparkle(s, h.x, h.z, 3, h.team);
      break;
    }
    case 'bruno-r': {
      const time = P('zeit');
      addBuff(h, 'festung', time, 1);
      addArea(s, { kind: 'festung', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: time, amt: P('warm') });
      fxRing(s, h.x, h.z, def.size, 0.6, 1, h.team);
      break;
    }
    case 'herzeline-q': {
      const f = pickFriend(s, h, def.range, aim.id) ?? h;
      if (f !== h) emit(s, h.team, [[h.x, h.z], [f.x, f.z]], [FX.throw, LOOK.herz, t10(h.x), t10(h.z), t10(f.x), t10(f.z), 25, h.team, 12, 0]);
      dryUp(s, f, P('trocken'), h);
      fxHearts(s, f.x, f.z, 1, h.team);
      break;
    }
    case 'herzeline-w': {
      const fan = s.nextId + 1;
      for (let i = -2; i <= 2; i += 1) line(LOOK.karte, 12, P('nass'), { yaw: (i / 2) * def.size, fan, r: 0.35, size: 10 });
      break;
    }
    case 'herzeline-e':
      addArea(s, { kind: 'teppich', team: h.team, by: h.id, x, z, r: def.size, t: 4, amt: P('trocken') });
      break;
    case 'herzeline-r':
      addArea(s, { kind: 'herzregen', team: h.team, by: h.id, x, z, r: def.size, t: 3, amt: P('trocken') });
      fxHearts(s, x, z, def.size, h.team);
      break;
    case 'joker-q':
      addArea(s, { kind: 'konfetti', team: h.team, by: h.id, x, z, r: def.size, t: 0.5, amt: P('nass'), eff: { wirr: P('wirr') } });
      break;
    case 'joker-w': {
      const [ox, oz] = [h.x, h.z];
      const u = decoy(s, h, P('nass'));
      u.x = ox;
      u.z = oz;
      s.helpers.push(u);
      runtimeOf(s).byId.set(u.id, u);
      startLeap(h, landing(s, x, z), 1, rank, 0, x, z);
      addBuff(h, 'tarnung', 0.9, 1);
      h.reveal = 0;
      break;
    }
    case 'joker-e':
      addBuff(h, 'tarnung', P('zeit'), 1);
      addBuff(h, 'flott', P('zeit'), P('flott'));
      h.reveal = 0;
      fxSparkle(s, h.x, h.z, 4, h.team);
      break;
    case 'joker-r':
      h.pause = 0.5;
      addArea(s, { kind: 'mischen', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: 0.6, amt: P('nass'), eff: { wirr: P('wirr') } });
      break;
    case 'wuerfel-q': {
      const p = roll(s);
      fxDice(s, h.x, h.z, p, 0, h.team);
      line(LOOK.wuerfel, 13, P('nass') + P('auge') * p, {});
      break;
    }
    case 'wuerfel-w': {
      const p = roll(s);
      fxDice(s, h.x, h.z, p, 0, h.team);
      const v = P('schild') + P('auge') * p;
      for (const f of s.heroes) if (f.team === h.team && isUp(f) && gap(f, h) <= def.size) addBuff(f, 'schild', 4, v);
      fxRing(s, h.x, h.z, def.size, 0.5, 5, h.team);
      break;
    }
    case 'wuerfel-e': {
      const a = roll(s);
      const b = roll(s);
      fxDice(s, x, z, a, b, h.team);
      addArea(s, { kind: 'wuerfel', team: h.team, by: h.id, x, z, r: def.size, t: 0.6, amt: P('nass') + P('auge') * (a + b), eff: a === b ? { wirr: 1.2 } : {} });
      break;
    }
    case 'wuerfel-r': {
      const p = roll(s);
      fxDice(s, h.x, h.z, p, 0, h.team);
      line(LOOK.wuerfel, 10, P('nass') + P('auge') * p, { pierce: true, push: 1.8, size: 40 });
      break;
    }
    case 'ente-q':
      line(LOOK.wasser, 10, P('nass'), { pierce: true, push: 0.9 });
      break;
    case 'ente-w':
      addArea(s, { kind: 'rutsche', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size / 2, x2: h.x + dx * def.range, z2: h.z + dz * def.range, t: 4, v: P('flott'), eff: { slow: P('langsam') } });
      break;
    case 'ente-e':
      addArea(s, { kind: 'platscher', team: h.team, by: h.id, x, z, r: def.size, t: 0.85, amt: P('nass') });
      emit(s, h.team, [[h.x, h.z], [x, z]], [FX.throw, LOOK.wasser, t10(h.x), t10(h.z), t10(x), t10(z), 85, h.team, 26, 0]);
      break;
    case 'ente-r':
      line(LOOK.wasser, 11, P('nass'), { pierce: true, push: 1.6, slow: 0.35, slowT: 1.5 });
      break;
    default:
      break;
  }
  for (const m of s.heroes) if (m.team === h.team && m.wet <= 0) moduleOf(m)?.teamCast?.(s, m, h, slot);
  // Mitbekommen heißt: aus dem eigenen Team, oder man sieht, wer es tut (Heimliches nie).
  for (const m of s.heroes) if (m !== h && (m.team === h.team || (sees(m.team, h) && !own?.secret?.includes(slot as SlotIndex)))) moduleOf(m)?.anyCast?.(s, m, h, slot);
  return true;
}

/** Doppelgänger des Jokers: sieht aus wie er, steht still und platzt am Ende. */
function decoy(s: ArenaState, h: Hero, amt: number): ArenaState['helpers'][number] {
  s.nextId += 1;
  return {
    id: s.nextId, team: h.team, sort: 'doppel', kind: h.kind, x: h.x, z: h.z, yaw: h.yaw, r: h.r, speed: 0, goal: null, arrive: 0.3, moving: false,
    dry: h.dry, max: h.max, guard: h.guard, cd: 0, tgt: 0, act: 0, buffs: [], vis: 3, lane: 0, wp: 0, life: 4, amt, by: h.id,
  };
}
