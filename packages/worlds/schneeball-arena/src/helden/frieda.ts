import { addBuff, dryUp, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, shove, skillHit } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing } from '../types';
import { addThing, capThings, foesNear, freeSpot, thingsOf } from '../things';
import { LOOK, type HeroModule } from './types';

/* Schäferin Frieda: wie im Spiel „Wölfe und Schafe“ versperren ihre Schafe den Weg. */

/** Was ein Schaf gerade tut (`Thing.mode`). */
export const SHEEP = { follow: 0, post: 1, run: 2, herd: 3 } as const;
export const FLOCK_MAX = 3;
export const HERD_SIZE = 5;
/** So oft gesellt sich ein neues Schaf zu ihr (s). */
const GATHER = 9;
const FOREVER = 3600;

const flock = (s: ArenaState, h: Hero): Thing[] => thingsOf(s, h.id).filter((t) => t.mode !== SHEEP.herd);

function gather(s: ArenaState, h: Hero): Thing {
  const x = h.x - Math.sin(h.yaw) * 1.2;
  const z = h.z - Math.cos(h.yaw) * 1.2;
  const made = addThing(s, h, 'schaf', freeSpot(s, x, z) ? x : h.x, freeSpot(s, x, z) ? z : h.z, FOREVER);
  capThings(s, h.id, (t) => t.mode !== SHEEP.herd, FLOCK_MAX);
  return made;
}

/** Ein Schritt Richtung (x, z); Schafe springen über kleine Hindernisse. Rückgabe: angekommen. */
function walk(t: Thing, x: number, z: number, speed: number, dt: number): boolean {
  const d = Math.hypot(x - t.x, z - t.z);
  const step = speed * dt;
  if (d <= step) {
    [t.x, t.z] = [x, z];
    return true;
  }
  t.yaw = Math.atan2(x - t.x, z - t.z);
  t.x += ((x - t.x) / d) * step;
  t.z += ((z - t.z) / d) * step;
  return false;
}

