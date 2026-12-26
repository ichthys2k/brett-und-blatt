import { isBlockedAt } from '@brett-und-blatt/strategie/light';
import { pickFriend, power, skillTargets, startLeap } from '../abilities';
import { addArea, addBuff, canMove, emit, FX, fxRing, fxSparkle, fxSplash, gap, isUp, landing, reflectShot, runtimeOf, shove, skillHit, t10 } from '../core';
import { spawnOf } from '../arena';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { foesNear } from '../things';
import type { HeroModule } from './types';

/* Gretel Greif: ein junger Greif, der Freunde huckepack nimmt und über Hecken flattert. */

/** So oft flattert sie höchstens von selbst über eine Hecke (s). */
export const HOP_EVERY = 7;
const HOP_SECONDS = 0.45;

/** Steht direkt vor ihr eine Hecke und dahinter ist frei, flattert sie darüber. */
function hop(s: ArenaState, h: Hero): void {
  const to = h.stick ? [h.x + h.stick.dx * 4, h.z + h.stick.dz * 4] : h.order.k === 'move' || h.order.k === 'advance' ? [h.order.x, h.order.z] : null;
  if (!to) return;
  const d = Math.hypot(to[0]! - h.x, to[1]! - h.z);
  if (d < 1.5) return;
  const [dx, dz] = [(to[0]! - h.x) / d, (to[1]! - h.z) / d];
  const { map } = runtimeOf(s);
  if (!isBlockedAt(map, h.x + dx * 0.8, h.z + dz * 0.8)) return;
  for (let far = 1.5; far <= 4.5; far += 0.5) {
    const [x, z] = [h.x + dx * far, h.z + dz * far];
    if (Math.abs(x) >= 35 || Math.abs(z) >= 35 || isBlockedAt(map, x, z)) continue;
    startLeap(h, [x, z], 1, 1, 0, x, z, HOP_SECONDS);
    h.leap!.hop = true;
    h.hs[0] = HOP_EVERY;
    fxSparkle(s, h.x, h.z, 1, h.team);
    return;
  }
}

/** Fliegt eine Figur an eine freie Stelle beim Punkt; beim Landen passiert nichts. */
function fly(s: ArenaState, f: Hero, x: number, z: number, rank: number, seconds: number): void {
  const to = landing(s, x, z);
  f.order = { k: 'none' };
  f.stick = null;
  f.recall = 0;
  startLeap(f, to, 1, rank, 0, to[0], to[1], seconds);
  f.leap!.hop = true;
}

