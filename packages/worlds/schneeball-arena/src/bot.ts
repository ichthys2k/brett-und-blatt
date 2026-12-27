import { nextRandom, otherTeam } from '@brett-und-blatt/strategie/light';
import { laneAt, laneProgress, lineLength, spawnOf, type Lane } from './arena';
import { ballAt, ballTarget } from './ball';
import { counterSnowGiant, dodgeSlide, driveSnowGiant, escortSnowGiant, gatherBot, giantBot, ringBells, warmBot } from './botMaps';
import { isSnowGiant } from './snowgiant';
import { mapOf, type MapSpec } from './maps';
import { castAbility, castProblem } from './abilities';
import { atHome, gap, hasBuff, heroDef, moduleOf, isFoe, isOpen, isThaw, isUp, reach, sees } from './core';
import { SLOTS } from './heroes';
import { priceFor } from './items';
import { nextBuy } from './shop';
import { BOT_TUNE, TUNE } from './tuning';
import { WARN_AREAS, type ArenaState, type Fixed, type Helper, type Hero, type Unit } from './types';

/*
 * Bots: Sie denken je nach Stufe selten oder oft nach, sehen nur, was ihr Team sieht, und geben dieselben Befehle wie
 * Menschen (gehen, Ziel, Fähigkeit). Reihenfolge: ausweichen, trocknen, helfen, begegnen, verteidigen, Weg.
 */

export const go = (h: Hero, x: number, z: number): void => {
  if (h.order.k === 'move' && Math.hypot(h.order.x - x, h.order.z - z) < 0.6) return;
  h.order = { k: 'move', x, z };
};
export const at = (h: Hero, t: Unit): void => {
  if (h.order.k !== 'target' || h.order.id !== t.id) h.order = { k: 'target', id: t.id };
};

/** Voraussichtlicher Ort des Ziels, wenn ein Wurf mit `speed` ankommt; dazu die Ungenauigkeit der Stufe. */
function aimAt(s: ArenaState, h: Hero, t: Unit, delay: number): { x: number; z: number } {
  const T = BOT_TUNE[h.bot];
  const lead = t.moving ? delay * t.speed * (h.bot === 'schwer' ? 0.75 : h.bot === 'mittel' ? 0.4 : 0) : 0;
  const a = nextRandom(s) * Math.PI * 2;
  const off = nextRandom(s) * T.miss;
  return { x: t.x + Math.sin(t.yaw) * lead + Math.cos(a) * off, z: t.z + Math.cos(t.yaw) * lead + Math.sin(a) * off };
}

const strength = (h: Hero): number => (0.35 + (0.65 * h.dry) / h.max) * (1 + 0.14 * (h.level - 1)) * (1 + (h.s.arm + h.s.craft * 0.5) / 400);

/** Mitte der meisten Helfer der anderen im Umkreis; `null`, wenn es zu wenige sind. */
function crowd(s: ArenaState, h: Hero, range: number, size: number, least: number): Unit | null {
  let best: Unit | null = null;
  let bestN = least - 1;
  for (const u of s.helpers) {
    if (u.team === h.team || !sees(h.team, u) || gap(u, h) > range) continue;
    const n = s.helpers.filter((o) => o.team === u.team && gap(o, u) <= size).length;
    if (n > bestN) {
      bestN = n;
      best = u;
    }
  }
  return best;
}

