import { isBlockedAt, lineFree } from '@brett-und-blatt/strategie/light';
import { startLeap, skillTargets, power } from '../abilities';
import { addBuff, emit, FX, fxRing, fxSparkle, fxSplash, gap, hasBuff, landing, runtimeOf, shove, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing, Unit } from '../types';
import { addThing, capThings, foesNear, thingsOf } from '../things';
import type { HeroModule } from './types';

/*
 * Konrad Kugel: schiebt eine Rollkugel vor sich her, die beim Laufen wächst. Sie ist seine eigene und hat mit der großen
 * Schneekugel der Gassenkarte (`ball.ts`) nichts zu tun.
 */

/** `Thing.mode` der Kugel: geschoben, losgelassen, Lawine, unter ihm (er steht oben). */
export const ROLL = { push: 0, loose: 1, avalanche: 2, ride: 3 } as const;
/** So viel wächst sie je Sekunde Laufen (0 bis 1). */
const GROW = 0.09;
/** So lange dauert es, bis er eine neue Kugel geformt hat (s). */
const RESHAPE = 2;
const DASH_SECONDS = 0.45;
const LOOSE = 10;
const SLIDE = 9;
/** Schutz von vorn: ganz klein und ganz groß. */
const SHIELD = [0.18, 0.35] as const;

/** Größe in Prozent der Figur (60 bis 140). */
const size = (h: Hero): number => Math.round(60 + 80 * h.hs[0]);
export const carried = (s: ArenaState, by: number): Thing | undefined => thingsOf(s, by).find((t) => t.kind === 'schubkugel' && (t.mode === ROLL.push || t.mode === ROLL.ride));
const ahead = (h: Hero, d: number): [number, number] => [h.x + Math.sin(h.yaw) * d, h.z + Math.cos(h.yaw) * d];

/** Liegt die Kugel vor ihm? Dann setzt man sie dorthin, sonst (an der Hecke) an seine Füße. */
function place(s: ArenaState, h: Hero, t: Thing): void {
  const [x, z] = ahead(h, 0.55 + 0.3 * h.hs[0]);
  [t.x, t.z] = isBlockedAt(runtimeOf(s).map, x, z) ? [h.x, h.z] : [x, z];
  t.yaw = h.yaw;
  t.n = size(h);
}

function send(s: ArenaState, h: Hero, mode: number, dx: number, dz: number, speed: number, range: number, n: number, amt: number): Thing {
  const made = addThing(s, h, 'schubkugel', h.x, h.z, range / speed, { mode, yaw: Math.atan2(dx, dz), tx: dx * speed, tz: dz * speed, n, fuse: Math.round(amt) });
  capThings(s, h.id, (t) => t.kind === 'schubkugel' && t.mode === mode, 1);
  return made;
}

