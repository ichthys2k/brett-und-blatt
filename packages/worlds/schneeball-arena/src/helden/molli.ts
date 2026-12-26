import { power, startLeap } from '../abilities';
import { addArea, addBuff, fxRing, fxSparkle, fxSplash, gap, hasBuff, landing, skillHit } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Thing } from '../types';
import { addThing, capThings, foesNear, freeSpot, thingsOf } from '../things';
import type { HeroModule } from './types';

/* Molli Maulwurf: gräbt, baut Hügel und Gänge und spürt, wer sich versteckt. */

/** So weit spürt ihre Nase (m). */
export const NOSE = 7;
export const MOUNDS = 3;
const MOUND_LIFE = 20;
/** `Thing.mode` eines Hügels: 0 zum Stolpern, 1 nur Zierde vom großen Beben. */
const DECOR = 1;
const DIG_SECONDS = 0.8;
const BURST = 1.6;
const HOLE = 0.8;

export const moundsOf = (s: ArenaState, by: number): Thing[] => thingsOf(s, by).filter((t) => t.kind === 'huegel' && t.mode !== DECOR);
export const holesOf = (s: ArenaState, by: number): Thing[] => thingsOf(s, by).filter((t) => t.kind === 'loch');

function mound(s: ArenaState, h: Hero, x: number, z: number, amt: number): void {
  const [px, pz] = landing(s, x, z);
  addThing(s, h, 'huegel', px, pz, MOUND_LIFE, { n: Math.round(amt) });
  capThings(s, h.id, (t) => t.kind === 'huegel' && t.mode !== DECOR, MOUNDS);
}

/** Zwei Löcher: eins kurz vor ihr, eins am Ziel. Jedes kennt das andere (`tx`, `tz`). */
function tunnel(s: ArenaState, h: Hero, x: number, z: number, life: number): void {
  const d = Math.hypot(x - h.x, z - h.z) || 1;
  const step = Math.min(1.5, d / 2);
  let a: [number, number] = [h.x + ((x - h.x) / d) * step, h.z + ((z - h.z) / d) * step];
  if (!freeSpot(s, a[0], a[1])) a = landing(s, h.x, h.z);
  const b = landing(s, x, z);
  for (const old of holesOf(s, h.id)) old.t = 0;
  s.things = (s.things ?? []).filter((t) => !(t.kind === 'loch' && t.by === h.id));
  addThing(s, h, 'loch', a[0], a[1], life, { tx: b[0], tz: b[1] });
  addThing(s, h, 'loch', b[0], b[1], life, { tx: a[0], tz: a[1] });
}