/** Fähigkeiten mit Absicht einsetzen. `t`: gegnerischer Held im Visier (oder `null`). `back`: gerade auf dem Rückzug. */
export function useAbilities(s: ArenaState, h: Hero, t: Hero | null, foes: Hero[], pals: Hero[], back: boolean): void {
  const T = BOT_TUNE[h.bot];
  if (nextRandom(s) > T.cast) return;
  const id = heroDef(h).id;
  const can = (slot: number): boolean => castProblem(h, slot, s) === null;
  const d = t ? gap(h, t) : Infinity;
  const spare = h.puste > h.s.maxPuste * 0.55;
  const def = heroDef(h).abilities;
  const inside = (r: number): number => foes.filter((f) => gap(f, h) <= r).length;
  const weak = [h, ...pals].filter((p) => gap(p, h) <= 8).sort((a, b) => a.dry / a.max - b.dry / b.max)[0]!;
  const [homeX, homeZ] = spawnOf(h.team);
  const cast = (slot: number, aim: { x?: number; z?: number; id?: number } = {}): boolean => castAbility(s, h, slot, aim);
  const own = moduleOf(h);
  own?.bot({ s, h, t, d, foes, pals, back, weak, home: [homeX, homeZ], can, cast, inside, aimAt: (f, delay) => aimAt(s, h, f, delay) });
  switch (id) {
    case 'roessel':
      if (back && t && d < 6 && can(0) && cast(0, { x: homeX, z: homeZ })) return;
      if (back && t && can(2) && cast(2, {})) return;
      if (!back && t && can(3) && d < 11 && d > 2.5 && t.dry < t.max * 0.62 && cast(3, { x: t.x, z: t.z })) return;
      if (!back && t && can(1) && d < def.w.range && cast(1, aimAt(s, h, t, 0))) return;
      // Springen nur, wenn die Landung wirklich trifft.
      if (!back && t && can(0) && d > 2.4 && d < 6.4 && cast(0, aimAt(s, h, t, 0.38))) return;
      if (!back && t && can(2) && d > 6 && d < 11 && cast(2, {})) return;
      break;
    case 'bruno':
      if (can(3) && ((weak.dry < weak.max * 0.4 && inside(8) >= 1 && gap(weak, h) < 4.5) || inside(5) >= 2) && cast(3, {})) return;
      if (can(2) && weak !== h && weak.dry < weak.max * 0.4 && foes.some((f) => gap(f, weak) < 6.5) && h.dry > h.max * 0.45 && cast(2, { id: weak.id })) return;
      if (can(2) && h.dry < h.max * 0.5 && inside(6) >= 1 && cast(2, { id: h.id })) return;
      if (t && can(0) && d < 3.4 && cast(0, {})) return;
      if (t && can(1) && ((back && d < 6) || (!back && t.dry < t.max * 0.45 && d < 6))) {
        // Auf der Flucht hinter sich, sonst dem anderen den Heimweg verbauen.
        const [fx, fz] = spawnOf(t.team);
        const l = Math.hypot(fx - t.x, fz - t.z) || 1;
        if (cast(1, back ? { x: h.x + (t.x - h.x) * 0.5, z: h.z + (t.z - h.z) * 0.5 } : { x: t.x + ((fx - t.x) / l) * 2, z: t.z + ((fz - t.z) / l) * 2 })) return;
      }
      break;
    case 'herzeline': {
      const hurt = [h, ...pals].filter((p) => gap(p, h) <= 12 && p.dry < p.max * 0.55);
      if (can(3) && (hurt.length >= 2 || (weak.dry < weak.max * 0.35 && foes.length > 0)) && cast(3, { x: weak.x, z: weak.z })) return;
      if (can(0) && weak.dry < weak.max * 0.72 && cast(0, { id: weak.id })) return;
      if (can(2) && (weak.dry < weak.max * 0.65 || (t && pals.length > 0 && d < 7)) && cast(2, { x: weak.x, z: weak.z })) return;
      if (t && can(1) && d < 7.5 && cast(1, aimAt(s, h, t, d / 12))) return;
      break;
    }
    case 'joker':
      if (back && t && d < 7 && can(2) && cast(2, {})) return;
      if (back && t && d < 6 && can(1) && cast(1, { x: h.x + Math.sign(homeX - h.x) * 5, z: h.z })) return;
      if (can(3) && !back && (inside(6) >= 2 || (t && d < 5 && t.dry < t.max * 0.5)) && cast(3, {})) return;
      if (t && can(0) && d < 7.5 && cast(0, aimAt(s, h, t, 0.5))) return;
      if (!back && t && can(1) && d > 2 && d < 6 && cast(1, { x: t.x + (t.x - h.x) * 0.3, z: t.z + (t.z - h.z) * 0.3 })) return;
      if (!back && t && can(2) && d > 6 && d < 11 && cast(2, {})) return;
      break;
    case 'wuerfel':
      if (can(1) && foes.length > 0 && h.dry < h.max * 0.75 && inside(8) > 0 && cast(1, {})) return;
      if (t && !back && can(3) && d < 11 && (t.dry < t.max * 0.55 || inside(9) >= 2) && cast(3, aimAt(s, h, t, d / 10))) return;
      if (t && can(2) && d < 8 && cast(2, aimAt(s, h, t, 0.6))) return;
      if (t && can(0) && d < 8 && cast(0, aimAt(s, h, t, d / 13))) return;
      break;
    case 'ente':
      if (t && can(3) && d < 13 && (t.dry < t.max * 0.5 || inside(12) >= 2) && cast(3, aimAt(s, h, t, d / 11))) return;
      if (t && can(2) && d < 11.5 && cast(2, aimAt(s, h, t, 0.85))) return;
      if (t && can(0) && d < 8.5 && cast(0, aimAt(s, h, t, d / 10))) return;
      if (t && can(1) && d < 7) {
        if (cast(1, back ? { x: homeX, z: homeZ } : { x: t.x, z: t.z })) return;
      }
      break;
  }
  if (t || !spare || back) return;
  // Ohne Gegenüber: Flächen auf dichte Helfergruppen, solange genug Puste da ist.
  const c = crowd(s, h, 8, 2.2, 3);
  if (!c) return;
  const slot = own ? own.crowd : id === 'roessel' ? 1 : id === 'bruno' ? 0 : id === 'herzeline' ? 1 : id === 'joker' ? 0 : id === 'wuerfel' ? 2 : 0;
  if (slot === null) return;
  const a = def[SLOTS[slot]!];
  if (can(slot) && gap(c, h) <= (a.aim === 'selbst' ? a.size : a.range)) cast(slot, { x: c.x, z: c.z });
}

