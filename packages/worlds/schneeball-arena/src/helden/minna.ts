import { isBlockedAt } from '@brett-und-blatt/strategie/light';
import { addShot, emit, FX, fxRing, fxSparkle, fxSplash, gap, landing, runtimeOf, t10 } from '../core';
import { startLeap } from '../abilities';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Shot } from '../types';
import { addThing, thingsOf } from '../things';
import { LOOK, type HeroModule } from './types';

/* Minna Minigolf: spielt über Bande, schlägt Bälle in Serie und baut eine kleine Rampe fürs Team. */

/** So viel nasser macht ein abgeprallter Ball. */
export const BANK_BONUS = 0.35;
const BALL_SPEED = 14;
const BALL_R = 0.65;
/** Abstand der drei Schläge (s). */
const SWING = 0.22;
export const HOP = 5.5;
const RAMP = 0.9;

/** Flugweite bis zum nächsten Hindernis in dieser Richtung, höchstens `max`. */
function clear(s: ArenaState, x: number, z: number, dx: number, dz: number, max: number): number {
  const { map } = runtimeOf(s);
  let d = 0;
  while (d < max && !isBlockedAt(map, x + dx * (d + 0.25), z + dz * (d + 0.25))) d += 0.25;
  return d;
}

/** Zeigt den Flug des Balls bis zur nächsten Bande. */
function show(s: ArenaState, shot: Shot): void {
  const far = clear(s, shot.x, shot.z, shot.dx, shot.dz, shot.left);
  const [ex, ez] = [shot.x + shot.dx * far, shot.z + shot.dz * far];
  emit(s, shot.team, [[shot.x, shot.z], [(shot.x + ex) / 2, (shot.z + ez) / 2], [ex, ez]], [FX.throw, LOOK.schnee, t10(shot.x), t10(shot.z), t10(ex), t10(ez), Math.max(5, Math.round((far / shot.speed) * 100)), shot.team, 16, shot.id]);
}

function strike(s: ArenaState, h: Hero, yaw: number, amt: number, left: number, bounce: number): void {
  show(s, addShot(s, { team: h.team, by: h.id, look: LOOK.schnee, x: h.x, z: h.z, dx: Math.sin(yaw), dz: Math.cos(yaw), speed: BALL_SPEED, left, r: BALL_R, amt, bounce, eff: { push: 0.4 } }));
}

