import { addBuff, fxRing, fxSparkle, fxSplash, gap, skillHit } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing } from '../types';
import { addThing, capThings, foesNear, freeSpot, thingsOf } from '../things';
import type { HeroModule } from './types';

/* Dora Domino: stellt Dominosteine auf. Fällt einer, fallen die Nachbarn hinterher, und jeder weitere macht nasser. */

export const STONES = 10;
const STONE_LIFE = 30;
/** Abstand in einer Reihe und wie nah ein Nachbar stehen muss, um mitzufallen. */
export const STEP = 1.2;
const LINK = 1.7;
/** Verzögerung von Stein zu Stein. */
const BEAT = 0.14;
/** Jede Stelle weiter in der Kette macht so viel nasser. */
export const CHAIN = 0.16;
const SPLASH = 0.95;
/** So lange nach dem Hinstellen fällt ein Stein nicht von selbst um. */
const SETTLE = 0.6;

export const stonesOf = (s: ArenaState, by: number): Thing[] => thingsOf(s, by).filter((t) => t.kind === 'stein' || t.kind === 'doppelsechs');

/** Die Augen halb zur Kamera gedreht, sonst sähe man in einer Reihe nur die Kanten. */
function shown(yaw: number): number {
  const half = Math.atan(Math.tan(yaw));
  return half * 0.55;
}

/** `mode` merkt sich die Nässe, `tx` die Haltezeit des schweren Steins, `n` die Stelle in der Kette. */
function put(s: ArenaState, h: Hero, x: number, z: number, wet: number, hold = 0): Thing | null {
  if (!freeSpot(s, x, z)) return null;
  const made = addThing(s, h, hold ? 'doppelsechs' : 'stein', x, z, STONE_LIFE, { mode: Math.round(wet), tx: hold, yaw: shown(h.yaw) });
  capThings(s, h.id, (t) => t.kind === 'stein' || t.kind === 'doppelsechs', STONES);
  return made;
}

const falling = (t: Thing): boolean => t.fuse > 0;
function tip(t: Thing, after: number, n: number): void {
  if (falling(t)) return;
  t.fuse = after;
  t.n = n;
}

/** Stellt eine Reihe ab (x, z) in Richtung (dx, dz); `sway` macht daraus eine Schlange. */
function row(s: ArenaState, h: Hero, x: number, z: number, dx: number, dz: number, count: number, wet: number, sway = 0): Thing[] {
  const out: Thing[] = [];
  for (let i = 0; i < count; i += 1) {
    const side = Math.sin(i * 1.15) * sway;
    const made = put(s, h, x + dx * STEP * i - dz * side, z + dz * STEP * i + dx * side, wet);
    if (made) {
      made.yaw = shown(Math.atan2(dx, dz));
      out.push(made);
    }
  }
  return out;
}