/** Seitlicher Schritt aus der Bahn eines Wurfs oder aus einem angekündigten Kreis. */
function dodge(s: ArenaState, h: Hero): boolean {
  if (nextRandom(s) > BOT_TUNE[h.bot].dodge) return false;
  // Angekündigten Kreisen weichen Bots auf den Karten mit den Wegen des Marktplatzes aus: Auf der engen Gasse gewann damit messbar öfter Blatt
  // (etwa 60 zu 40, Ursache offen; docs/spiele/strategie-spiele.md).
  for (const a of mapOf(s).id !== 'kugel' ? s.areas : []) {
    if (a.team === h.team || !WARN_AREAS.includes(a.kind)) continue;
    const d = Math.hypot(h.x - a.x, h.z - a.z);
    if (d > a.r + 0.4) continue;
    const k = d < 0.2 ? 1 : 0;
    go(h, a.x + ((h.x - a.x + k) / (d + k)) * (a.r + 1.4), a.z + ((h.z - a.z) / (d + k)) * (a.r + 1.4));
    return true;
  }
  for (const p of s.shots) {
    if (p.team === h.team || p.home) continue;
    const rx = h.x - p.x;
    const rz = h.z - p.z;
    const along = rx * p.dx + rz * p.dz;
    if (along < 0 || along > Math.min(p.left, p.speed * 0.8)) continue;
    const side = rx * p.dz - rz * p.dx;
    if (Math.abs(side) > p.r + h.r + 0.2) continue;
    const k = side >= 0 ? 1 : -1;
    go(h, h.x + p.dz * k * 2.2, h.z - p.dx * k * 2.2);
    return true;
  }
  return false;
}

const laneLength = (map: MapSpec, lane: Lane): number => lineLength(map.lanes[lane]!);
/** Eigener Fortschritt auf dem Weg: Meter ab dem eigenen Haus. */
const progress = (map: MapSpec, team: number, lane: Lane, x: number, z: number): number => {
  const { s } = laneProgress(lane, x, z, map.lanes);
  return team === 1 ? s : laneLength(map, lane) - s;
};
const pointAt = (map: MapSpec, team: number, lane: Lane, p: number): readonly [number, number] => laneAt(lane, team === 1 ? p : laneLength(map, lane) - p, map.lanes);