export const minna: HeroModule = {
  def: {
    id: 'minna',
    name: 'Minna Minigolf',
    short: 'Minna',
    role: 'Weite',
    line: 'Spielt über Bande: Ihre Bälle prallen an Hecken ab und treffen um die Ecke.',
    ease: 3,
    color: '#2f9e8f',
    passive: { name: 'Über Eck', text: 'Ein Ball, der von einer Hecke oder Mauer abgeprallt ist, macht 35 % nasser.' },
    base: { dry: 620, dryUp: 68, puste: 130, pusteUp: 11, pusteRegen: 4.2, arm: 58, armUp: 6.4, guard: 15, guardUp: 2.4, speed: 4.35, range: 6, every: 1.05, regen: 1.8 },
    abilities: kit(
      { name: 'Über Bande', aim: 'linie', range: 13, size: 1.1, cost: [28, 31, 34], cooldown: [7, 6.3, 5.6], v: { nass: [95, 140, 185] }, craft: { nass: 0.85 }, say: (n) => `Schlägt einen Ball, der dreimal abprallen kann: ${n('nass')} Nässe, über Bande mehr.` },
      { name: 'Windmühlenschlag', aim: 'linie', range: 9, size: 1.1, cost: [34, 37, 40], cooldown: [11, 10, 9], v: { nass: [55, 78, 100] }, craft: { nass: 0.5 }, say: (n) => `Drei Bälle kurz nacheinander, je ${n('nass')} Nässe. Sie prallen einmal ab.` },
      { name: 'Bahn frei', aim: 'punkt', range: 4, size: RAMP, cost: [22, 22, 22], cooldown: [15, 13, 11], v: { zeit: [8, 10, 12] }, say: (n) => `Eine kleine Rampe für ${n('zeit')} s: Wer vom Team drauftritt, hüpft weit nach vorn, auch über Hecken.` },
      { name: 'Hole-in-one', aim: 'linie', range: 40, size: 3, cost: [65, 65], cooldown: [70, 55], v: { nass: [170, 260] }, craft: { nass: 0.9 }, say: (n) => `Ein Riesenball quer über die ganze Karte, durch alles hindurch: ${n('nass')} Nässe.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['thermos', 'handschuhe', 'wurfarm', 'kessel', 'schuhe', 'muetze', 'laterne'],
  },
  icons: [
    '<path d="M3 20l8-13 5 9 5-8"/><circle cx="21" cy="6" r="2"/><path d="M8 4h8"/>',
    '<circle cx="12" cy="9" r="1.500"/><path d="M12 9L6 3M12 9l6-6M12 9l-6 6M12 9l6 6M9 21l1.500-7h3L15 21zM7 21h10"/>',
    '<path d="M2.500 20h19L17 9zM5 15c2-7 7-10 12-9M14 3l3 3-4 2"/>',
    '<circle cx="9" cy="14" r="6"/><path d="M19 21V4l-6 2.500L19 9M16 21h6M2 6h5M2 9h3"/>',
  ],
  crowd: 0,
  step(s, h, dt) {
    if (h.hs[0] <= 0) return;
    h.hs[1] -= dt;
    if (h.hs[1] > 0) return;
    h.hs[1] = SWING;
    h.hs[0] -= 1;
    strike(s, h, h.hs[2], h.hs[3], 9, 1);
    h.act = 0.25;
  },
  cast({ s, h, slot, def, x, z, dx, dz, P, line }) {
    const yaw = Math.atan2(dx, dz);
    if (slot === 0) strike(s, h, yaw, P('nass'), def.range, 3);
    else if (slot === 1) {
      h.hs = [3, 0, yaw, P('nass')];
    } else if (slot === 2) {
      s.things = (s.things ?? []).filter((t) => !(t.kind === 'rampe' && t.by === h.id));
      const [rx, rz] = landing(s, x, z);
      addThing(s, h, 'rampe', rx, rz, P('zeit'), { yaw, tx: dx, tz: dz });
      fxRing(s, rx, rz, 1.2, 0.5, 1, h.team);
    } else {
      line(LOOK.schnee, 15, P('nass'), { pierce: true, push: 1.5, slow: 0.3, slowT: 1.5, size: 80 });
      fxSparkle(s, h.x, h.z, 1, h.team);
    }
  },
  bounce(s, p, step) {
    const { map } = runtimeOf(s);
    const [px, pz] = [p.x - p.dx * step, p.z - p.dz * step];
    const wallX = isBlockedAt(map, p.x, pz);
    const wallZ = isBlockedAt(map, px, p.z);
    if (wallX || !wallZ) p.dx = -p.dx;
    if (wallZ || !wallX) p.dz = -p.dz;
    [p.x, p.z] = [px, pz];
    p.bounce = (p.bounce ?? 1) - 1;
    if (!p.banked) p.amt *= 1 + BANK_BONUS;
    p.banked = true;
    // Der alte Flug endet hier, der neue beginnt.
    emit(s, p.team, [[p.x, p.z]], [FX.stop, p.id, t10(p.x), t10(p.z)]);
    fxSplash(s, p.x, p.z, 0.5, p.team, 0);
    show(s, p);
    return true;
  },
  thing(s, t) {
    if (t.kind !== 'rampe') return true;
    for (const f of s.heroes) {
      if (f.team !== t.team || f.wet > 0 || f.leap || f.buffs.some((b) => b.k === 'bahn') || gap(f, t) > RAMP) continue;
      const to = landing(s, f.x + t.tx * HOP, f.z + t.tz * HOP);
      startLeap(f, to, 1, 1, 0, to[0], to[1], 0.5);
      f.leap!.hop = true;
      f.recall = 0;
      f.buffs.push({ k: 'bahn', t: 1.5, v: 1 });
      fxSparkle(s, f.x, f.z, 1, t.team);
    }
    return true;
  },
  bot({ s, h, t, d, back, home, can, cast, aimAt }) {
    if (back) {
      if (t && d < 7 && can(2) && thingsOf(s, h.id).every((o) => o.kind !== 'rampe')) {
        const l = Math.hypot(home[0] - h.x, home[1] - h.z) || 1;
        if (cast(2, { x: h.x + ((home[0] - h.x) / l) * 1.2, z: h.z + ((home[1] - h.z) / l) * 1.2 })) return;
      }
      if (t && can(0) && d < 9) cast(0, aimAt(t, d / BALL_SPEED));
      return;
    }
    if (!t) return;
    if (can(3) && d < 25 && t.dry < t.max * 0.6 && cast(3, aimAt(t, d / 15))) return;
    if (can(1) && d < 8 && cast(1, aimAt(t, d / BALL_SPEED))) return;
    if (can(0) && d < 11 && cast(0, aimAt(t, d / BALL_SPEED))) return;
  },
};
