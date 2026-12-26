import { skillTargets } from '../abilities';
import { addBuff, buff, dropBuff, emit, FX, fxRing, fxSparkle, fxSplash, gap, hasBuff, runtimeOf, sees, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { addThing, capThings, foesNear, freeSpot } from '../things';
import type { HeroModule } from './types';

/* Benno Bauklotz: stapelt Klötze, wirft von oben weiter und baut dem Team eine Schneeburg. */

/** So viel weiter wirft er auf seinem Turm (m). */
export const TOWER_RANGE = 2;
/** So viel mehr Schutz hat er dort oben. */
const TOWER_GUARD = 20;
const FORT_RADIUS = 3.2;
/** Gegnerisches, das seine Schaufel wegräumt: Flächen und aufgestellte Fallen. */
const PATCHES = ['spur', 'banane', 'rutsche', 'teppich', 'mehlstaub', 'ofentuer', 'laterne'];
const TRAPS = ['huegel', 'stein', 'doppelsechs', 'fass', 'rampe', 'loch', 'stab', 'klotz'];

/** Ist jemand in Wurfweite, gegen den sich das Stehenbleiben lohnt? */
function worthIt(s: ArenaState, h: Hero): boolean {
  const range = h.s.range + 0.5;
  return (
    foesNear(s, h.team, h, range).some((u) => sees(h.team, u)) ||
    [...s.snowmen, ...s.banners].some((f) => f.team !== h.team && f.dry > 0 && gap(h, f) - f.r <= range)
  );
}

export const benno: HeroModule = {
  def: {
    id: 'benno',
    name: 'Benno Bauklotz',
    short: 'Benno',
    role: 'Baumeister',
    line: 'Stapelt Klötze zum Turm und baut eine Burg fürs ganze Team.',
    ease: 2,
    color: '#d9a036',
    passive: { name: 'Von oben', text: 'Auf seinem Klötzeturm wirft er 2 m weiter und ist besser geschützt. Zum Heruntersteigen loslaufen.' },
    base: { dry: 660, dryUp: 74, puste: 115, pusteUp: 10, pusteRegen: 3.6, arm: 57, armUp: 6.2, guard: 20, guardUp: 3, speed: 4.2, range: 5, every: 1.05, regen: 2 },
    abilities: kit(
      { name: 'Hochbauen', aim: 'selbst', range: 0, size: 1, cost: [25, 27, 29], cooldown: [12, 11, 10], v: { zeit: [5, 6, 7], tempo: [20, 30, 40] }, say: (n) => `Steigt ${n('zeit')} s auf einen Klötzeturm: nicht zu schieben, 2 m weiter und ${n('tempo')} % schneller werfen.` },
      { name: 'Klotzrutsche', aim: 'linie', range: 6, size: 2.2, cost: [30, 33, 36], cooldown: [9, 8.3, 7.6], v: { nass: [80, 120, 160] }, craft: { nass: 0.7 }, say: (n) => `Der Turm kippt nach vorn: ${n('nass')} Nässe und weggeschoben. Vom Turm aus reicht er weiter.` },
      { name: 'Schneeschaufel', aim: 'kegel', range: 4.5, size: 0.8, cost: [22, 24, 26], cooldown: [11, 10, 9], v: { nass: [45, 70, 95] }, craft: { nass: 0.5 }, say: (n) => `Schaufelt Mauern, Pfützen und Fallen der anderen weg. Wer davor steht: ${n('nass')} Nässe.` },
      { name: 'Schneeburg', aim: 'punkt', range: 5, size: FORT_RADIUS, cost: [60, 60], cooldown: [80, 65], v: { zeit: [8, 11], schutz: [25, 40] }, say: (n) => `Eine Burg für ${n('zeit')} s: Wer vom Team darin steht, wirft 2 m weiter und hat ${n('schutz')} Schutz mehr.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['muetze', 'handschuhe', 'wurfarm', 'schuhe', 'pudelmuetze', 'schal', 'kessel'],
  },
  icons: [
    '<rect x="7" y="15" width="10" height="6"/><rect x="8" y="9" width="8" height="6"/><rect x="9" y="3" width="6" height="6"/>',
    '<rect x="3" y="14" width="7" height="7"/><rect x="9" y="9" width="6" height="6" transform="rotate(25 12 12)"/><rect x="15" y="3" width="6" height="6" transform="rotate(45 18 6)"/><path d="M13 20h8"/>',
    '<path d="M14 3l7 7M18 6.500l-8 8M6 11l7 7-4 3c-3 1-7-3-6-6z"/>',
    '<path d="M3 21V9h3v3h3V9h6v3h3V9h3v12zM10 21v-4a2 2 0 0 1 4 0v4"/>',
  ],
  crowd: 1,
  look: (h) => (hasBuff(h, 'turm') ? 'bennoturm' : null),
  resist: (h) => (hasBuff(h, 'turm') ? 1 : 0),
  holds: (s, h) => hasBuff(h, 'turm') && h.dry > h.max * 0.3 && worthIt(s, h),
  stats(h, out) {
    if (!hasBuff(h, 'turm')) return;
    out.range += TOWER_RANGE;
    out.guard += TOWER_GUARD;
    out.every /= 1 + buff(h, 'turm');
    out.speed = 0;
  },
  step(s, h, dt) {
    if (!hasBuff(h, 'turm')) return;
    // Menschen steigen herunter, sobald sie losgehen; Bots, wenn es sich nicht mehr lohnt.
    if (h.by) {
      if (h.stick || h.order.k === 'move' || h.order.k === 'advance') dropBuff(h, 'turm');
      return;
    }
    h.hs[0] = worthIt(s, h) && h.dry > h.max * 0.3 ? 0 : h.hs[0] + dt;
    if (h.hs[0] > 0.5) dropBuff(h, 'turm');
  },
  cast({ s, h, slot, def, x, z, dx, dz, P }) {
    if (slot === 0) {
      h.hs[0] = 0;
      h.order = { k: 'none' };
      h.stick = null;
      addBuff(h, 'turm', P('zeit'), P('tempo'));
      fxSplash(s, h.x, h.z, 1.2, h.team, 0);
    } else if (slot === 1) {
      const high = hasBuff(h, 'turm');
      dropBuff(h, 'turm');
      const far = def.range + (high ? 1.5 : 0);
      for (const t of skillTargets(s, h.team)) {
        const along = (t.x - h.x) * dx + (t.z - h.z) * dz;
        const side = Math.abs((t.x - h.x) * dz - (t.z - h.z) * dx);
        if (along < -0.3 || along > far + t.r || side > def.size / 2 + t.r) continue;
        skillHit(s, t, P('nass'), { push: 1.6, slow: 0.3, slowT: 1.2 }, h, dx, dz);
        fxSplash(s, t.x, t.z, 0.8, h.team, 0);
      }
      for (let d = 1.2; d <= far; d += 1.2) {
        const [kx, kz] = [h.x + dx * d, h.z + dz * d];
        if (freeSpot(s, kx, kz)) addThing(s, h, 'klotz', kx, kz, 1.6, { yaw: h.yaw + d });
      }
      capThings(s, h.id, (t) => t.kind === 'klotz', 6);
      emit(s, h.team, [[h.x, h.z], [h.x + dx * far, h.z + dz * far]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * far), t10(h.z + dz * far), t10(def.size), 3]);
    } else if (slot === 2) {
      shovel(s, h, dx, dz, def.range, def.size, P('nass'));
    } else {
      for (const old of s.things ?? []) if (old.by === h.id && old.kind === 'schneeburg') old.t = 0;
      s.things = (s.things ?? []).filter((t) => !(t.kind === 'schneeburg' && t.by === h.id));
      addThing(s, h, 'schneeburg', x, z, P('zeit'), { n: Math.round(P('schutz')), yaw: 0 });
      fxRing(s, x, z, def.size, 0.8, 1, h.team);
      fxSparkle(s, x, z, 1, h.team);
    }
  },
  thing(s, t) {
    if (t.kind !== 'schneeburg') return true;
    for (const f of s.heroes) if (f.team === t.team && f.wet <= 0 && gap(f, t) <= FORT_RADIUS) addBuff(f, 'burg', 0.25, t.n);
    return true;
  },
  bot({ s, h, t, d, foes, pals, back, can, cast, inside, aimAt }) {
    const near = (p: { x: number; z: number }, r: number): boolean => gap(p, h) <= r;
    const junk = s.walls.some((w) => w.team !== h.team && w.cells.some((c) => near({ x: (c % 72) - 35.5, z: Math.floor(c / 72) - 35.5 }, 3.5))) || (s.things ?? []).some((o) => o.team !== h.team && TRAPS.includes(o.kind) && near(o, 4));
    if (junk && can(2)) {
      const o = (s.things ?? []).find((o) => o.team !== h.team && TRAPS.includes(o.kind) && near(o, 4)) ?? t;
      if (cast(2, o ? { x: o.x, z: o.z } : {})) return;
    }
    if (can(3) && !back && inside(9) >= 1 && (pals.length > 0 || foes.length >= 2) && cast(3, { x: h.x, z: h.z })) return;
    if (!t) return;
    if (can(1) && d < (hasBuff(h, 'turm') ? 7 : 5.5) && cast(1, aimAt(t, 0.1))) return;
    if (can(2) && d < 4 && cast(2, aimAt(t, 0.1))) return;
    if (!back && can(0) && d > 4 && d < h.s.range + 2 && inside(5) === 0 && h.dry > h.max * 0.65 && cast(0)) return;
  },
};

/** Räumt im Fächer vor ihm Schneemauern, Flächen und Fallen der anderen weg und wirft den Schnee auf sie. */
function shovel(s: ArenaState, h: Hero, dx: number, dz: number, range: number, half: number, amt: number): void {
  const inCone = (x: number, z: number, pad: number): boolean => {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d > range + pad) return false;
    if (d < 0.8 + pad) return true;
    return Math.acos(Math.max(-1, Math.min(1, ((x - h.x) * dx + (z - h.z) * dz) / d))) <= half + Math.asin(Math.min(1, pad / d));
  };
  const { map } = runtimeOf(s);
  for (const w of s.walls) if (w.cells.some((c) => inCone((c % 72) - 36 + map.cell / 2, Math.floor(c / 72) - 36 + map.cell / 2, 0.5))) w.t = 0;
  s.areas = s.areas.filter((a) => !(a.team !== h.team && PATCHES.includes(a.kind) && inCone(a.x, a.z, a.r)));
  if (s.things) s.things = s.things.filter((o) => !(o.team !== h.team && TRAPS.includes(o.kind) && inCone(o.x, o.z, 0.5)));
  for (const t of skillTargets(s, h.team)) if (inCone(t.x, t.z, t.r)) skillHit(s, t, amt, { push: 1, slow: 0.25, slowT: 1 }, h, t.x - h.x, t.z - h.z);
  emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * range), t10(h.z + dz * range), 30, 3]);
}