export const molli: HeroModule = {
  def: {
    id: 'molli',
    name: 'Molli Maulwurf',
    short: 'Molli',
    role: 'Flink',
    line: 'Taucht unter der Erde durch und gräbt Gänge für das ganze Team.',
    ease: 2,
    color: '#6b5b73',
    passive: { name: 'Feine Nase', text: 'Sie spürt Gegner in 7 m Nähe, auch wenn die sich verstecken. Ihr Team sieht sie dann.' },
    base: { dry: 700, dryUp: 70, puste: 110, pusteUp: 9, pusteRegen: 3.5, arm: 58.5, armUp: 6, guard: 18, guardUp: 2.4, speed: 4.5, range: 4.6, every: 0.95, regen: 1.9 },
    abilities: kit(
      { name: 'Abtauchen', aim: 'punkt', range: 6, size: BURST, cost: [28, 30, 32], cooldown: [10, 9, 8], v: { nass: [65, 100, 135] }, craft: { nass: 0.6 }, say: (n) => `Gräbt sich unter allem durch und taucht am Ziel auf: ${n('nass')} Nässe für alle daneben.` },
      { name: 'Hügel', aim: 'punkt', range: 7, size: 0.8, cost: [22, 24, 26], cooldown: [9, 8, 7], v: { nass: [60, 88, 116] }, craft: { nass: 0.5 }, say: (n) => `Ein kleiner Hügel: Wer darüber stolpert, steht kurz und bekommt ${n('nass')} Nässe. Höchstens drei.` },
      { name: 'Gang', aim: 'punkt', range: 11, size: HOLE, cost: [30, 32, 34], cooldown: [18, 16, 14], v: { zeit: [8, 10, 12] }, say: (n) => `Zwei Löcher, vor ihr und am Ziel, für ${n('zeit')} s: Wer aus dem Team hineinläuft, kommt drüben heraus.` },
      { name: 'Überall Hügel', aim: 'selbst', range: 0, size: 6, cost: [65, 65], cooldown: [75, 60], v: { nass: [110, 175], fest: [0.9, 1.2] }, craft: { nass: 0.7 }, say: (n) => `Der Boden bricht auf: Alle nahen Gegner purzeln, ${n('nass')} Nässe und ${n('fest')} s am Boden.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'schuhe', 'wurfarm', 'muetze', 'pudelmuetze', 'schal', 'schlitten'],
  },
  icons: [
    '<path d="M3 18c3 0 3-4 9-4s6 4 9 4M12 3v8M8 8l4 4 4-4"/>',
    '<path d="M2.500 19c2-7 5-10 9.500-10s7.500 3 9.500 10zM9 13h.01M14 15h.01M12 4v2M6 6l1 1.500M18 6l-1 1.500"/>',
    '<ellipse cx="6" cy="17" rx="4" ry="2.500"/><ellipse cx="18" cy="7" rx="4" ry="2.500"/><path d="M7 13c1-5 4-7 7-7M12 4l3 2-2 3"/>',
    '<path d="M2 20c1-4 3-5 4.500-5s3 1 4 5M13 20c1-4 2.500-5 4.500-5s3 1 4 5M7 11c1-4 3-5 5-5s4 1 5 5M12 2v1.500"/>',
  ],
  crowd: 1,
  senses: NOSE,
  look: (h) => (h.leap?.slot === 0 && !h.leap.hop ? 'huegel' : null),
  cast({ s, h, slot, rank, def, x, z, P }) {
    if (slot === 0) {
      fxSplash(s, h.x, h.z, 1, h.team, 0);
      const to = landing(s, x, z);
      startLeap(h, to, 0, rank, 0, to[0], to[1], DIG_SECONDS);
    } else if (slot === 1) {
      mound(s, h, x, z, P('nass'));
      fxSplash(s, x, z, 1, h.team, 0);
    } else if (slot === 2) {
      tunnel(s, h, x, z, P('zeit'));
      fxRing(s, x, z, 1.4, 0.6, 1, h.team);
    } else {
      addArea(s, { kind: 'erdbeben', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: 0.6, amt: P('nass'), eff: { fest: P('fest'), slow: 0.3, slowT: 2 } });
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 ? 2.2 : 4.4;
        const [mx, mz] = [h.x + Math.sin(a) * r, h.z + Math.cos(a) * r];
        if (freeSpot(s, mx, mz)) addThing(s, h, 'huegel', mx, mz, 2.5, { mode: DECOR });
      }
      capThings(s, h.id, (t) => t.kind === 'huegel' && t.mode === DECOR, 8);
    }
  },
  land(s, h) {
    fxSplash(s, h.x, h.z, BURST, h.team, 0);
    const amt = powerOfDig(h);
    for (const t of foesNear(s, h.team, h, BURST)) skillHit(s, t, amt, { slow: 0.25, slowT: 1 }, h);
  },
  thing(s, t, h) {
    if (t.kind === 'huegel') {
      if (t.mode === DECOR || t.t > MOUND_LIFE - 0.3) return true;
      const hit = foesNear(s, t.team, t, 0.5);
      if (hit.length === 0) return true;
      for (const u of hit) skillHit(s, u, t.n, { fest: 0.5, slow: 0.45, slowT: 1.6 }, h);
      fxSplash(s, t.x, t.z, 1.2, t.team, 0);
      return false;
    }
    for (const f of s.heroes) {
      if (f.team !== t.team || f.wet > 0 || f.leap || gap(f, t) > HOLE) continue;
      // Wer gerade erst herausgekommen ist, muss erst wieder heraustreten.
      if (hasBuff(f, 'bahn')) {
        addBuff(f, 'bahn', 0.8, 1);
        continue;
      }
      fxSparkle(s, f.x, f.z, 1, t.team);
      [f.x, f.z] = [t.tx, t.tz];
      if (f.order.k !== 'target') f.order = { k: 'none' };
      f.recall = 0;
      addBuff(f, 'bahn', 1.5, 1);
      fxSparkle(s, f.x, f.z, 1, t.team);
    }
    return true;
  },
  bot({ s, h, t, d, back, home, can, cast, inside, aimAt }) {
    if (can(3) && inside(5) >= 1 && (inside(6) >= 2 || (t && t.dry < t.max * 0.6)) && cast(3)) return;
    const away = (far: number): { x: number; z: number } => {
      const l = Math.hypot(home[0] - h.x, home[1] - h.z) || 1;
      return { x: h.x + ((home[0] - h.x) / l) * far, z: h.z + ((home[1] - h.z) / l) * far };
    };
    if (back) {
      if (t && d < 6 && can(0) && cast(0, away(6))) return;
      if (t && d < 8 && can(1) && cast(1, { x: h.x + (t.x - h.x) * 0.4, z: h.z + (t.z - h.z) * 0.4 })) return;
      if (can(2) && d > 3 && Math.hypot(home[0] - h.x, home[1] - h.z) > 18 && holesOf(s, h.id).length === 0) cast(2, away(10));
      return;
    }
    if (!t) return;
    if (can(1) && d < 7 && cast(1, aimAt(t, 0.25))) return;
    if (can(0) && d > 2.5 && d < 7.2 && cast(0, aimAt(t, DIG_SECONDS * 0.8))) return;
  },
};

/** Nässe beim Auftauchen nach dem Rang von „Abtauchen“. */
function powerOfDig(h: Hero): number {
  return power(h, 0, 'nass', Math.max(1, h.ranks[0]!));
}
