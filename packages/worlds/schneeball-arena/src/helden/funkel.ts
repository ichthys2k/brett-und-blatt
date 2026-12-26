import { yawOf } from '@brett-und-blatt/strategie/light';
import { pickFriend, skillTargets } from '../abilities';
import { addArea, addBuff, dryUp, emit, FX, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { stonesOf } from './dora';
import { LOOK, type HeroModule } from './types';

/* Funkel: der kleine Drache aus dem Drachenei. Unter seinen Füßen taut der Schnee. */

/** Flächen der anderen, auf denen man sonst rutscht oder langsam wird. */
const SLIPPERY = ['spur', 'rutsche', 'teppich', 'festung', 'banane'];
/** Aufgestelltes aus Schnee, das seine Wärme wegtaut. */
const SNOWY = ['fass', 'huegel', 'schneeburg'];

/** Steht er gerade auf etwas, das bremst oder rutschen lässt? */
function slick(s: ArenaState, h: Hero): boolean {
  if (s.areas.some((a) => a.team !== h.team && SLIPPERY.includes(a.kind) && a.kind !== 'rutsche' && Math.hypot(a.x - h.x, a.z - h.z) <= a.r + 0.6)) return true;
  if (s.areas.some((a) => a.team !== h.team && a.kind === 'rutsche' && Math.hypot(a.x - h.x, a.z - h.z) <= Math.hypot(a.x2 - a.x, a.z2 - a.z) + a.r)) return true;
  return (s.things ?? []).some((t) => t.team !== h.team && t.kind === 'stab' && gap(t, h) <= 1);
}

/** Schmilzt Mauern und Schneedinge der anderen im Kreis. */
export function melt(s: ArenaState, h: Hero, x: number, z: number, r: number): void {
  for (const w of s.walls) if (w.cells.some((c) => Math.hypot((c % 72) - 35.5 - x, Math.floor(c / 72) - 35.5 - z) <= r)) w.t = 0;
  if (s.things) s.things = s.things.filter((t) => !(t.team !== h.team && SNOWY.includes(t.kind) && Math.hypot(t.x - x, t.z - z) <= r));
}

export const funkel: HeroModule = {
  def: {
    id: 'funkel',
    name: 'Funkel',
    short: 'Funkel',
    role: 'Hilfe',
    line: 'Ein kleiner Drache aus dem Drachenei: Er trocknet Freunde und taut Schnee.',
    ease: 1,
    color: '#e2663b',
    passive: { name: 'Warme Pfoten', text: 'Der Schnee taut unter ihm: Rutschige und zähe Stellen bremsen ihn nicht.' },
    base: { dry: 610, dryUp: 66, puste: 125, pusteUp: 11, pusteRegen: 4, arm: 48.5, armUp: 5.4, guard: 14, guardUp: 2.2, speed: 4.3, range: 5.4, every: 1.05, regen: 2 },
    abilities: kit(
      { name: 'Warmer Hauch', aim: 'kegel', range: 6, size: 0.7, cost: [30, 34, 38], cooldown: [8, 7.3, 6.6], v: { trocken: [65, 100, 135] }, craft: { trocken: 0.8 }, say: (n) => `Haucht warm nach vorn: Freunde davor (und er selbst halb) trocknen ${n('trocken')}.` },
      { name: 'Schmelzen', aim: 'punkt', range: 7, size: 2.6, cost: [28, 30, 32], cooldown: [11, 10, 9], v: { nass: [65, 100, 135] }, craft: { nass: 0.6 }, say: (n) => `Taut Mauern, Fässer, Hügel und Burgen weg. Wer dort steht: ${n('nass')} Nässe aus Matsch.` },
      { name: 'Eierschale', aim: 'freund', range: 8.5, size: 0, cost: [32, 35, 38], cooldown: [13, 12, 11], v: { schild: [90, 140, 190] }, craft: { schild: 0.8 }, say: (n) => `Legt 4 s eine Eierschale um einen Freund (oder sich): Sie hält ${n('schild')} Nässe ab.` },
      { name: 'Großes Niesen', aim: 'linie', range: 14, size: 4.4, cost: [70, 70], cooldown: [80, 65], v: { nass: [130, 200], weich: [20, 30] }, craft: { nass: 0.7 }, say: (n) => `Matschwelle: ${n('nass')} Nässe, Mauern tauen, Gegner und Schneemänner werden ${n('weich')} % weicher.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schuhe', 'pudelmuetze', 'schal', 'laterne'],
  },
  icons: [
    '<path d="M3 12h4M7 12l12-7M7 12l13 0M7 12l12 7M3 9c1.500 0 1.500 6 0 6"/>',
    '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-1.500.5-2.500 1.500-3.500 0 2 1 2.500 2 2.500-1-3 0-5.500 1.500-8zM3 21c3-2 5-2 9 0s6 2 9 0"/>',
    '<path d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11zM5.500 12l3 2 3-2 3 2 4-2"/>',
    '<circle cx="6" cy="10" r="3"/><path d="M10 10c4-6 8-6 11-4M10 12c4 0 7 0 11 2M9 14c3 4 6 6 10 6M4 13v6h5"/>',
  ],
  crowd: 1,
  resist: (h) => h.hs[0],
  step(s, h) {
    h.hs[0] = slick(s, h) ? 1 : 0;
  },
  cast({ s, h, slot, def, aim, x, z, dx, dz, P, line }) {
    if (slot === 0) {
      const yaw = yawOf(dx, dz);
      for (const f of s.heroes) {
        if (f.team !== h.team || !isUp(f)) continue;
        let off = Math.abs(yawOf(f.x - h.x, f.z - h.z) - yaw);
        if (off > Math.PI) off = Math.PI * 2 - off;
        if (f !== h && (gap(f, h) > def.range || off > def.size + 0.25)) continue;
        dryUp(s, f, P('trocken') * (f === h ? 0.5 : 1), h);
        fxHearts(s, f.x, f.z, 0.8, h.team);
      }
      emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 0, t10(h.x), t10(h.z), t10(h.x + dx * def.range), t10(h.z + dz * def.range), 30, 3]);
    } else if (slot === 1) {
      melt(s, h, x, z, def.size);
      fxSplash(s, x, z, def.size, h.team, 1);
      for (const t of skillTargets(s, h.team)) if (Math.hypot(t.x - x, t.z - z) <= def.size + t.r * 0.5) skillHit(s, t, P('nass'), { slow: 0.3, slowT: 1.5 }, h);
      // Dominosteine weichen im Matsch auf.
      for (const o of s.heroes) if (o.team !== h.team) for (const t of stonesOf(s, o.id)) if (Math.hypot(t.x - x, t.z - z) <= def.size) t.t = 0;
    } else if (slot === 2) {
      const f = pickFriend(s, h, def.range, aim.id) ?? h;
      addBuff(f, 'schild', 4, P('schild'));
      fxSparkle(s, f.x, f.z, 1, h.team);
      fxRing(s, f.x, f.z, 1.2, 0.5, 1, h.team);
    } else {
      const soft = P('weich') / 100;
      line(LOOK.wasser, 11, P('nass'), { pierce: true, push: 1, slow: 0.35, slowT: 1.5, weich: soft });
      for (let d = 1.5; d <= def.range; d += 1.5) melt(s, h, h.x + dx * d, h.z + dz * d, def.size / 2);
      for (const f of [...s.snowmen, ...s.banners]) {
        if (f.team === h.team || f.dry <= 0) continue;
        const along = (f.x - h.x) * dx + (f.z - h.z) * dz;
        if (along < 0 || along > def.range || Math.abs((f.x - h.x) * dz - (f.z - h.z) * dx) > def.size / 2 + f.r) continue;
        addArea(s, { kind: 'matsch', team: h.team, by: h.id, x: f.x, z: f.z, r: f.r + 0.3, t: 6, v: soft });
      }
    }
  },
  areas: {
    matsch: (_s, a) => a.t > 0,
  },
  bot({ s, h, t, d, foes, pals, back, weak, can, cast, aimAt }) {
    if (can(2) && weak.dry < weak.max * 0.65 && foes.some((f) => gap(f, weak) < 7) && cast(2, { id: weak.id })) return;
    if (can(0)) {
      const hurt = [h, ...pals].filter((p) => gap(p, h) <= 5.5 && p.dry < p.max * 0.75).sort((a, b) => a.dry / a.max - b.dry / b.max)[0];
      if (hurt && cast(0, hurt === h ? { x: h.x + Math.sin(h.yaw), z: h.z + Math.cos(h.yaw) } : { x: hurt.x, z: hurt.z })) return;
    }
    if (!t || back) return;
    if (can(3) && d < 11 && (foes.length >= 2 || t.dry < t.max * 0.6 || s.snowmen.some((f) => f.team !== h.team && f.dry > 0 && gap(f, h) < 10)) && cast(3, aimAt(t, d / 11))) return;
    if (can(1) && d < 8 && cast(1, aimAt(t, 0.2))) return;
  },
};
