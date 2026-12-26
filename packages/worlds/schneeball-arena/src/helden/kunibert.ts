import { addBuff, dryUp, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, shove } from '../core';
import { kit } from '../heroKit';
import { TUNE } from '../tuning';
import { kindIndex, type ArenaState, type Helper, type Hero } from '../types';
import { addHelper, foesNear, freeSpot } from '../things';
import type { HeroModule } from './types';

/* König Kunibert: der Schachkönig. Langsam und mit schwachem Wurf, aber seine Bäuerchen werden mit ihm stark. */

const COURT_REACH = 6;
/** So viel schneller werfen Bäuerchen in seiner Nähe. */
const COURT_HASTE = 0.2;
/** Höchstens so viele Bäuerchen aus dem Hofstaat gleichzeitig. */
export const COURT_MAX = 2;

const mine = (s: ArenaState, team: number, at: { x: number; z: number }, r: number): Helper[] => s.helpers.filter((u) => u.team === team && u.sort === 'helfer' && u.dry > 0 && gap(u, at) <= r);
const isGiant = (u: Helper): boolean => u.kind === kindIndex('riese');

/** Trockenheit eines Bäuerchens dieser Runde. */
const helperDry = (s: ArenaState): number => TUNE.helper.dry + TUNE.helper.dryUp * s.waves;
const helperArm = (s: ArenaState): number => TUNE.helper.arm + TUNE.helper.armUp * s.waves;

function spot(s: ArenaState, h: Hero, side: number): [number, number] {
  const x = h.x + Math.cos(h.yaw) * side + Math.sin(h.yaw) * 0.6;
  const z = h.z - Math.sin(h.yaw) * side + Math.cos(h.yaw) * 0.6;
  return freeSpot(s, x, z) ? [x, z] : [h.x, h.z];
}