export const frieda: HeroModule = {
  def: {
    id: 'frieda',
    name: 'Schäferin Frieda',
    short: 'Frieda',
    role: 'Hilfe',
    line: 'Ihre Schafe versperren den Weg und trotten, wohin sie pfeift.',
    ease: 2,
    color: '#7f9a4f',
    passive: { name: 'Warme Wolle', text: 'Bis zu drei Schafe folgen ihr. Neben einem Schaf trocknet sie schneller.' },
    base: { dry: 590, dryUp: 64, puste: 120, pusteUp: 10, pusteRegen: 3.8, arm: 50, armUp: 5.6, guard: 13, guardUp: 2.2, speed: 4.2, range: 5.6, every: 1.05, regen: 1.9 },
    abilities: kit(
      { name: 'Schaf schicken', aim: 'punkt', range: 8, size: 1.2, cost: [26, 28, 30], cooldown: [10, 9, 8], v: { zeit: [5, 6, 7], nass: [40, 65, 90] }, craft: { nass: 0.5 }, say: (n) => `Ein Schaf stellt sich ${n('zeit')} s in den Weg: Niemand kommt durch, wer hineinläuft wird ${n('nass')} nass.` },
      { name: 'Pfiff', aim: 'selbst', range: 0, size: 6, cost: [28, 30, 32], cooldown: [13, 12, 11], v: { nass: [40, 65, 90], trocken: [30, 50, 70] }, craft: { nass: 0.5, trocken: 0.3 }, say: (n) => `Alle Schafe rennen zurück und drängeln: ${n('nass')} Nässe. Freunde in der Nähe trocknen ${n('trocken')}.` },
      { name: 'Wollknäuel', aim: 'linie', range: 8.5, size: 1.1, cost: [32, 35, 38], cooldown: [12, 11, 10], v: { zeit: [1.1, 1.4, 1.7], nass: [30, 50, 70] }, craft: { nass: 0.5 }, say: (n) => `Wirft ein Knäuel: Wer es abbekommt, steht ${n('zeit')} s eingewickelt fest (${n('nass')} Nässe).` },
      { name: 'Die ganze Herde', aim: 'linie', range: 20, size: 5, cost: [65, 65], cooldown: [80, 65], v: { nass: [110, 170] }, craft: { nass: 0.7 }, say: (n) => `Fünf Schafe trotten den Weg entlang und schieben alle beiseite: ${n('nass')} Nässe.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schuhe', 'handschuhe', 'pudelmuetze', 'schal'],
  },
  icons: [
    '<circle cx="9" cy="12" r="4"/><circle cx="14" cy="11" r="3.500"/><circle cx="18" cy="9" r="2.500"/><path d="M8 16v4M14 15v5M3 8l3 2"/>',
    '<circle cx="8" cy="14" r="5"/><path d="M12 11h9v4h-7M15 4v3M20 6l-2 2M10 4l2 2"/>',
    '<circle cx="11" cy="11" r="7.500"/><path d="M5 7c5 2 9 6 11 11M4 12c4 0 8 3 9 6M9 4c4 3 8 6 9 9M17 17c2 3 3 4 5 4"/>',
    '<circle cx="6" cy="8" r="3"/><circle cx="14" cy="6" r="3"/><circle cx="10" cy="14" r="3"/><circle cx="18" cy="13" r="3"/><path d="M4 21h14M15 18l3 3-3 3"/>',
  ],
  crowd: 0,
  step(s, h, dt) {
    h.hs[0] += dt;
    const mine = flock(s, h);
    if (mine.length >= FLOCK_MAX) h.hs[0] = 0;
    else if (h.hs[0] >= GATHER) {
      h.hs[0] = 0;
      gather(s, h);
    }
    if (mine.some((t) => gap(t, h) <= 3)) dryUp(s, h, (5 + h.level) * dt, h);
  },
  cast({ s, h, slot, def, x, z, dx, dz, P, line }) {
    if (slot === 0) {
      const free = flock(s, h).filter((t) => t.mode !== SHEEP.post).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      const sheep = free ?? gather(s, h);
      Object.assign(sheep, { mode: SHEEP.post, tx: x, tz: z, fuse: P('zeit'), n: Math.round(P('nass')), hits: [] });
      fxRing(s, x, z, def.size, 0.5, 5, h.team);
    } else if (slot === 1) {
      if (flock(s, h).length === 0) gather(s, h);
      for (const t of flock(s, h)) Object.assign(t, { mode: SHEEP.run, fuse: 0, n: Math.round(P('nass')), hits: [] });
      for (const f of s.heroes) {
        if (f.team !== h.team || !isUp(f) || gap(f, h) > def.size) continue;
        dryUp(s, f, P('trocken'), h);
        addBuff(f, 'flott', 2, 0.2);
        fxHearts(s, f.x, f.z, 0.8, h.team);
      }
    } else if (slot === 2) {
      line(LOOK.schnee, 11, P('nass'), { fest: P('zeit'), size: 26 });
    } else {
      for (const old of thingsOf(s, h.id)) if (old.mode === SHEEP.herd) old.t = 0;
      const speed = 6;
      for (let i = 0; i < HERD_SIZE; i += 1) {
        const off = (i - (HERD_SIZE - 1) / 2) * (def.size / HERD_SIZE);
        const back = i % 2 ? 0 : -0.8;
        addThing(s, h, 'schaf', h.x - dz * off + dx * back, h.z + dx * off + dz * back, def.range / speed, { mode: SHEEP.herd, tx: dx * speed, tz: dz * speed, n: Math.round(P('nass')), yaw: Math.atan2(dx, dz) });
      }
      fxSparkle(s, h.x, h.z, 1, h.team);
    }
  },
  thing(s, t, h, dt) {
    const hit = (r: number, push: (u: { x: number; z: number }) => readonly [number, number], far: number): void => {
      for (const u of foesNear(s, t.team, t, r)) {
        const [px, pz] = push(u);
        shove(s, u, px, pz, far);
        if (t.hits.includes(u.id)) continue;
        t.hits.push(u.id);
        skillHit(s, u, t.n, { slow: 0.3, slowT: 1.2 }, h);
        fxSplash(s, u.x, u.z, 0.6, t.team, 0);
      }
    };
    if (t.mode === SHEEP.herd) {
      t.x += t.tx * dt;
      t.z += t.tz * dt;
      // Zur Seite und ein Stück mit.
      hit(0.8, (u) => {
        const side = Math.sign((u.x - t.x) * t.tz - (u.z - t.z) * t.tx) || 1;
        return [t.tz * side + t.tx * 0.5, -t.tx * side + t.tz * 0.5];
      }, 7 * dt);
      return Math.abs(t.x) < 35.5 && Math.abs(t.z) < 35.5;
    }
    if (t.mode === SHEEP.post) {
      if (walk(t, t.tx, t.tz, 9, dt)) {
        t.fuse -= dt;
        hit(0.9, (u) => [u.x - t.x, u.z - t.z], 9 * dt);
        if (t.fuse <= 0) t.mode = SHEEP.follow;
      }
      return true;
    }
    // Sie folgen ihr in einem kleinen Halbkreis.
    const nth = flock(s, h).indexOf(t);
    const a = h.yaw + Math.PI + (nth - 1) * 0.9;
    const [gx, gz] = [h.x + Math.sin(a) * 1.4, h.z + Math.cos(a) * 1.4];
    if (t.mode === SHEEP.run) {
      const home = walk(t, gx, gz, 9, dt);
      hit(0.8, (u) => [gx - t.x + (u.x - t.x), gz - t.z + (u.z - t.z)], 6 * dt);
      if (home) t.mode = SHEEP.follow;
    } else if (Math.hypot(gx - t.x, gz - t.z) > 14) [t.x, t.z] = [h.x, h.z];
    else if (Math.hypot(gx - t.x, gz - t.z) > 0.4) walk(t, gx, gz, 5.5, dt);
    return true;
  },
  bot({ s, h, t, d, pals, back, weak, can, cast, aimAt }) {
    const near = thingsOf(s, h.id).filter((o) => o.mode === SHEEP.follow);
    if (can(1) && (weak.dry < weak.max * 0.6 || (t && near.length === 0 && pals.length > 0) || thingsOf(s, h.id).some((o) => o.mode === SHEEP.post && t && gap(o, t) > 4 && gap(h, t) < gap(o, t))) && cast(1)) return;
    if (!t) return;
    if (can(2) && d < 8 && cast(2, aimAt(t, d / 11))) return;
    // Zwischen sich und das Gegenüber; auf der Jagd hinter das Gegenüber.
    if (can(0) && d < 9 && cast(0, back || h.dry < h.max * 0.5 ? { x: h.x + (t.x - h.x) * 0.6, z: h.z + (t.z - h.z) * 0.6 } : aimAt(t, 0.3))) return;
    if (!back && can(3) && d < 14 && cast(3, aimAt(t, d / 8))) return;
  },
};
