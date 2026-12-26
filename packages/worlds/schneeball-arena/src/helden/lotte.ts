import { power, skillTargets, startLeap } from '../abilities';
import { spawnOf } from '../arena';
import { mapOf } from '../maps';
import { addBuff, emit, FX, fxSplash, inBrush, landing, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { LOOK, type HeroModule } from './types';

/* Lotte Läufer: der Läufer aus dem Schach, immer schräg. */

/** Ab dieser Drehung (Radiant) zählt ein Haken, und so lange ist sie danach flinker. */
const TURN = 1.5;
const DASH_SECONDS = 0.9;

const ownSide = (h: Hero): boolean => Math.abs(h.x - spawnOf(h.team)[0]) < Math.abs(h.x - spawnOf(h.team === 1 ? 2 : 1)[0]);
const inField = (x: number): number => Math.max(-34, Math.min(34, x));

/** Platscher rund um die Figur (Landung einer Schrägen). */
function splash(s: ArenaState, h: Hero, r: number, amt: number): void {
  fxSplash(s, h.x, h.z, r, h.team, 0);
  for (const t of skillTargets(s, h.team)) if (Math.hypot(t.x - h.x, t.z - h.z) - t.r <= r) skillHit(s, t, amt, {}, h);
}

export const lotte: HeroModule = {
  def: {
    id: 'lotte',
    name: 'Lotte Läufer',
    short: 'Lotte',
    role: 'Flink',
    line: 'Läuft wie der Läufer im Schach: schräg, schnell und im Zickzack.',
    ease: 2,
    color: '#2fb8b0',
    passive: { name: 'Haken schlagen', text: 'Nach jedem scharfen Richtungswechsel läuft sie kurz 30 % schneller.' },
    base: { dry: 690, dryUp: 68, puste: 105, pusteUp: 9, pusteRegen: 3.4, arm: 62.5, armUp: 6.4, guard: 19, guardUp: 2.2, speed: 4.5, range: 5.7, every: 0.95, regen: 1.8 },
    abilities: kit(
      { name: 'Diagonale', aim: 'punkt', range: 6, size: 1.7, cost: [28, 30, 32], cooldown: [8, 7, 6], v: { nass: [55, 85, 115] }, craft: { nass: 0.5 }, say: (n) => `Zwei schräge Sprünge im Zickzack zum Ziel. Jede Landung platscht mit ${n('nass')} Nässe.` },
      { name: 'Schrägschuss', aim: 'linie', range: 8, size: 0.9, cost: [28, 31, 34], cooldown: [6.5, 6, 5.5], v: { nass: [55, 80, 105] }, craft: { nass: 0.5 }, say: (n) => `Zwei Schneebälle fliegen schräg auseinander, jeder macht ${n('nass')} Nässe.` },
      { name: 'Feldfarbe', aim: 'selbst', range: 0, size: 0, cost: [28, 28, 28], cooldown: [18, 16, 14], v: { zeit: [2.5, 3.2, 4], flott: [15, 20, 25] }, say: (n) => `Im Gebüsch oder in der eigenen Hälfte: ${n('zeit')} s unsichtbar und ${n('flott')} % schneller.` },
      { name: 'Langer Zug', aim: 'linie', range: 30, size: 3.6, cost: [60, 60], cooldown: [75, 60], v: { nass: [130, 200] }, craft: { nass: 0.8 }, say: (n) => `Saust über den halben Platz. Wer im Weg steht, bekommt ${n('nass')} Nässe ab.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'schuhe', 'wurfarm', 'muetze', 'schlitten', 'thermos', 'pudelmuetze'],
  },
  icons: [
    '<path d="M4 20l5-9 5 5 6-12"/><path d="M15 4h5v5"/>',
    '<path d="M12 21L6 6M12 21l6-15"/><circle cx="5.5" cy="4.500" r="2"/><circle cx="18.500" cy="4.500" r="2"/>',
    '<path d="M4 4h16v16H4zM12 4v16M4 12h16"/><path d="M6 8h4M14 16h4"/>',
    '<path d="M3 21L19 5M11 4h9v9M3 13l5-5M11 21l5-5"/>',
  ],
  crowd: 1,
  blocked: (s, h, slot) => slot === 2 && !inBrush(mapOf(s).layout, h.x, h.z) && !ownSide(h),
  quiet: [2],
  cast({ s, h, slot, rank, def, x, z, dx, dz, P, line }) {
    if (slot === 0) {
      // Erst schräg zur einen Seite, dann schräg zurück aufs Ziel.
      const far = Math.min(def.range, Math.max(2.5, Math.hypot(x - h.x, z - h.z))) / 2;
      const gx = inField(h.x + dx * far * 2);
      const gz = inField(h.z + dz * far * 2);
      startLeap(h, landing(s, h.x + (dx - dz) * far, h.z + (dz + dx) * far), 0, rank, 1, gx, gz, 0.24);
    } else if (slot === 1) {
      for (const yaw of [-0.2, 0.2]) line(LOOK.schnee, 12, P('nass'), { yaw, r: 0.45, size: 16 });
    } else if (slot === 2) {
      addBuff(h, 'tarnung', P('zeit'), 1);
      addBuff(h, 'flott', P('zeit'), P('flott'));
      h.reveal = 0;
    } else {
      const to = landing(s, inField(h.x + dx * def.range), inField(h.z + dz * def.range));
      startLeap(h, to, 3, rank, 0, to[0], to[1], DASH_SECONDS);
      emit(s, h.team, [[h.x, h.z], [(h.x + to[0]) / 2, (h.z + to[1]) / 2], to], [FX.wave, 2, t10(h.x), t10(h.z), t10(to[0]), t10(to[1]), t10(def.size), t10(DASH_SECONDS)]);
    }
  },
  land(s, h, leap) {
    const def = this.def.abilities[leap.slot === 3 ? 'r' : 'q'];
    if (leap.slot === 3) {
      const [lx, lz] = [leap.tx - leap.fx, leap.tz - leap.fz];
      const len = lx * lx + lz * lz || 1;
      const amt = power(h, 3, 'nass', leap.rank);
      for (const t of skillTargets(s, h.team)) {
        const k = Math.max(0, Math.min(1, ((t.x - leap.fx) * lx + (t.z - leap.fz) * lz) / len));
        if (Math.hypot(leap.fx + lx * k - t.x, leap.fz + lz * k - t.z) - t.r > def.size / 2) continue;
        skillHit(s, t, amt, { slow: 0.3, slowT: 1 }, h);
        fxSplash(s, t.x, t.z, 1, h.team, 0);
      }
      return;
    }
    splash(s, h, def.size, power(h, 0, 'nass', leap.rank));
    if (leap.left > 0) startLeap(h, landing(s, leap.gx, leap.gz), 0, leap.rank, 0, leap.gx, leap.gz, 0.24);
  },
  step(_s, h, dt) {
    h.hs[1] += dt;
    if (h.hs[1] < 0.2) return;
    h.hs[1] = 0;
    if (!h.moving || h.leap) return;
    let turn = Math.abs(h.yaw - h.hs[0]);
    if (turn > Math.PI) turn = Math.PI * 2 - turn;
    if (turn >= TURN) addBuff(h, 'flott', 1.2, 0.3);
    h.hs[0] = h.yaw;
  },
  bot({ s, h, t, d, back, home, can, cast, aimAt }) {
    if (back && t && d < 8) {
      if (can(2) && cast(2)) return;
      if (can(0) && cast(0, { x: home[0], z: home[1] })) return;
    }
    if (back || !t) return;
    if (can(3) && d > 3 && d < 14 && t.dry < t.max * 0.6 && !s.snowmen.some((f) => f.team === t.team && f.dry > 0 && Math.hypot(f.x - t.x, f.z - t.z) < 9)) {
      // Kurz hinter das Ziel, nicht quer in die Arme der anderen.
      if (cast(3, { x: t.x, z: t.z })) return;
    }
    if (can(1) && d < 7.5 && cast(1, aimAt(t, d / 12))) return;
    if (can(0) && d > 2.5 && d < 7 && h.dry > h.max * 0.45 && cast(0, aimAt(t, 0.45))) return;
    if (can(2) && d > 6.5 && d < 11) cast(2);
  },
};
