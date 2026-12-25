import { addArea, addBuff, addShot, emit, FX, fxRing, fxSparkle, fxSplash, gap, sees, skillHit, t10 } from '../core';
import { power } from '../abilities';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing, Unit } from '../types';
import { addThing, capThings, foesNear, freeSpot, thingsOf } from '../things';
import { LOOK, type HeroModule } from './types';

/* Meta Mühle: wie im Spiel Mühle stellt sie Fässer auf Punkte; drei in einer Reihe sind eine Mühle. */

/** Abstand der Punkte, auf denen Fässer stehen (m). */
export const GRID = 2;
export const BARRELS = 4;
const BARREL_LIFE = 35;
const RANGE = 5;
const EVERY = 2.1;
const MILL_EVERY = 1.6;
const SPIN_EVERY = 0.55;
const REFUND = 25;
/** Die vier Richtungen einer Reihe: waagrecht, senkrecht und beide Schrägen. */
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

export const barrelsOf = (s: ArenaState, by: number): Thing[] => thingsOf(s, by).filter((t) => t.kind === 'fass');
/** Nässe eines Fasswurfs nach dem Rang von „Fass setzen“ (auch wenn W oder R eines hinstellen). */
const barrelAmt = (h: Hero): number => power(h, 0, 'nass', Math.max(1, h.ranks[0]!));
const key = (x: number, z: number): string => `${Math.round(x / GRID)},${Math.round(z / GRID)}`;

/** Alle Reihen aus drei Fässern, je als Liste der Kennungen. */
export function mills(list: readonly Thing[]): number[][] {
  const at = new Map(list.map((t) => [key(t.x, t.z), t.id]));
  const out: number[][] = [];
  for (const t of list) {
    for (const [a, b] of DIRS) {
      const one = at.get(key(t.x - a * GRID, t.z - b * GRID));
      const two = at.get(key(t.x + a * GRID, t.z + b * GRID));
      if (one !== undefined && two !== undefined) out.push([one, t.id, two]);
    }
  }
  return out;
}

/** Freier Rasterpunkt nahe (x, z). */
function snap(s: ArenaState, list: readonly Thing[], x: number, z: number, skip?: Thing): [number, number] | null {
  const taken = new Set(list.filter((t) => t !== skip).map((t) => key(t.x, t.z)));
  const gx = Math.round(x / GRID);
  const gz = Math.round(z / GRID);
  const near: [number, number][] = [];
  for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) near.push([(gx + i) * GRID, (gz + j) * GRID]);
  near.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
  return near.find(([px, pz]) => !taken.has(key(px, pz)) && freeSpot(s, px, pz)) ?? null;
}

/** Nach jedem Stellen: Wurde eine neue Mühle geschlossen, gibt es Puste zurück. */
function settle(s: ArenaState, h: Hero, before: number): void {
  const list = barrelsOf(s, h.id);
  const now = mills(list);
  if (now.length <= before) return;
  h.puste = Math.min(h.s.maxPuste, h.puste + REFUND);
  for (const id of now[now.length - 1]!) {
    const t = list.find((o) => o.id === id)!;
    fxRing(s, t.x, t.z, 1.2, 0.8, 1, h.team);
    t.t = BARREL_LIFE;
  }
}

function place(s: ArenaState, h: Hero, x: number, z: number, amt: number, refund = true): Thing | null {
  const list = barrelsOf(s, h.id);
  const before = mills(list).length;
  const to = snap(s, list, x, z);
  if (!to) return null;
  const made = addThing(s, h, 'fass', to[0], to[1], BARREL_LIFE, { fuse: 0.8, n: Math.round(amt), yaw: 0 });
  capThings(s, h.id, (t) => t.kind === 'fass', BARRELS);
  fxSplash(s, to[0], to[1], 0.8, h.team, 0);
  if (refund) settle(s, h, before);
  return made;
}