export const kunibert: HeroModule = {
  def: {
    id: 'kunibert',
    name: 'König Kunibert',
    short: 'Kunibert',
    role: 'Anführer',
    line: 'Der Schachkönig schreitet gemächlich und führt seine Bäuerchen an.',
    ease: 1,
    color: '#b8862b',
    passive: { name: 'Für den König', text: 'Bäuerchen seines Teams in seiner Nähe werfen deutlich schneller.' },
    base: { dry: 660, dryUp: 72, puste: 120, pusteUp: 10, pusteRegen: 3.6, arm: 41.5, armUp: 4.4, guard: 18, guardUp: 2.6, speed: 3.8, range: 5, every: 1.15, regen: 2.2 },
    abilities: kit(
      { name: 'Vorwärts!', aim: 'selbst', range: 0, size: 8, cost: [30, 33, 36], cooldown: [11, 10, 9], v: { flott: [50, 65, 80], schild: [40, 65, 90] }, craft: { schild: 0.4 }, say: (n) => `Bäuerchen in der Nähe stürmen ${n('flott')} % schneller vor, mit ${n('schild')} Schirm.` },
      { name: 'Hofstaat', aim: 'selbst', range: 0, size: 3, cost: [34, 37, 40], cooldown: [22, 20, 18], v: { extra: [0, 40, 80] }, craft: { extra: 0.4 }, say: (n) => `Ruft zwei Bäuerchen als Hofstaat, je ${n('extra')} trockener als sonst. Höchstens zwei zugleich.` },
      { name: 'Thronpause', aim: 'selbst', range: 0, size: 0, cost: [28, 30, 32], cooldown: [20, 18, 16], v: { trocken: [50, 75, 100], schild: [70, 110, 150] }, craft: { trocken: 0.25, schild: 0.5 }, say: (n) => `Setzt sich 3 s auf den Thron: trocknet ${n('trocken')} je Sekunde, ${n('schild')} Schirm, läuft nicht.` },
      { name: 'Krönung', aim: 'selbst', range: 0, size: 9, cost: [65, 65], cooldown: [80, 65], v: { dry: [550, 850], nass: [24, 38] }, craft: { dry: 1.5, nass: 0.15 }, say: (n) => `Krönt ein Bäuerchen zum Riesen: ${n('dry')} Trockenheit, ${n('nass')} Nässe je Wurf. Er zieht den Weg entlang.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['muetze', 'thermos', 'schuhe', 'pudelmuetze', 'kessel', 'schal', 'schlitten'],
  },
  icons: [
    '<path d="M3 12h11M10 7l5 5-5 5M15 7l5 5-5 5"/>',
    '<circle cx="7" cy="9" r="2.500"/><circle cx="17" cy="9" r="2.500"/><path d="M3.500 20c0-5 2-7 3.500-7s3.500 2 3.500 7zM13.500 20c0-5 2-7 3.500-7s3.500 2 3.500 7z"/>',
    '<path d="M6 3v10h10M6 13v8M16 13v8M16 13V9h3M6 17h10"/>',
    '<path d="M4 18l-1-11 5 4 4-7 4 7 5-4-1 11zM4 21h16"/>',
  ],
  crowd: null,
  step(s, h, dt) {
    if (h.hs[1] > 0 && h.buffs.some((b) => b.k === 'sitzt')) {
      h.hs[1] -= dt;
      dryUp(s, h, h.hs[0] * dt, h);
    }
    for (const u of mine(s, h.team, h, COURT_REACH)) u.cd = Math.max(0, u.cd - dt * COURT_HASTE);
    // Der Riese schiebt beiseite, wer ihm im Weg steht.
    for (const g of s.helpers) {
      if (g.by !== h.id || !isGiant(g) || !g.moving) continue;
      for (const t of foesNear(s, h.team, g, 0.5)) shove(s, t, t.x - g.x, t.z - g.z, 2 * dt);
    }
  },
  stats(h, out) {
    if (h.buffs.some((b) => b.k === 'sitzt')) out.speed = 0;
  },
  cast({ s, h, slot, def, P }) {
    if (slot === 0) {
      for (const u of mine(s, h.team, h, def.size)) {
        addBuff(u, 'flott', 3.5, P('flott'));
        addBuff(u, 'schild', 3.5, P('schild'));
        fxSparkle(s, u.x, u.z, 1, h.team);
      }
      for (const f of s.heroes) if (f.team === h.team && isUp(f) && gap(f, h) <= def.size) addBuff(f, 'flott', 2.5, 0.2);
      fxRing(s, h.x, h.z, def.size, 0.5, 1, h.team);
    } else if (slot === 1) {
      for (const old of s.helpers) if (old.by === h.id && !isGiant(old)) old.dry = 0;
      for (let i = 0; i < COURT_MAX; i += 1) {
        const [x, z] = spot(s, h, i ? 1.2 : -1.2);
        addHelper(s, h, x, z, helperDry(s) + P('extra'), helperArm(s));
        fxSplash(s, x, z, 0.8, h.team, 0);
      }
    } else if (slot === 2) {
      h.order = { k: 'none' };
      h.stick = null;
      addBuff(h, 'sitzt', 3, 1);
      addBuff(h, 'schild', 4, P('schild'));
      h.hs[0] = P('trocken');
      h.hs[1] = 3;
      fxHearts(s, h.x, h.z, 1.4, h.team);
    } else {
      for (const old of s.helpers) if (old.by === h.id && isGiant(old)) old.dry = 0;
      const [x, z] = spot(s, h, 1.4);
      const next = mine(s, h.team, h, def.size).filter((u) => !isGiant(u) && u.kind === kindIndex('baeuerchen')).sort((a, b) => gap(a, h) - gap(b, h))[0];
      const at = next ? ([next.x, next.z] as const) : ([x, z] as const);
      if (next) next.dry = 0;
      addHelper(s, h, at[0], at[1], P('dry'), P('nass'), true);
      fxRing(s, at[0], at[1], 2.4, 0.6, 1, h.team);
      fxSparkle(s, at[0], at[1], 1, h.team);
    }
  },
  bot({ s, h, t, d, foes, back, can, cast, inside }) {
    const near = mine(s, h.team, h, 8).length;
    if (can(2) && h.dry < h.max * 0.6 && (inside(5) === 0 || h.dry < h.max * 0.35) && cast(2)) return;
    if (back) return;
    if (can(3) && (near >= 1 || foes.length > 0 || s.snowmen.some((f) => f.team !== h.team && f.dry > 0 && gap(f, h) < 14)) && cast(3)) return;
    const busy = (t !== null && d < 10) || near >= 2;
    if (can(1) && busy && cast(1)) return;
    if (can(0) && near >= 2 && cast(0)) return;
  },
};
