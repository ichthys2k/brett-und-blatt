import { addBuff, dropBuff, fxRing, fxSparkle, fxSplash, gap, hasBuff, runtimeOf, skillHit } from '../core';
import { isBlockedAt } from '@brett-und-blatt/strategie/light';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing, Unit } from '../types';
import { addThing, capThings, foesNear, thingsOf } from '../things';
import type { HeroModule } from './types';

/* Mika Mikado: wirft Stäbchen, die liegen bleiben und bremsen, und holt sie alle wieder ein. */

export const STICKS = 12;
const STICK_LIFE = 25;
/** `Thing.mode`: liegt, fliegt hin, fliegt zurück. */
export const STICK = { lie: 0, fly: 1, back: 2 } as const;
const FLY = 15;
const RETURN = 16;
/** So lange muss sie stillstehen, bis sie weiter wirft (s). */
export const CALM = 1.5;
const FAN = 11;

export const sticksOf = (s: ArenaState, by: number): Thing[] => thingsOf(s, by).filter((t) => t.kind === 'stab');

/** Wirft ein Stäbchen: `n` = Nässe, `fuse` = Flugweite, `tx`/`tz` = Tempo; `fan` markiert die Stäbchen eines Fächers. */
function toss(s: ArenaState, h: Hero, yaw: number, amt: number, far: number, fan = 0): void {
  addThing(s, h, 'stab', h.x, h.z, STICK_LIFE, { mode: STICK.fly, n: Math.round(amt), fuse: far, yaw, tx: Math.sin(yaw) * FLY, tz: Math.cos(yaw) * FLY, ...(fan ? { hits: [-fan] } : {}) });
  capThings(s, h.id, (t) => t.kind === 'stab', STICKS);
}

/** Wie viele Stäbchen aus demselben Fächer (bzw. Rückflug) diese Figur schon hatten. */
const already = (s: ArenaState, t: Thing, u: Unit): number => {
  const mark = t.hits.find((i) => i < 0);
  return mark === undefined ? 0 : sticksOf(s, t.by).filter((o) => o !== t && o.hits.includes(mark) && o.hits.includes(u.id)).length;
};

function strike(s: ArenaState, t: Thing, u: Unit, h: Hero): void {
  const n = already(s, t, u);
  t.hits.push(u.id);
  if (n >= 3) return;
  skillHit(s, u, t.n * (n ? 0.3 : 1), { slow: 0.3, slowT: 1.2 }, h);
  fxSplash(s, u.x, u.z, 0.5, t.team, 0);
}