/** Nächstes festes Ziel auf einem Weg: äußerer, innerer Schneemann, dann die Teamfahne. */
export function nextSolid(s: ArenaState, team: number, lane: Lane): Fixed {
  const foe = otherTeam(team as 1 | 2) as 1 | 2;
  return laneSnowmen(s, foe, lane).find((f) => f.dry > 0) ?? s.banners[foe - 1]!;
}
/** Schneemänner eines Teams auf einem Weg, außen zuerst. */
const laneSnowmen = (s: ArenaState, team: number, lane: Lane): Fixed[] => {
  const map = mapOf(s);
  return s.snowmen.filter((f) => f.team === team && map.snowmen[f.spot]!.lane === lane);
};

/** Weg, auf dem das Team am weitesten ist (für gemeinsames Vorrücken). */
function bestLane(s: ArenaState, team: number): Lane {
  const map = mapOf(s);
  if (map.lanes.length === 1) return 0;
  // Rücken die anderen gemeinsam vor, stellt sich das Team dort entgegen.
  for (const lane of [0, 1] as const) {
    let seen = 0;
    for (const f of s.heroes) if (f.team !== team && isUp(f) && sees(team, f) && laneProgress(lane, f.x, f.z, map.lanes).d < 6) seen += 1;
    if (seen >= 2) return lane;
  }
  const left = ([0, 1] as const).map((lane) => {
    const foe = otherTeam(team as 1 | 2) as 1 | 2;
    return laneSnowmen(s, foe, lane).reduce((a, f) => a + f.dry, 0);
  });
  if (Math.abs(left[0]! - left[1]!) > 120) return left[0]! < left[1]! ? 0 : 1;
  const mine = s.heroes.filter((h) => h.team === team && h.brain.lane === 0).length;
  return mine >= 2 ? 0 : 1;
}

/** Steht der Punkt in Reichweite eines Schneemanns der anderen? */
export const covered = (s: ArenaState, team: number, x: number, z: number, extra = 0): Fixed | null => s.snowmen.find((f) => f.team !== team && f.dry > 0 && Math.hypot(f.x - x, f.z - z) - f.r <= TUNE.snowman.range + extra) ?? null;

/**
 * Die große Kugel: hingehen, hinter ihr (auf der eigenen Seite) aufstellen und dort bleiben. So rollt man sie, hält sie auf
 * und verteidigt. Leichte Bots lassen eine Figur auf dem Weg.
 */
function pushBall(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  const ball = ballAt(s);
  if (!ball || !s.ball || !s.event || s.event.phase === 0 || (h.bot === 'leicht' && h.slot % 3 === 2)) return false;
  const map = mapOf(s);
  const dir = h.team === 1 ? 1 : -1;
  // In der Unterzahl nicht einzeln hineinlaufen, sondern etwas zurück auf die anderen warten – außer die Kugel ist schon fast da.
  const mates = s.heroes.filter((f) => f.team === h.team && isUp(f) && gap(f, ball) < 9).length + (gap(h, ball) < 9 ? 0 : 1);
  const theirs = s.heroes.filter((f) => f.team !== h.team && isUp(f) && sees(h.team, f) && gap(f, ball) < 6).length;
  const danger = ballTarget(s, h.team === 1 ? 2 : 1);
  const back = h.bot !== 'leicht' && theirs > mates && Math.abs(danger.x - ball.x) > 4;
  const off = ((h.slot % 3) - 1) * 1.5;
  const [x, z] = laneAt(0, s.ball.s - dir * (ball.r + (back ? 7 : 1.1)), map.lanes);
  const closest = [...foes].sort((p, q) => gap(p, h) - gap(q, h))[0] ?? null;
  if (closest) useAbilities(s, h, closest, foes, pals, false);
  if (h.leap) return true;
  if (Math.hypot(x - h.x, z + off - h.z) <= 0.9) h.order = { k: 'none' };
  else if (closest && reach(h, closest) <= h.s.range) h.order = { k: 'advance', x, z: z + off };
  else go(h, x, z + off);
  return true;
}