export const konrad: HeroModule = {
  def: {
    id: 'konrad',
    name: 'Konrad Kugel',
    short: 'Konrad',
    role: 'Schutz',
    line: 'Schiebt eine Kugel, die immer größer wird, und geht dahinter in Deckung.',
    ease: 2,
    color: '#4c8cbf',
    passive: { name: 'Dahinter ist’s trocken', text: 'Hinter seiner Kugel ist er von vorn geschützt: Je größer sie ist, desto mehr.' },
    base: { dry: 710, dryUp: 82, puste: 100, pusteUp: 8, pusteRegen: 3.1, arm: 54, armUp: 5.8, guard: 20, guardUp: 3, speed: 4.15, range: 4.6, every: 1.05, regen: 2.2 },
    abilities: kit(
      { name: 'Anrollen', aim: 'linie', range: 6, size: 2, cost: [28, 30, 32], cooldown: [10, 9, 8], v: { nass: [65, 100, 135] }, craft: { nass: 0.6 }, say: (n) => `Stürmt mit der Kugel voran: ${n('nass')} Nässe und weggeschoben. Große Kugel, mehr Nässe.` },
      { name: 'Loslassen', aim: 'linie', range: 11, size: 1.8, cost: [32, 35, 38], cooldown: [11, 10, 9], v: { nass: [75, 115, 155] }, craft: { nass: 0.7 }, say: (n) => `Lässt die Kugel rollen: ${n('nass')} Nässe für alle im Weg. Danach formt er eine neue.` },
      { name: 'Draufklettern', aim: 'selbst', range: 0, size: 1.2, cost: [28, 30, 32], cooldown: [15, 14, 13], v: { nass: [45, 70, 95], flott: [35, 40, 45] }, craft: { nass: 0.4 }, say: (n) => `Rollt 3 s oben auf der Kugel, ${n('flott')} % schneller, über Helfer hinweg: ${n('nass')} Nässe.` },
      { name: 'Lawine', aim: 'linie', range: 14, size: 3.6, cost: [65, 65], cooldown: [80, 65], v: { nass: [130, 200] }, craft: { nass: 0.8 }, say: (n) => `Eine Lawine reißt Gegner mit und setzt sie am Ende ab: ${n('nass')} Nässe.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['muetze', 'schal', 'schuhe', 'pudelmuetze', 'handschuhe', 'schlitten', 'wurfarm'],
  },
  icons: [
    '<circle cx="14" cy="13" r="7"/><path d="M2 8h5M2 13h3M2 18h5M12 10h.01M16 15h.01"/>',
    '<circle cx="10" cy="14" r="6"/><path d="M14 6h7M17 3l4 3-4 3M3 21h18"/>',
    '<circle cx="12" cy="15" r="6"/><circle cx="12" cy="4" r="2"/><path d="M12 6v3M8 8l4-1 4 1M10 14h.01M14 17h.01"/>',
    '<path d="M3 4c8 2 14 8 17 16H3M7 13a2.500 2.500 0 1 0 .1 0M13 16a2 2 0 1 0 .1 0M15 6h.01M19 9h.01"/>',
  ],
  crowd: 1,
  look: (h) => (hasBuff(h, 'obenauf') ? 'konradoben' : null),
  resist: (h) => (hasBuff(h, 'obenauf') ? 1 : 0),
  guardFrom(s, me, src) {
    if (hasBuff(me, 'obenauf') || carried(s, me.id) === undefined) return 1;
    const d = gap(me, src);
    if (d < 0.1) return 1;
    const front = ((src.x - me.x) * Math.sin(me.yaw) + (src.z - me.z) * Math.cos(me.yaw)) / d;
    return front < 0.4 ? 1 : 1 - (SHIELD[0] + (SHIELD[1] - SHIELD[0]) * me.hs[0]);
  },
  step(s, h, dt) {
    const ball = carried(s, h.id);
    if (h.moving) h.hs[0] = Math.min(1, h.hs[0] + GROW * dt);
    if (!ball) {
      h.hs[1] -= dt;
      if (h.hs[1] <= 0) {
        h.hs[0] = 0;
        place(s, h, addThing(s, h, 'schubkugel', h.x, h.z, 3600, { mode: ROLL.push }));
      }
      return;
    }
    ball.t = 3600;
    if (!hasBuff(h, 'obenauf')) {
      ball.mode = ROLL.push;
      ball.hits = [];
      place(s, h, ball);
      return;
    }
    ball.mode = ROLL.ride;
    ball.n = size(h);
    [ball.x, ball.z] = [h.x, h.z];
    // Über Helfer hinweg: Sie weichen zur Seite, die der anderen werden einmal nass.
    const nass = power(h, 2, 'nass', Math.max(1, h.ranks[2]!));
    for (const u of s.helpers) {
      if (u.dry <= 0 || gap(u, h) > h.r + u.r + 0.7) continue;
      const side = Math.sign((u.x - h.x) * Math.cos(h.yaw) - (u.z - h.z) * Math.sin(h.yaw)) || 1;
      shove(s, u, Math.cos(h.yaw) * side, -Math.sin(h.yaw) * side, 9 * dt);
    }
    for (const u of foesNear(s, h.team, h, 1.2)) {
      if (ball.hits.includes(u.id)) continue;
      ball.hits.push(u.id);
      skillHit(s, u, nass, { slow: 0.3, slowT: 1.2 }, h);
      fxSplash(s, u.x, u.z, 0.8, h.team, 0);
    }
  },
  thing(s, t, h, dt) {
    if (t.mode === ROLL.push || t.mode === ROLL.ride) {
      if (h.wet <= 0) return true;
      // Wer nass ist, verliert seine Kugel.
      h.hs[0] = 0;
      h.hs[1] = 0;
      return false;
    }
    const map = runtimeOf(s).map;
    const nx = t.x + t.tx * dt;
    const nz = t.z + t.tz * dt;
    const stop = isBlockedAt(map, nx, nz);
    if (!stop) [t.x, t.z] = [nx, nz];
    const speed = Math.hypot(t.tx, t.tz) || 1;
    const [dx, dz] = [t.tx / speed, t.tz / speed];
    if (t.mode === ROLL.loose) {
      for (const u of foesNear(s, t.team, t, 0.8)) {
        if (t.hits.includes(u.id)) continue;
        t.hits.push(u.id);
        const side = Math.sign((u.x - t.x) * dz - (u.z - t.z) * dx) || 1;
        skillHit(s, u, t.fuse, { push: 1.2, slow: 0.3, slowT: 1 }, h, dz * side + dx, -dx * side + dz);
        fxSplash(s, u.x, u.z, 0.8, t.team, 0);
      }
      if (!stop) return true;
      fxSplash(s, t.x, t.z, 1.8, t.team, 0);
      return false;
    }
    // Lawine: Wer erfasst wird, rutscht mit und wird am Ende abgesetzt.
    for (const u of foesNear(s, t.team, t, 1.9)) if (!t.hits.includes(u.id) && u.sort !== 'lager' && !hasBuff(u, 'festung') && !hasBuff(u, 'wackelfrei')) t.hits.push(u.id);
    const end = stop || t.t <= dt * 1.5;
    const caught: Unit[] = [];
    for (const u of skillTargets(s, t.team)) {
      const i = t.hits.indexOf(u.id);
      if (i < 0 || u.sort === 'lager') continue;
      caught.push(u);
      const side = ((i % 3) - 1) * 0.8;
      const [cx, cz] = [t.x + dx * 1.3 + dz * side, t.z + dz * 1.3 - dx * side];
      // Nur auf freien Boden und ohne durch Hecken zu schlüpfen: Niemand bleibt stecken.
      if (!isBlockedAt(map, cx, cz) && lineFree(map, u.x, u.z, cx, cz, 0.1)) [u.x, u.z] = [cx, cz];
      addBuff(u, 'fest', 0.15, 1);
    }
    if (!end) return true;
    for (const u of caught) {
      [u.x, u.z] = landing(s, u.x, u.z);
      skillHit(s, u, t.fuse, { slow: 0.4, slowT: 1.5 }, h);
    }
    fxSplash(s, t.x, t.z, 3, t.team, 0);
    fxRing(s, t.x, t.z, 3, 0.5, 0, t.team);
    return false;
  },
  cast({ s, h, slot, rank, def, dx, dz, P }) {
    const grown = 0.85 + 0.3 * h.hs[0];
    if (slot === 0) {
      const { map } = runtimeOf(s);
      let far = 0;
      while (far < def.range && lineFree(map, h.x, h.z, h.x + dx * (far + 0.5), h.z + dz * (far + 0.5), 0.4)) far += 0.5;
      const to: [number, number] = [h.x + dx * far, h.z + dz * far];
      startLeap(h, to, 0, rank, 0, to[0], to[1], DASH_SECONDS);
      emit(s, h.team, [[h.x, h.z], to], [FX.wave, 2, t10(h.x), t10(h.z), t10(to[0]), t10(to[1]), t10(def.size), t10(DASH_SECONDS)]);
    } else if (slot === 1) {
      const n = size(h);
      s.things = (s.things ?? []).filter((t) => !(t.by === h.id && t.kind === 'schubkugel' && (t.mode === ROLL.push || t.mode === ROLL.ride)));
      h.buffs = h.buffs.filter((b) => b.k !== 'obenauf');
      send(s, h, ROLL.loose, dx, dz, LOOSE, def.range, n, P('nass') * grown);
      h.hs[0] = 0;
      h.hs[1] = RESHAPE;
    } else if (slot === 2) {
      addBuff(h, 'obenauf', 3, 1);
      addBuff(h, 'flott', 3, P('flott'));
      const ball = carried(s, h.id);
      if (ball) ball.hits = [];
      fxSparkle(s, h.x, h.z, 3, h.team);
    } else {
      send(s, h, ROLL.avalanche, dx, dz, SLIDE, def.range, 220, P('nass'));
      fxRing(s, h.x, h.z, 2.5, 0.5, 0, h.team);
    }
  },
  land(s, h, leap) {
    const [lx, lz] = [leap.tx - leap.fx, leap.tz - leap.fz];
    const len = lx * lx + lz * lz || 1;
    const amt = power(h, 0, 'nass', leap.rank) * (0.85 + 0.3 * h.hs[0]);
    for (const t of skillTargets(s, h.team)) {
      const k = Math.max(0, Math.min(1, ((t.x - leap.fx) * lx + (t.z - leap.fz) * lz) / len));
      if (Math.hypot(t.x - leap.fx - lx * k, t.z - leap.fz - lz * k) - t.r > 1) continue;
      skillHit(s, t, amt, { push: 1.4, slow: 0.3, slowT: 1 }, h, lx, lz);
      fxSplash(s, t.x, t.z, 1, h.team, 0);
    }
  },
  bot({ h, t, d, back, pals, can, cast, inside, aimAt }) {
    if (can(2) && ((back && inside(6) >= 1) || (t && d > 4 && d < 8 && h.dry > h.max * 0.6)) && cast(2)) return;
    if (!t) return;
    if (back) {
      if (d < 6 && can(1)) cast(1, aimAt(t, d / LOOSE));
      return;
    }
    if (can(3) && d < 12 && (inside(9) >= 2 || (t.dry < t.max * 0.55 && pals.length > 0)) && cast(3, aimAt(t, d / SLIDE))) return;
    if (can(0) && d > 1.5 && d < 6 && cast(0, aimAt(t, 0.3))) return;
    if (can(1) && d < 9 && h.hs[0] > 0.3 && cast(1, aimAt(t, d / LOOSE))) return;
  },
};
