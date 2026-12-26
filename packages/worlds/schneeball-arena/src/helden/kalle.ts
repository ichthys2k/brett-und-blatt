import { power, skillTargets, startLeap } from '../abilities';
import { addArea, addBuff, emit, FX, fxRing, fxSplash, fxSparkle, reach, runtimeOf, shove, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import { lineFree } from '@brett-und-blatt/strategie/light';
import type { HeroModule } from './types';

/* Kalle Kreisel: ein Spielkreisel, der sich nicht aufhalten lässt. */

/** Je Sekunde Laufen so viel standfester, höchstens `MAX`. */
const SPIN_PER_SECOND = 0.12;
const SPIN_MAX = 0.6;
const DASH_SECONDS = 0.45;

export const kalle: HeroModule = {
  def: {
    id: 'kalle',
    name: 'Kalle Kreisel',
    short: 'Kalle',
    role: 'Schutz',
    line: 'Ein Kreisel, der in Schwung kommt und dann alles durcheinanderwirbelt.',
    ease: 1,
    color: '#e8743a',
    passive: { name: 'In Schwung', text: 'Je länger er läuft, desto weniger bremst und schiebt ihn etwas (bis 60 %).' },
    base: { dry: 765, dryUp: 86, puste: 95, pusteUp: 8, pusteRegen: 3, arm: 59, armUp: 6, guard: 22, guardUp: 3, speed: 4.2, range: 4.8, every: 1, regen: 2.3 },
    abilities: kit(
      { name: 'Wirbel', aim: 'selbst', range: 0, size: 3.2, cost: [30, 33, 36], cooldown: [9, 8.3, 7.6], v: { nass: [70, 110, 150] }, craft: { nass: 0.6 }, say: (n) => `Dreht sich wild: ${n('nass')} Nässe, und alle rundum werden weggeschoben.` },
      { name: 'Anlauf', aim: 'linie', range: 7, size: 2.2, cost: [28, 30, 32], cooldown: [11, 10, 9], v: { nass: [50, 80, 110] }, craft: { nass: 0.5 }, say: (n) => `Saust geradeaus. Wer im Weg steht, bekommt ${n('nass')} Nässe und fliegt zur Seite.` },
      { name: 'Brummen', aim: 'selbst', range: 0, size: 0, cost: [30, 33, 36], cooldown: [14, 13, 12], v: { schild: [80, 130, 180], flott: [15, 20, 25] }, craft: { schild: 0.7 }, say: (n) => `Brummt 3 s lang: hält ${n('schild')} Nässe ab und ist ${n('flott')} % schneller.` },
      { name: 'Schneewirbel', aim: 'punkt', range: 6, size: 4.2, cost: [65, 65], cooldown: [75, 60], v: { nass: [110, 175], wirr: [1.1, 1.4] }, craft: { nass: 0.7 }, say: (n) => `Zieht alle Gegner im Kreis zur Mitte: ${n('nass')} Nässe und ${n('wirr')} s Durcheinander.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['muetze', 'schuhe', 'schal', 'pudelmuetze', 'handschuhe', 'schlitten', 'wurfarm'],
  },
  icons: [
    '<path d="M12 4a8 8 0 1 1-7.500 5"/><path d="M4 4v5h5M12 9a3 3 0 1 1-3 3"/>',
    '<path d="M3 8h8M3 16h8M2 12h13"/><path d="M14 6l7 6-7 6"/>',
    '<path d="M12 21L5 9h14zM12 9V4M9 4h6"/><path d="M2.500 14c1 1 1 2 0 3M21.500 14c-1 1-1 2 0 3"/>',
    '<path d="M12 12c1.500-1.500 4 0 3 2.500s-6 3-7.500-1 2-8 7-7 7.500 7 4 11.500-11 5-14 0"/>',
  ],
  crowd: 0,
  resist: (h) => Math.min(SPIN_MAX, h.hs[0] * SPIN_PER_SECOND),
  step(_s, h, dt) {
    h.hs[0] = Math.max(0, Math.min(SPIN_MAX / SPIN_PER_SECOND, h.hs[0] + (h.moving ? dt : -2 * dt)));
  },
  cast({ s, h, slot, rank, def, x, z, dx, dz, P }) {
    if (slot === 0) {
      h.pause = 0.3;
      fxRing(s, h.x, h.z, def.size, 0.4, 0, h.team);
      fxSplash(s, h.x, h.z, def.size, h.team, 0);
      for (const t of skillTargets(s, h.team)) {
        if (reach(h, t) > def.size) continue;
        skillHit(s, t, P('nass'), { push: 2.2, slow: 0.25, slowT: 1 }, h, t.x - h.x, t.z - h.z);
      }
    } else if (slot === 1) {
      // Bis zum ersten Hindernis in gerader Linie.
      const { map } = runtimeOf(s);
      let far = 0;
      while (far < def.range && lineFree(map, h.x, h.z, h.x + dx * (far + 0.5), h.z + dz * (far + 0.5), 0.4)) far += 0.5;
      const to: [number, number] = [h.x + dx * far, h.z + dz * far];
      startLeap(h, to, 1, rank, 0, to[0], to[1], DASH_SECONDS);
      emit(s, h.team, [[h.x, h.z], to], [FX.wave, 2, t10(h.x), t10(h.z), t10(to[0]), t10(to[1]), t10(def.size), t10(DASH_SECONDS)]);
    } else if (slot === 2) {
      addBuff(h, 'schild', 3, P('schild'));
      addBuff(h, 'flott', 3, P('flott'));
      fxSparkle(s, h.x, h.z, 1, h.team);
    } else {
      addArea(s, { kind: 'schneewirbel', team: h.team, by: h.id, x, z, r: def.size, t: 0.75, amt: P('nass'), eff: { wirr: P('wirr') } });
    }
  },
  land(s, h, leap) {
    const [lx, lz] = [leap.tx - leap.fx, leap.tz - leap.fz];
    const len = lx * lx + lz * lz || 1;
    const half = this.def.abilities.w.size / 2;
    const amt = power(h, 1, 'nass', leap.rank);
    for (const t of skillTargets(s, h.team)) {
      const k = Math.max(0, Math.min(1, ((t.x - leap.fx) * lx + (t.z - leap.fz) * lz) / len));
      const [ox, oz] = [t.x - leap.fx - lx * k, t.z - leap.fz - lz * k];
      if (Math.hypot(ox, oz) - t.r > half) continue;
      skillHit(s, t, amt, {}, h);
      shove(s, t, ox || -lz, oz || lx, 1.4);
      fxSplash(s, t.x, t.z, 1, h.team, 0);
    }
  },
  areas: {
    schneewirbel(s, a, _dt, src) {
      if (a.t > 0) return true;
      fxRing(s, a.x, a.z, a.r, 0.5, 0, a.team);
      fxSplash(s, a.x, a.z, a.r, a.team, 0);
      for (const t of skillTargets(s, a.team)) {
        const d = Math.hypot(t.x - a.x, t.z - a.z);
        if (d > a.r + t.r * 0.6) continue;
        if (d > 1 && t.sort !== 'lager') shove(s, t, a.x - t.x, a.z - t.z, d - 0.8);
        skillHit(s, t, a.amt, a.eff, src);
      }
      return false;
    },
  },
  bot({ h, t, d, back, pals, can, cast, inside, aimAt }) {
    if (can(2) && inside(7) >= 1 && h.dry < h.max * 0.75 && cast(2)) return;
    if (back && t && d < 3.5 && can(0) && cast(0)) return;
    if (back || !t) return;
    if (can(3) && d < 7.5 && (inside(8) >= 2 || (t.dry < t.max * 0.55 && pals.length > 0)) && cast(3, aimAt(t, 0.7))) return;
    if (can(0) && d < 3.4 && cast(0)) return;
    if (can(1) && d > 2 && d < 6.5 && cast(1, aimAt(t, 0.3))) return;
  },
};