export const meta: HeroModule = {
  def: {
    id: 'meta',
    name: 'Meta Mühle',
    short: 'Meta',
    role: 'Aufbau',
    line: 'Stellt Schneefässer auf, die von selbst werfen – am besten drei in einer Reihe.',
    ease: 3,
    color: '#8c5a3c',
    passive: { name: 'Mühle zu!', text: 'Drei Fässer in einer Reihe sind eine Mühle: Sie werfen schneller, und Meta bekommt Puste zurück.' },
    base: { dry: 570, dryUp: 62, puste: 130, pusteUp: 11, pusteRegen: 4, arm: 47, armUp: 5.2, guard: 12, guardUp: 2, speed: 4.1, range: 5.4, every: 1.05, regen: 1.8 },
    abilities: kit(
      { name: 'Fass setzen', aim: 'punkt', range: 6, size: 1, cost: [28, 30, 32], cooldown: [6, 5.5, 5], v: { nass: [15, 22, 29] }, craft: { nass: 0.18 }, say: (n) => `Stellt ein Schneefass auf, das von selbst wirft: ${n('nass')} Nässe je Wurf. Höchstens vier.` },
      { name: 'Fass rücken', aim: 'punkt', range: 8, size: 1, cost: [15, 15, 15], cooldown: [8, 7, 6], v: { nass: [30, 50, 70] }, craft: { nass: 0.4 }, say: (n) => `Rückt ein Fass an diesen Punkt, so schließt man eine Mühle. Beim Landen ${n('nass')} Nässe ringsum.` },
      { name: 'Mehlstaub', aim: 'punkt', range: 7, size: 2.6, cost: [30, 34, 38], cooldown: [14, 13, 12], v: { zeit: [3, 3.6, 4.2], blind: [35, 45, 55] }, say: (n) => `${n('zeit')} s Mehlwolke: Gegner darin werfen oft daneben (${n('blind')} %), dein Team ist darin kaum zu sehen.` },
      { name: 'Zwickmühle', aim: 'selbst', range: 0, size: 1, cost: [65, 65], cooldown: [75, 60], v: { zeit: [4, 6] }, say: (n) => `Ihre Mühle dreht sich ${n('zeit')} s lang und wirft ohne Pause. Fehlt eine, baut sie eine vor sich.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schuhe', 'pudelmuetze', 'handschuhe', 'laterne'],
  },
  icons: [
    '<path d="M7 4h10c2.500 5 2.500 11 0 16H7C4.500 15 4.500 9 7 4zM5.500 9h13M5.500 15h13"/>',
    '<rect x="3" y="8" width="8" height="9" rx="2.500"/><path d="M13 12.500h8M18 9l3 3.500-3 3.500"/>',
    '<circle cx="8" cy="14" r="4"/><circle cx="14" cy="10" r="5"/><circle cx="17" cy="16" r="3"/><path d="M5 6h.01M20 5h.01M9 20h.01"/>',
    '<rect x="3" y="3" width="18" height="18"/><rect x="8" y="8" width="8" height="8"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  ],
  crowd: 0,
  step(_s, h, dt) {
    h.hs[0] = Math.max(0, h.hs[0] - dt);
  },
  cast({ s, h, slot, def, x, z, dx, dz, P }) {
    if (slot === 0) place(s, h, x, z, P('nass'));
    else if (slot === 1) {
      const list = barrelsOf(s, h.id);
      if (list.length === 0) {
        place(s, h, x, z, barrelAmt(h));
        return;
      }
      const before = mills(list).length;
      const to = snap(s, list, x, z);
      if (!to) return;
      // Lieber ein Fass, das in keiner Mühle steht; davon das älteste, mit dem am Ziel eine Mühle entsteht.
      const used = new Set(mills(list).flat());
      const moved = [...list].sort((a, b) => score(b) - score(a))[0]!;
      function score(t: Thing): number {
        const next = list.map((o) => (o === t ? { ...o, x: to![0], z: to![1] } : o));
        return mills(next).length * 10 + (used.has(t.id) ? 0 : 5) - list.indexOf(t);
      }
      moved.x = to[0];
      moved.z = to[1];
      moved.t = Math.max(moved.t, 20);
      for (const t of foesNear(s, h.team, moved, 1.6)) skillHit(s, t, P('nass'), {}, h);
      fxSplash(s, moved.x, moved.z, 1.6, h.team, 0);
      settle(s, h, before);
    } else if (slot === 2) {
      addArea(s, { kind: 'mehlstaub', team: h.team, by: h.id, x, z, r: def.size, t: P('zeit'), v: P('blind') });
      fxRing(s, x, z, def.size, 0.6, 0, h.team);
    } else {
      if (mills(barrelsOf(s, h.id)).length === 0) {
        // Eine Reihe quer zur Blickrichtung, zwei Schritte vor ihr.
        const fx = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) : 0;
        const fz = fx ? 0 : Math.sign(dz) || 1;
        const cx = Math.round(h.x / GRID) * GRID + fx * GRID;
        const cz = Math.round(h.z / GRID) * GRID + fz * GRID;
        for (const k of [-1, 0, 1]) place(s, h, cx + fz * k * GRID, cz + fx * k * GRID, barrelAmt(h), false);
      }
      h.hs[0] = P('zeit');
      for (const t of barrelsOf(s, h.id)) t.t = Math.max(t.t, h.hs[0] + 3);
      fxSparkle(s, h.x, h.z, 1, h.team);
    }
  },
  thing(s, t, h, dt) {
    const list = barrelsOf(s, h.id);
    const inMill = mills(list).some((m) => m.includes(t.id));
    const spin = inMill && h.hs[0] > 0;
    t.yaw = spin ? (t.yaw + dt * 12) % (Math.PI * 2) : t.yaw;
    t.fuse -= dt;
    if (t.fuse > 0 && !(spin && t.fuse > SPIN_EVERY)) return true;
    if (t.fuse > 0) t.fuse = SPIN_EVERY;
    else {
      const target = foesNear(s, t.team, t, RANGE).filter((u) => sees(t.team, u)).sort((a, b) => gap(a, t) - gap(b, t))[0];
      if (!target) {
        t.fuse = 0.2;
        return true;
      }
      t.fuse = spin ? SPIN_EVERY : inMill ? MILL_EVERY : EVERY;
      const d = gap(t, target);
      const amt = (t.n + h.level) * (inMill ? 1.2 : 1);
      addShot(s, { team: t.team, by: h.id, look: LOOK.schnee, x: t.x, z: t.z, dx: 0, dz: 0, speed: 13, left: 30, r: 0.3, amt, home: target.id, skill: false });
      emit(s, t.team, [[t.x, t.z], [target.x, target.z]], [FX.throw, LOOK.schnee, t10(t.x), t10(t.z), t10(target.x), t10(target.z), Math.round((d / 13) * 100), t.team, 9]);
    }
    return true;
  },
  areas: {
    mehlstaub(s, a) {
      for (const u of foesNear(s, a.team, a, a.r)) addBuff(u, 'geblendet', 0.6, a.v);
      return a.t > 0;
    },
  },
  bot({ s, h, t, d, foes, back, can, cast, inside, aimAt }) {
    const list = barrelsOf(s, h.id);
    if (can(2) && t && d < 7 && cast(2, back ? { x: h.x, z: h.z } : aimAt(t, 0.2))) return;
    if (back) return;
    // Woran sich die Fässer lohnen: Gegenüber, sonst Helfer der anderen.
    const u = t ?? s.helpers.find((o) => o.team !== h.team && sees(h.team, o) && gap(o, h) < 8) ?? null;
    if (can(3) && (inside(8) >= 1 || (foes.length === 0 && u && mills(list).length > 0)) && u && cast(3, { x: u.x, z: u.z })) return;
    if (!u) return;
    const du = gap(h, u);
    if (du > 10) return;
    // Zwei in einer Reihe: den dritten Punkt füllen.
    const third = gapSpot(list, u);
    if (third && Math.hypot(third[0] - h.x, third[1] - h.z) <= 6.2 && can(0) && cast(0, { x: third[0], z: third[1] })) return;
    if (third && can(1) && list.length >= 3 && mills(list).length === 0 && Math.hypot(third[0] - h.x, third[1] - h.z) <= 8 && cast(1, { x: third[0], z: third[1] })) return;
    const k = Math.min(1, 3.5 / du);
    const front = { x: u.x - (u.x - h.x) * k, z: u.z - (u.z - h.z) * k };
    if (can(0) && list.filter((o) => gap(o, u) <= RANGE).length < 4 && cast(0, front)) return;
    const stray = list.find((o) => gap(o, u) > RANGE + 3);
    if (stray && can(1) && cast(1, front)) return;
  },
};

/** Freier Punkt, der zwei Fässer nahe beim Ziel zur Mühle macht. */
function gapSpot(list: readonly Thing[], u: Unit): [number, number] | null {
  const at = new Set(list.map((t) => key(t.x, t.z)));
  for (const t of list) {
    if (gap(t, u) > RANGE + 1) continue;
    for (const [a, b] of DIRS) {
      for (const k of [1, -1]) {
        const two: [number, number] = [t.x + a * GRID * k, t.z + b * GRID * k];
        if (!at.has(key(...two))) continue;
        for (const three of [[t.x - a * GRID * k, t.z - b * GRID * k], [t.x + a * GRID * 2 * k, t.z + b * GRID * 2 * k]] as [number, number][]) if (!at.has(key(...three))) return three;
      }
    }
  }
  return null;
}