export const dora: HeroModule = {
  def: {
    id: 'dora',
    name: 'Dora Domino',
    short: 'Dora',
    role: 'Falle',
    line: 'Stellt Dominosteine auf. Ein Stups, und die ganze Reihe fällt.',
    ease: 3,
    color: '#3f5d9e',
    passive: { name: 'Kettenwirkung', text: 'Jeder weitere Stein in einer Kette macht nasser. Wer auf einen Stein tritt, stupst ihn an.' },
    base: { dry: 610, dryUp: 66, puste: 120, pusteUp: 10, pusteRegen: 3.7, arm: 53, armUp: 5.9, guard: 14, guardUp: 2, speed: 4.2, range: 5.6, every: 1.05, regen: 1.8 },
    abilities: kit(
      { name: 'Reihe legen', aim: 'linie', range: 6.5, size: 1, cost: [28, 30, 32], cooldown: [8, 7.3, 6.6], v: { nass: [42, 60, 78] }, craft: { nass: 0.4 }, say: (n) => `Legt fünf Steine in eine Richtung. Fällt einer: ${n('nass')} Nässe, jeder weitere in der Kette mehr.` },
      { name: 'Doppelsechs', aim: 'punkt', range: 7, size: 1, cost: [32, 35, 38], cooldown: [14, 13, 12], v: { nass: [60, 90, 120], zeit: [0.9, 1.2, 1.5] }, craft: { nass: 0.5 }, say: (n) => `Ein schwerer Stein: ${n('nass')} Nässe und ${n('zeit')} s festhalten. Er gehört auch in eine Reihe.` },
      { name: 'Anstupsen', aim: 'punkt', range: 9, size: 1.2, cost: [15, 15, 15], cooldown: [6, 5.3, 4.6], v: { nass: [35, 50, 65] }, craft: { nass: 0.4 }, say: (n) => `Stupst den nächsten Stein am Ziel an. Ohne Stein stellt sie dort einen hin (${n('nass')} Nässe).` },
      { name: 'Kettenreaktion', aim: 'linie', range: 12, size: 2, cost: [65, 65], cooldown: [75, 60], v: { nass: [65, 100] }, craft: { nass: 0.45 }, say: (n) => `Eine Schlange aus zehn Steinen fällt von selbst: je ${n('nass')} Nässe, immer mehr am Ende.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schuhe', 'handschuhe', 'pudelmuetze', 'laterne'],
  },
  icons: [
    '<rect x="2.500" y="7" width="5" height="11" rx="1"/><rect x="9.500" y="6" width="5" height="11" rx="1"/><rect x="16.500" y="5" width="5" height="11" rx="1"/><path d="M5 12.500h.01M12 11.500h.01M19 10.500h.01"/>',
    '<rect x="6" y="2.500" width="12" height="19" rx="2"/><path d="M6 12h12M9 5.500h.01M15 5.500h.01M9 7.500h.01M15 7.500h.01M9 9.500h.01M15 9.500h.01M9 14.500h.01M15 14.500h.01M9 16.500h.01M15 16.500h.01M9 18.500h.01M15 18.500h.01"/>',
    '<path d="M3 12h7M7 9l3 3-3 3M13 5l6 2-4 13-6-2z"/>',
    '<path d="M4 19c6 0 2-7 8-7s2-7 8-7"/><circle cx="4" cy="19" r="1.500"/><circle cx="12" cy="12" r="1.500"/><circle cx="20" cy="5" r="1.500"/>',
  ],
  crowd: 1,
  cast({ s, h, slot, def, x, z, dx, dz, P }) {
    if (slot === 0) {
      row(s, h, h.x + dx * 1.5, h.z + dz * 1.5, dx, dz, 5, P('nass'));
    } else if (slot === 1) {
      put(s, h, x, z, P('nass'), P('zeit'));
      fxSparkle(s, x, z, 3, h.team);
    } else if (slot === 2) {
      const near = stonesOf(s, h.id).filter((t) => !falling(t) && Math.hypot(t.x - x, t.z - z) <= 3).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      const stone = near ?? put(s, h, x, z, P('nass'));
      if (stone) tip(stone, near ? BEAT : 0.45, 0);
      fxRing(s, x, z, def.size, 0.4, 1, h.team);
    } else {
      // Sie beginnt kurz vor dem Ziel und schlängelt sich quer durch.
      const made = row(s, h, h.x + dx * 1.5, h.z + dz * 1.5, dx, dz, STONES, P('nass'), def.size / 2);
      if (made[0]) tip(made[0], 0.8, 0);
      // Die Kette reißt nicht, auch wenn ein Platz belegt war.
      made.forEach((t, i) => i > 0 && tip(t, 0.8 + i * BEAT, i));
    }
  },
  thing(s, t, h, dt) {
    if (!falling(t)) {
      if (t.t < STONE_LIFE - SETTLE && foesNear(s, t.team, t, 0.35).length > 0) tip(t, 0.05, 0);
      return true;
    }
    t.fuse -= dt;
    if (t.fuse > 0) return true;
    const heavy = t.kind === 'doppelsechs';
    fxSplash(s, t.x, t.z, heavy ? 1.6 : SPLASH, t.team, 0);
    const amt = t.mode * (1 + CHAIN * Math.min(6, t.n));
    for (const u of foesNear(s, t.team, t, heavy ? 1.5 : SPLASH)) skillHit(s, u, amt, heavy ? { fest: t.tx } : { slow: 0.2, slowT: 0.8 }, h);
    for (const o of stonesOf(s, h.id)) if (o !== t && gap(o, t) <= LINK) tip(o, BEAT, t.n + 1);
    return false;
  },
  bot({ s, h, t, d, foes, back, can, cast, aimAt }) {
    const stones = stonesOf(s, h.id);
    const loaded = stones.find((o) => !falling(o) && foes.some((f) => gap(f, o) <= 1.4 || stones.some((n) => gap(n, o) <= LINK && gap(f, n) <= 1.3)));
    if (loaded && can(2) && cast(2, { x: loaded.x, z: loaded.z })) return;
    if (!t) return;
    if (back) {
      if (d < 7 && can(1) && cast(1, { x: h.x + (t.x - h.x) * 0.4, z: h.z + (t.z - h.z) * 0.4 })) return;
      return;
    }
    if (can(3) && d < 11 && d > 2 && (foes.length >= 2 || t.dry < t.max * 0.65) && cast(3, aimAt(t, 0.8))) return;
    if (can(1) && d < 7.5 && cast(1, aimAt(t, 0.4))) return;
    if (can(0) && d < 7.5 && d > 1.8 && cast(0, aimAt(t, 0.3))) return;
    if (can(2) && d < 9 && cast(2, aimAt(t, 0.45))) return;
  },
};