export function think(s: ArenaState, h: Hero): void {
  const b = h.brain;
  if (s.time < b.next) return;
  const T = BOT_TUNE[h.bot];
  b.next = s.time + T.think * (0.8 + 0.4 * nextRandom(s));
  if (h.wet > 0 || h.leap) return;
  const team = h.team;
  const map = mapOf(s);
  // Wer seine Trockenheit verbirgt, wird wie ganz trocken eingeschätzt.
  const all = s.heroes.filter((f) => f.team !== team && isUp(f) && sees(team, f)).map((f) => (moduleOf(f)?.veiled ? { ...f, dry: f.max } : f));
  const foes = all.filter((f) => gap(f, h) < 11.5);
  const pals = s.heroes.filter((f) => f !== h && f.team === team && isUp(f) && gap(f, h) < 11.5);
  if (h.recall > 0) {
    if (foes.length === 0) return;
    h.recall = 0;
  }
  const ratio = h.dry / h.max;
  const [homeX, homeZ] = spawnOf(team);

  // Als Schneeriese gibt es keinen Heimweg und keinen Rückzug.
  if (isSnowGiant(h)) {
    driveSnowGiant(s, h, foes);
    return;
  }

  // Zeichen im Team: Wer am nächsten ist, kommt.
  for (const n of s.notes) {
    if (n.team !== team || s.time - n.at > 1.4 || !(n.ping === 'hilfe' || n.ping === 'hierhin' || n.phrase === 3) || b.hUntil > s.time) continue;
    const near = s.heroes.filter((f) => f.team === team && !f.by && isUp(f)).sort((p, q) => Math.hypot(p.x - n.x, p.z - n.z) - Math.hypot(q.x - n.x, q.z - n.z))[0];
    if (near === h && ratio > 0.4) {
      b.hx = n.x;
      b.hz = n.z;
      b.hUntil = s.time + 9;
      b.rest = false;
    }
  }

  // Festung steht ohnehin; wer den Schneemann spielt, hält still.
  if (hasBuff(h, 'festung') || hasBuff(h, 'pose')) return;
  // Wer gerade fest steht (auf dem Klötzeturm), wirft und zaubert nur von dort.
  if (moduleOf(h)?.holds?.(s, h)) {
    h.order = { k: 'none' };
    if (foes.length > 0) useAbilities(s, h, [...foes].sort((p, q) => gap(p, h) - gap(q, h))[0]!, foes, pals, false);
    return;
  }
  if (dodgeSlide(s, h) || dodge(s, h)) {
    b.next = s.time + 0.25;
    return;
  }

  // Trocknen und einkaufen.
  const buy = nextBuy(h);
  const price = buy >= 0 ? priceFor(h.items, buy).price : Infinity;
  const rich = h.cookies >= price && price >= 300;
  if (ratio < T.retreat || (rich && foes.length === 0 && ratio < 0.75) || (h.cookies > price + 350 && foes.length === 0)) b.rest = true;
  if (b.rest && ratio > 0.92 && (atHome(h) || !rich)) b.rest = false;
  const closest = [...foes].sort((p, q) => gap(p, h) - gap(q, h))[0] ?? null;
  if (b.rest) {
    if (foes.length > 0) useAbilities(s, h, closest, foes, pals, true);
    if (h.leap) return;
    if (atHome(h)) h.order = { k: 'none' };
    else if (foes.length === 0 && s.time - h.hurtAt > 2 && gap(h, { x: homeX, z: homeZ }) > 20 && !covered(s, team, h.x, h.z)) {
      h.order = { k: 'none' };
      h.recall = TUNE.recall;
    } else go(h, homeX, homeZ);
    return;
  }

  if (pushBall(s, h, foes, pals) || ringBells(s, h, foes, pals)) return;
  if (counterSnowGiant(s, h, foes, pals) || warmBot(s, h, foes, pals) || escortSnowGiant(s, h, foes, pals)) return;
  if (ratio > 0.35 && gatherBot(s, h, foes)) return;

  const under = covered(s, team, h.x, h.z);
  const helpersNear = (x: number, z: number, r: number): number => s.helpers.filter((u) => u.team === team && u.sort === 'helfer' && Math.hypot(u.x - x, u.z - z) <= r).length;

  // Begegnung.
  if (foes.length > 0) {
    let ours = strength(h);
    for (const p of pals) ours += strength(p) * (gap(p, h) < 8 ? 1 : 0.5);
    let theirs = 0;
    for (const f of foes) theirs += strength(f) * (gap(f, h) < 9 ? 1 : 0.5);
    const mine = s.snowmen.some((f) => f.team === team && f.dry > 0 && gap(f, h) < 8);
    if (mine) ours += 1;
    if (under && helpersNear(under.x, under.z, 8) < 2) theirs += 1.1;
    const target = [...foes].sort((p, q) => p.dry * (1 + p.guard / 100) + gap(p, h) * 45 - q.dry * (1 + q.guard / 100) - gap(q, h) * 45)[0]!;
    const quick = target.dry < h.s.arm * 2.4 && reach(h, target) < h.s.range + 1.5;
    const good = ours >= theirs * T.brave;
    if (good || quick) {
      useAbilities(s, h, target, foes, pals, false);
      if (h.leap) return;
      const danger = covered(s, team, target.x, target.z, -1.5);
      // Nicht hinter jemandem her in die Reichweite eines Schneemanns, außer der letzte Wurf fehlt.
      if (reach(h, target) <= h.s.range || ((!danger || quick || helpersNear(danger.x, danger.z, 8) >= 2) && gap(h, target) < h.s.range + (target.dry < target.max * 0.4 ? 6 : 4))) {
        at(h, target);
        return;
      }
    } else if (closest && gap(closest, h) < closest.s.range + 2.2) {
      useAbilities(s, h, closest, foes, pals, true);
      if (h.leap) return;
      // Schritt zurück Richtung Haus, dabei nicht durch die anderen hindurch.
      const lane = b.lane;
      const p = pointAt(map, team, lane, Math.max(0, progress(map, team, lane, h.x, h.z) - 7));
      go(h, p[0], p[1]);
      return;
    }
  }

  // Hilferuf.
  if (b.hUntil > s.time) {
    if (Math.hypot(b.hx - h.x, b.hz - h.z) > 4) {
      h.order = { k: 'advance', x: b.hx, z: b.hz };
      return;
    }
  }

  if (giantBot(s, h, foes, pals)) return;

  // Verteidigen: eigener Schneemann oder Teamfahne in Not.
  const mates = s.heroes.filter((f) => f.team === team && isUp(f) && !f.brain.rest);
  for (const f of [s.banners[team - 1]!, ...s.snowmen.filter((x) => x.team === team && x.dry > 0)]) {
    if (!isOpen(s, f)) continue;
    const guests = all.filter((x) => gap(x, f) < 9).length;
    const crowdNear = s.helpers.filter((u) => u.team !== team && gap(u, f) < 8).length;
    if (guests === 0 && crowdNear < 4) continue;
    const order = [...mates].sort((p, q) => gap(p, f) - gap(q, f)).indexOf(h);
    if (order >= (f.sort === 'fahne' ? 3 : Math.max(1, guests)) || (h.bot === 'leicht' && order > 0) || gap(h, f) < 6 || gap(h, f) > (f.sort === 'fahne' ? 90 : 40)) continue;
    const [bx, bz] = f.sort === 'fahne' ? map.flags[team - 1]! : [f.x, f.z];
    const k = team === 1 ? -1.6 : 1.6;
    h.order = { k: 'advance', x: bx + k, z: bz + (bz < 0 ? -2 : bz > 0 ? 2 : 0) };
    return;
  }

  // Gemeinsam vorrücken: später in der Runde oder wenn die anderen gerade trocknen.
  const wetFoes = s.heroes.filter((f) => f.team !== team && f.wet > 4).length;
  const together = h.bot === 'leicht' ? isThaw(s) : s.time > s.len * 0.5 || wetFoes >= 2;
  const lane = together ? bestLane(s, team) : b.lane;

  const goal = nextSolid(s, team, lane);
  const goalP = goal.sort === 'fahne' ? laneLength(map, lane) - 5 : progress(map, team, lane, goal.x, goal.z);
  let front = -1;
  for (const u of s.helpers) if (u.team === team && u.sort === 'helfer' && u.lane === lane) front = Math.max(front, progress(map, team, lane, u.x, u.z));
  const pack = front >= 0 ? s.helpers.filter((u) => u.team === team && u.sort === 'helfer' && gap(u, goal) < 7.5).length : 0;
  const crew = mates.filter((m) => gap(m, goal) < 11).length;
  const siege = goal.sort === 'fahne' ? pack >= 1 || crew >= 2 || wetFoes >= 2 : pack >= 2 || (pack >= 1 && (isThaw(s) || crew >= 2 || goal.dry < goal.max * 0.2));

  // Belagern: solange Helfer die Schneebälle abbekommen.
  if (siege && (ratio > 0.38 || goal.dry < h.s.arm * 4) && goal.tgt !== h.id) {
    if (h.bot !== 'leicht' || nextRandom(s) < 0.7) {
      const reachIt = reach(h, goal) < 14;
      if (reachIt) {
        useAbilities(s, h, null, foes, pals, false);
        at(h, goal);
        return;
      }
    }
  }
  if (goal.tgt === h.id && goal.sort === 'schneemann' && (h.bot !== 'leicht' || ratio < 0.5)) {
    const p = pointAt(map, team, lane, Math.max(0, goalP - 10));
    go(h, p[0], p[1]);
    return;
  }

  // Helfer der anderen in der Nähe: den nassesten zuerst, damit der letzte Wurf sitzt.
  const span = h.s.range + 3;
  let prey: Helper | null = null;
  let preyScore = Infinity;
  for (const u of s.helpers) {
    if (u.team === team || !sees(team, u) || reach(h, u) > span) continue;
    if (covered(s, team, u.x, u.z, -h.s.range + 1) && !siege) continue;
    const score = h.bot === 'leicht' ? gap(h, u) * 30 + nextRandom(s) * 200 : u.dry + gap(h, u) * 14;
    if (score < preyScore) {
      preyScore = score;
      prey = u;
    }
  }
  if (prey) {
    useAbilities(s, h, null, foes, pals, false);
    if (h.leap) return;
    if (h.bot === 'leicht' && nextRandom(s) < 0.25) h.order = { k: 'none' };
    else at(h, prey);
    return;
  }

  // Leerlauf auf dem Weg: Bonus oder Waldlager in der Nähe.
  if (h.bot !== 'leicht' || nextRandom(s) < 0.3 || h.order.k === 'target') {
    const known = s.known[team - 1]!;
    const fixed = map.snowmen.length + 2;
    for (let i = 0; i < map.boons.length; i += 1) {
      const o = map.boons[i]!;
      if (known[fixed + map.camps.length + i] && gap(h, o) < 11 && (o.kind === 'punsch' || ratio < 0.7)) {
        go(h, o.x, o.z);
        return;
      }
    }
    if (ratio > 0.55 && h.level >= 2 && (!together || map.bakery)) {
      let camp: Fixed | null = null;
      for (const c of s.camps) if (known[fixed + c.spot] && isFoe(s, team, c) && gap(h, c) < (map.bakery ? 24 : 17) && (!camp || gap(h, c) < gap(h, camp))) camp = c;
      const busy = front > 0 && s.helpers.some((u) => u.team !== team && u.lane === lane && sees(team, u) && progress(map, team, lane, u.x, u.z) < front + 9);
      if (camp && (!busy || h.order.k === 'target')) {
        at(h, camp);
        return;
      }
    }
  }

  // Hinter der eigenen Welle hergehen; ohne Welle am eigenen Schneemann warten.
  let own = 14;
  for (const f of s.snowmen) if (f.team === team && f.dry > 0 && map.snowmen[f.spot]!.lane === lane) own = Math.max(own, progress(map, team, lane, f.x, f.z) + 2);
  let stand = front >= 0 ? Math.max(front - 2 - h.s.range * 0.2, Math.min(own, front + 4)) : own;
  if (goal.sort !== 'fahne' && !siege) stand = Math.min(stand, goalP - TUNE.snowman.range - 2.6);
  const p = pointAt(map, team, lane, Math.max(2, stand));
  const off = ((h.slot % 3) - 1) * 1.3;
  // Auf neuen Karten für Team Blatt in x gespiegelt; der Marktplatz spielt wie bisher.
  const ox = map.id !== 'marktplatz' && team === 2 ? -off : off;
  go(h, p[0] + (Math.abs(p[0]) > 14 ? ox : 0), p[1] + (Math.abs(p[0]) > 14 ? 0 : off));
}
