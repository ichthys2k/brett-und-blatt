import { skillTargets } from '../abilities';
import { addArea, addBuff, FX, emit, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, reach, shove, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import type { HeroModule } from './types';

/* Klara Klingel: die Glocke vom Früchte-Spiel – fünf gleiche, und es klingelt. */

/** Jede so vielte Fähigkeit im Team lässt die Glocke läuten. */
export const BELL_EVERY = 5;
const BELL_SECONDS = 2.5;
const BELL_SPEED = 0.2;

const team = (s: ArenaState, h: Hero): Hero[] => s.heroes.filter((f) => f.team === h.team && isUp(f));

export const klara: HeroModule = {
  def: {
    id: 'klara',
    name: 'Klara Klingel',
    short: 'Klara',
    role: 'Tempo',
    line: 'Gibt mit Glocke und Früchten den Takt für das ganze Team vor.',
    ease: 2,
    color: '#c9409a',
    passive: { name: 'Fünfmal gleich', text: 'Jede fünfte Fähigkeit im Team läutet ihre Glocke: Alle werden kurz schneller.' },
    base: { dry: 610, dryUp: 67, puste: 120, pusteUp: 10, pusteRegen: 3.8, arm: 53.5, armUp: 5.8, guard: 12, guardUp: 2, speed: 4.2, range: 5.8, every: 1, regen: 2 },
    abilities: kit(
      { name: 'Bimmeln', aim: 'selbst', range: 0, size: 4, cost: [32, 36, 40], cooldown: [11, 10, 9], v: { nass: [55, 85, 115], zeit: [0.8, 1, 1.2] }, craft: { nass: 0.5 }, say: (n) => `Läutet laut: ${n('nass')} Nässe, und Gegner rundum bleiben ${n('zeit')} s erschrocken stehen.` },
      { name: 'Erdbeertakt', aim: 'selbst', range: 0, size: 9, cost: [32, 35, 38], cooldown: [14, 13, 12], v: { takt: [30, 40, 50] }, say: (n) => `Ihr Team in der Nähe wirft 4 s lang ${n('takt')} % schneller.` },
      { name: 'Bananenschale', aim: 'punkt', range: 7, size: 1, cost: [26, 28, 30], cooldown: [11, 10, 9], v: { nass: [65, 100, 135], langsam: [50, 55, 60] }, craft: { nass: 0.5 }, say: (n) => `Legt eine Schale hin. Wer drauftritt, rutscht: ${n('nass')} Nässe und ${n('langsam')} % langsamer.` },
      { name: 'Fünf Früchte', aim: 'selbst', range: 0, size: 1, cost: [65, 65], cooldown: [85, 70], v: { zeit: [5, 7] }, say: (n) => `${n('zeit')} s lang werden die ersten drei Fähigkeiten im Team doppelt so schnell bereit.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'w', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schuhe', 'handschuhe', 'pudelmuetze', 'wurfarm'],
  },
  icons: [
    '<path d="M5 17h14c-2-2-2-4-2-7a5 5 0 0 0-10 0c0 3 0 5-2 7zM10 20a2 2 0 0 0 4 0M12 3v2"/>',
    '<path d="M12 21c-4-2-8-6-8-10 0-3 3-4 5-3 1-1 5-1 6 0 2-1 5 0 5 3 0 4-4 8-8 10zM12 8V4M9 4l3 2 3-2"/><path d="M9 12h.01M15 12h.01M12 16h.01"/>',
    '<path d="M4 8c2 8 8 12 16 9-1 4-6 5-10 3S3 13 4 8zM4 8l1-4 3 1"/>',
    '<circle cx="12" cy="6" r="3"/><circle cx="5.500" cy="11" r="3"/><circle cx="18.500" cy="11" r="3"/><circle cx="8" cy="18.500" r="3"/><circle cx="16" cy="18.500" r="3"/>',
  ],
  crowd: 0,
  teamCast(s, me) {
    me.hs[0] += 1;
    if (me.hs[0] < BELL_EVERY) return;
    me.hs[0] = 0;
    for (const f of team(s, me)) {
      addBuff(f, 'flott', BELL_SECONDS, BELL_SPEED);
      fxSparkle(s, f.x, f.z, 1, me.team);
    }
    emit(s, me.team, [[me.x, me.z]], [FX.float, t10(me.x), t10(me.z)]);
    fxRing(s, me.x, me.z, 2.4, 0.5, 1, me.team);
  },
  cast({ s, h, slot, def, x, z, P }) {
    if (slot === 0) {
      fxRing(s, h.x, h.z, def.size, 0.5, 1, h.team);
      for (const t of skillTargets(s, h.team)) {
        if (reach(h, t) > def.size) continue;
        addBuff(t, 'schreck', P('zeit'), 1);
        skillHit(s, t, P('nass'), {}, h);
      }
    } else if (slot === 1) {
      for (const f of team(s, h)) {
        if (gap(f, h) > def.size) continue;
        addBuff(f, 'takt', 4, P('takt'));
        fxSparkle(s, f.x, f.z, 2, h.team);
      }
    } else if (slot === 2) {
      addArea(s, { kind: 'banane', team: h.team, by: h.id, x, z, r: def.size, t: 14, amt: P('nass'), eff: { slow: P('langsam') } });
    } else {
      for (const f of team(s, h)) {
        addBuff(f, 'fruechte', P('zeit'), 1);
        fxHearts(s, f.x, f.z, 1.2, h.team);
      }
    }
  },
  areas: {
    banane(s, a, _dt, src) {
      for (const t of skillTargets(s, a.team)) {
        if (t.sort === 'lager' || Math.hypot(t.x - a.x, t.z - a.z) > a.r + t.r * 0.5) continue;
        shove(s, t, Math.sin(t.yaw), Math.cos(t.yaw), 1.8);
        skillHit(s, t, a.amt, { slow: a.eff.slow, slowT: 1.6 }, src);
        fxSplash(s, a.x, a.z, 1.2, a.team, 0);
        return false;
      }
      return a.t > 0;
    },
  },
  bot({ s, h, t, d, foes, pals, back, can, cast, inside }) {
    const near = pals.filter((p) => gap(p, h) <= 8).length;
    if (can(0) && inside(3.8) >= 1 && cast(0)) return;
    if (back) {
      if (t && d < 7 && can(2)) cast(2, { x: h.x + (t.x - h.x) * 0.35, z: h.z + (t.z - h.z) * 0.35 });
      return;
    }
    if (can(3) && foes.length >= 2 && near >= 1 && cast(3)) return;
    if (can(1) && ((t && d < 8) || s.snowmen.some((f) => f.team !== h.team && f.dry > 0 && gap(f, h) < 8 && near >= 1)) && cast(1)) return;
    // Die Schale liegt dort, wo die anderen gleich entlanglaufen.
    if (t && can(2) && d < 7.5) cast(2, { x: t.x + Math.sin(t.yaw) * 1.2, z: t.z + Math.cos(t.yaw) * 1.2 });
  },
};