export const gretel: HeroModule = {
  def: {
    id: 'gretel',
    name: 'Gretel Greif',
    short: 'Gretel',
    role: 'Retterin',
    line: 'Ein junger Greif: trägt Freunde davon und flattert über Hecken.',
    ease: 2,
    color: '#b58a4a',
    passive: { name: 'Flügelchen', text: 'Ab und zu flattert sie beim Laufen von selbst über eine Hecke, die im Weg steht.' },
    base: { dry: 635, dryUp: 70, puste: 110, pusteUp: 9, pusteRegen: 3.5, arm: 52, armUp: 5.7, guard: 17, guardUp: 2.6, speed: 4.35, range: 4.8, every: 1, regen: 2.1 },
    abilities: kit(
      { name: 'Huckepack', aim: 'freund', range: 6, size: 0, cost: [30, 32, 34], cooldown: [14, 13, 12], v: { schild: [80, 125, 170] }, craft: { schild: 0.7 }, say: (n) => `Trägt einen Freund aus dem Getümmel Richtung Zuhause. Beide bekommen ${n('schild')} Schirm.` },
      { name: 'Flügelschlag', aim: 'kegel', range: 5.5, size: 0.75, cost: [28, 30, 32], cooldown: [10, 9, 8], v: { nass: [60, 90, 120] }, craft: { nass: 0.5 }, say: (n) => `Eine Böe bläst Bälle zurück und schiebt Gegner weg: ${n('nass')} Nässe.` },
      { name: 'Sturzflug', aim: 'punkt', range: 8, size: 2.4, cost: [32, 35, 38], cooldown: [11, 10, 9], v: { nass: [70, 108, 146], blind: [30, 40, 50] }, craft: { nass: 0.6 }, say: (n) => `Landet in einer Schneewolke: ${n('nass')} Nässe, und wer drinsteht, wirft oft daneben.` },
      { name: 'Rundflug', aim: 'punkt', range: 30, size: 3, cost: [65, 65], cooldown: [85, 70], v: { schild: [120, 200] }, craft: { schild: 0.7 }, say: (n) => `Fliegt das ganze Team an einen Ort, mit ${n('schild')} Schirm und kurz schneller.` },
    ),
    order: ['q', 'e', 'w', 'r', 'e', 'q', 'r', 'e'],
    build: ['muetze', 'handschuhe', 'schuhe', 'pudelmuetze', 'wurfarm', 'schal', 'kessel'],
  },
  icons: [
    '<path d="M3 17c4 0 6-3 9-3s5 3 9 3M12 14v-3M8 6c2 0 4 2 4 5 0-3 2-5 4-5M5 9l3-3M19 9l-3-3"/><circle cx="12" cy="4" r="1.500"/>',
    '<path d="M3 6h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 18h7"/>',
    '<path d="M5 3l7 11 7-11M9 3l3 5 3-5M3 19c2-2 4-2 5 0 2-2 5-2 7 0 1-2 4-2 6 0"/>',
    '<circle cx="12" cy="12" r="9" stroke-dasharray="6 3"/><path d="M7 11c3-1 4 1 5 3 1-2 2-4 5-3-1 2-2 5-5 6-3-1-4-4-5-6z"/>',
  ],
  crowd: 2,
  step(s, h, dt) {
    h.hs[0] = Math.max(0, h.hs[0] - dt);
    if (h.hs[0] <= 0 && !h.leap && h.wet <= 0) hop(s, h);
  },
  cast({ s, h, slot, rank, def, aim, x, z, dx, dz, P }) {
    if (slot === 0) {
      const f = pickFriend(s, h, def.range, aim.id);
      const rider = f && canMove(f) ? f : null;
      const home = spawnOf(h.team);
      const from = rider ?? h;
      const d = Math.hypot(home[0] - from.x, home[1] - from.z) || 1;
      const [tx, tz] = [from.x + ((home[0] - from.x) / d) * Math.min(7, d), from.z + ((home[1] - from.z) / d) * Math.min(7, d)];
      const shield = P('schild');
      for (const u of rider ? [h, rider] : [h]) {
        addBuff(u, 'schild', 3.5, shield);
        fxSparkle(s, u.x, u.z, 1, h.team);
      }
      if (canMove(h)) fly(s, h, tx, tz, rank, 0.6);
      if (rider) fly(s, rider, tx + 0.7, tz + 0.7, rank, 0.6);
    } else if (slot === 1) {
      const inCone = (px: number, pz: number, pad: number): boolean => {
        const d = Math.hypot(px - h.x, pz - h.z);
        return d <= def.range + pad && (d < 1 || Math.acos(Math.max(-1, Math.min(1, ((px - h.x) * dx + (pz - h.z) * dz) / d))) <= def.size + 0.15);
      };
      for (const p of [...s.shots]) if (p.team !== h.team && inCone(p.x, p.z, 1)) reflectShot(s, p, h);
      for (const t of skillTargets(s, h.team)) if (inCone(t.x, t.z, t.r)) skillHit(s, t, P('nass'), { push: 2, slow: 0.25, slowT: 1 }, h, t.x - h.x, t.z - h.z);
      emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * def.range), t10(h.z + dz * def.range), 35, 3]);
    } else if (slot === 2) {
      const to = landing(s, x, z);
      startLeap(h, to, 2, rank, 0, to[0], to[1], 0.55);
    } else {
      const shield = P('schild');
      let i = 0;
      for (const f of s.heroes) {
        if (f.team !== h.team || !isUp(f) || !canMove(f)) continue;
        const a = (i++ / 3) * Math.PI * 2;
        addBuff(f, 'schild', 4, shield);
        addBuff(f, 'flott', 3, 0.25);
        fxSparkle(s, f.x, f.z, 1, h.team);
        fly(s, f, x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, rank, 0.8);
      }
      fxRing(s, x, z, def.size, 0.8, 1, h.team);
    }
  },
  land(s, h, leap) {
    if (leap.slot !== 2) return;
    const def = this.def.abilities.e;
    fxSplash(s, h.x, h.z, def.size, h.team, 0);
    const amt = power(h, 2, 'nass', leap.rank);
    for (const t of foesNear(s, h.team, h, def.size)) skillHit(s, t, amt, { slow: 0.3, slowT: 1.2 }, h);
    addArea(s, { kind: 'mehlstaub', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: 2.5, v: power(h, 2, 'blind', leap.rank) });
    fxRing(s, h.x, h.z, def.size, 0.5, 0, h.team);
  },
  bot({ s, h, t, d, foes, pals, back, can, cast, inside, aimAt }) {
    const threatened = pals.find((p) => isUp(p) && gap(p, h) <= 6 && p.dry < p.max * 0.35 && foes.some((f) => gap(f, p) < 6));
    if (threatened && can(0) && cast(0, { id: threatened.id })) return;
    if (back && can(0) && inside(6) >= 1 && h.dry < h.max * 0.35 && cast(0, { id: h.id })) return;
    if (can(1) && (inside(4.5) >= 1 || s.shots.some((p) => p.team !== h.team && !p.home && gap(p, h) < 4))) {
      const f = [...foes].sort((a, b) => gap(a, h) - gap(b, h))[0];
      if (f && cast(1, { x: f.x, z: f.z })) return;
    }
    if (back) return;
    // Rundflug: alle zu jemandem, der allein in Not ist, oder zum gemeinsamen Vorstoß.
    if (can(3)) {
      const away = s.heroes.filter((f) => f.team === h.team && f !== h && isUp(f) && gap(f, h) > 14);
      const help = s.heroes.find((f) => f.team === h.team && f !== h && isUp(f) && gap(f, h) > 10 && s.time - f.hurtAt < 1.5 && f.dry < f.max * 0.6);
      if (help && cast(3, { x: help.x, z: help.z })) return;
      if (away.length >= 2 && t && cast(3, { x: h.x, z: h.z })) return;
    }
    if (t && can(2) && d > 2 && d < 8 && h.dry > h.max * 0.5 && cast(2, aimAt(t, 0.5))) return;
  },
};