export const mika: HeroModule = {
  def: {
    id: 'mika',
    name: 'Mika Mikado',
    short: 'Mika',
    role: 'Weite',
    line: 'Legt mit ruhiger Hand Stäbchen aus und holt sie im richtigen Moment zurück.',
    ease: 2,
    color: '#b8433f',
    passive: { name: 'Ruhige Hand', text: 'Steht sie 1,5 s still, wirft sie 2 m weiter und etwas stärker.' },
    base: { dry: 600, dryUp: 66, puste: 120, pusteUp: 10, pusteRegen: 3.8, arm: 55, armUp: 6.1, guard: 11, guardUp: 2, speed: 4.2, range: 5.6, every: 1, regen: 1.8 },
    abilities: kit(
      { name: 'Stäbchenwurf', aim: 'linie', range: 8, size: 0.9, cost: [24, 26, 28], cooldown: [6, 5.4, 4.8], v: { nass: [70, 102, 134] }, craft: { nass: 0.6 }, say: (n) => `Wirft ein Stäbchen: ${n('nass')} Nässe. Es bleibt liegen und bremst, wer darüber läuft.` },
      { name: 'Aufsammeln', aim: 'selbst', range: 0, size: 1, cost: [25, 27, 29], cooldown: [10, 9, 8], v: { nass: [40, 60, 80] }, craft: { nass: 0.45 }, say: (n) => `Alle Stäbchen fliegen zu ihr zurück: ${n('nass')} Nässe für jeden, der im Weg steht.` },
      { name: 'Wackelfrei', aim: 'selbst', range: 0, size: 0, cost: [28, 30, 32], cooldown: [15, 14, 13], v: { zeit: [3, 3.5, 4], schild: [70, 110, 150] }, craft: { schild: 0.6 }, say: (n) => `${n('zeit')} s lang wackelt nichts: Niemand schiebt oder bremst sie, ein Schirm hält ${n('schild')} ab.` },
      { name: 'Alle 41', aim: 'kegel', range: 9, size: 0.6, cost: [65, 65], cooldown: [70, 55], v: { nass: [95, 150] }, craft: { nass: 0.6 }, say: (n) => `Ein großer Fächer aus Stäbchen: ${n('nass')} Nässe, jedes weitere am selben Ziel ein Drittel.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'thermos', 'wurfarm', 'muetze', 'kessel', 'schuhe', 'pudelmuetze'],
  },
  icons: [
    '<path d="M4 20L18 6M14 4h6v6M3 13l3-1M11 21l1-3"/>',
    '<path d="M12 12L4 4M12 12l8-8M12 12l-8 8M12 12l8 8M9 6l1 3H7M15 18l-1-3h3"/>',
    '<path d="M4 21h16M12 21V4M12 4l-4 4M12 4l4 4M7 13h10"/>',
    '<path d="M12 21L3 8M12 21L7 4M12 21V3M12 21l5-17M12 21l9-13"/>',
  ],
  crowd: 0,
  resist: (h) => (hasBuff(h, 'wackelfrei') ? 1 : 0),
  stats(h, out) {
    if (h.hs[0] < CALM) return;
    out.range += 2;
    out.arm *= 1.1;
  },
  step(_s, h, dt) {
    h.hs[0] = h.moving ? 0 : Math.min(5, h.hs[0] + dt);
  },
  cast({ s, h, slot, def, dx, dz, P }) {
    const yaw = Math.atan2(dx, dz);
    if (slot === 0) toss(s, h, yaw, P('nass'), def.range);
    else if (slot === 1) {
      const mark = -(s.nextId + 1);
      for (const t of sticksOf(s, h.id)) Object.assign(t, { mode: STICK.back, n: Math.round(P('nass')), hits: [mark], t: Math.max(t.t, 5) });
      fxSparkle(s, h.x, h.z, 1, h.team);
    } else if (slot === 2) {
      const time = P('zeit');
      addBuff(h, 'wackelfrei', time, 1);
      addBuff(h, 'schild', time, P('schild'));
      dropBuff(h, 'langsam');
      dropBuff(h, 'fest');
      fxRing(s, h.x, h.z, 1.4, 0.5, 1, h.team);
    } else {
      const fan = s.nextId + 1;
      for (let i = 0; i < FAN; i += 1) toss(s, h, yaw + (i / (FAN - 1) - 0.5) * 2 * def.size, P('nass'), def.range, fan);
      fxSparkle(s, h.x, h.z, 1, h.team);
    }
  },
  thing(s, t, h, dt) {
    if (t.mode === STICK.lie) {
      for (const u of foesNear(s, t.team, t, 0.45)) addBuff(u, 'langsam', 0.4, 0.3);
      return true;
    }
    if (t.mode === STICK.fly) {
      const step = Math.min(FLY * dt, t.fuse);
      const [nx, nz] = [t.x + (t.tx / FLY) * step, t.z + (t.tz / FLY) * step];
      const blocked = isBlockedAt(runtimeOf(s).map, nx, nz);
      if (!blocked) [t.x, t.z] = [nx, nz];
      t.fuse -= step;
      const hit = foesNear(s, t.team, t, 0.45).find((u) => !t.hits.includes(u.id));
      if (hit) strike(s, t, hit, h);
      if (hit || blocked || t.fuse <= 0.01) t.mode = STICK.lie;
      return true;
    }
    const d = gap(t, h);
    // Wird sie nass, bleiben die Stäbchen liegen, wo sie sind.
    if (h.wet > 0) {
      t.mode = STICK.lie;
      return true;
    }
    if (d <= Math.max(0.8, RETURN * dt)) return false;
    t.yaw = Math.atan2(h.x - t.x, h.z - t.z);
    t.x += ((h.x - t.x) / d) * RETURN * dt;
    t.z += ((h.z - t.z) / d) * RETURN * dt;
    for (const u of foesNear(s, t.team, t, 0.5)) if (!t.hits.includes(u.id)) strike(s, t, u, h);
    return true;
  },
  bot({ s, h, t, d, foes, back, can, cast, inside, aimAt }) {
    if (can(2) && (inside(4) >= 1 || h.buffs.some((b) => b.k === 'langsam')) && h.dry < h.max * 0.8 && cast(2)) return;
    const lying = sticksOf(s, h.id).filter((o) => o.mode === STICK.lie);
    // Lohnt das Aufsammeln? Liegt ein Gegner zwischen ihr und einem Stäbchen?
    const onWay = (o: Thing): boolean => foes.some((f) => {
      const lx = h.x - o.x;
      const lz = h.z - o.z;
      const k = Math.max(0, Math.min(1, ((f.x - o.x) * lx + (f.z - o.z) * lz) / (lx * lx + lz * lz || 1)));
      return Math.hypot(o.x + lx * k - f.x, o.z + lz * k - f.z) < 0.9;
    });
    if (can(1) && lying.some(onWay) && cast(1)) return;
    if (!t) return;
    if (can(3) && !back && d < 8 && (inside(8) >= 2 || t.dry < t.max * 0.7) && cast(3, aimAt(t, d / FLY))) return;
    if (can(0) && d < 7.8 && cast(0, aimAt(t, d / FLY))) return;
  },
};
