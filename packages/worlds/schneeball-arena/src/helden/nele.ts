import { skillTargets } from '../abilities';
import { spawnOf } from '../arena';
import { addArea, addBuff, emit, FX, fxRing, fxSparkle, gap, inLantern, reach, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import { yawOf } from '@brett-und-blatt/strategie/light';
import type { HeroModule } from './types';

/* Nachtwächterin Nele: sieht weit, leuchtet aus und ruft die Stunde aus. */

const EXTRA_SIGHT = 3;
const LANTERNS = 2;

export const nele: HeroModule = {
  def: {
    id: 'nele',
    name: 'Nachtwächterin Nele',
    short: 'Nele',
    role: 'Späher',
    line: 'Stellt Laternen auf, sieht alles und ruft es laut über den Platz.',
    ease: 2,
    color: '#44579e',
    passive: { name: 'Wache Augen', text: 'Sie sieht 3 m weiter als alle anderen.' },
    base: { dry: 560, dryUp: 60, puste: 110, pusteUp: 9, pusteRegen: 3.5, arm: 52, armUp: 5.8, guard: 12, guardUp: 2, speed: 4.3, range: 5.8, every: 1, regen: 1.8 },
    abilities: kit(
      { name: 'Laterne', aim: 'punkt', range: 8, size: 5, cost: [28, 30, 32], cooldown: [12, 11, 10], v: { zeit: [10, 13, 16], nass: [55, 85, 115] }, craft: { nass: 0.6 }, say: (n) => `Stellt für ${n('zeit')} s eine Laterne auf: Sie leuchtet, deckt Verstecke auf und spritzt ${n('nass')} Nässe.` },
      { name: 'Blendlicht', aim: 'kegel', range: 6.5, size: 0.6, cost: [30, 34, 38], cooldown: [10, 9, 8], v: { nass: [55, 85, 115], blind: [35, 45, 55] }, craft: { nass: 0.6 }, say: (n) => `Leuchtet nach vorn: ${n('nass')} Nässe, und 3 s lang geht jeder ${n('blind')}-%-Wurf weit daneben.` },
      { name: 'Leise Sohlen', aim: 'selbst', range: 0, size: 0, cost: [30, 30, 30], cooldown: [18, 16, 14], v: { zeit: [4, 5, 6], flott: [15, 20, 25] }, say: (n) => `${n('zeit')} s lang ${n('flott')} % schneller und unsichtbar, solange kein Laternenlicht auf sie fällt.` },
      { name: 'Hört, ihr Leut', aim: 'selbst', range: 0, size: 12, cost: [60, 60], cooldown: [75, 60], v: { zeit: [5, 7], nass: [90, 140] }, craft: { nass: 0.6 }, say: (n) => `${n('zeit')} s lang sieht ihr Team den ganzen Platz. Ihr Ruf macht nahe Gegner ${n('nass')} nass.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'muetze', 'wurfarm', 'schuhe', 'thermos', 'pudelmuetze', 'schlitten'],
  },
  icons: [
    '<path d="M8 8h8l1.500 11h-11zM9 8a3 3 0 0 1 6 0M12 2.500V5M6.500 21.500h11M12 12v4"/>',
    '<circle cx="7" cy="12" r="3.500"/><path d="M13 12h8M12 7l7-3M12 17l7 3"/>',
    '<path d="M8 3c3 0 4 3 3.500 7S10 15 8.500 15 5 13 5 9.500 6 3 8 3zM7 18.500a1.800 1.800 0 1 0 3 0M15 9c2.500 0 4 2.500 4 5.500S17.500 20 16 20s-2.500-1.500-2.500-5S13.500 9 15 9z"/>',
    '<path d="M3 10v4h4l7 5V5l-7 5z"/><path d="M17.500 9a4 4 0 0 1 0 6M20 6.500a8 8 0 0 1 0 11"/>',
  ],
  crowd: 1,
  stats(_h, out) {
    out.sight += EXTRA_SIGHT;
  },
  quiet: [2],
  step(s, h) {
    if (!h.buffs.some((b) => b.k === 'leise')) return;
    const other = h.team === 1 ? 2 : 1;
    const [ox, oz] = spawnOf(other);
    const lit = inLantern(s, 1, h.x, h.z) || inLantern(s, 2, h.x, h.z) || Math.hypot(h.x - ox, h.z - oz) < 8;
    if (!lit) addBuff(h, 'tarnung', 0.15, 1);
  },
  cast({ s, h, slot, def, x, z, dx, dz, P }) {
    if (slot === 0) {
      const mine = s.areas.filter((a) => a.kind === 'laterne' && a.by === h.id);
      if (mine.length >= LANTERNS) s.areas = s.areas.filter((a) => a !== mine[0]);
      addArea(s, { kind: 'laterne', team: h.team, by: h.id, x, z, r: def.size, t: P('zeit') });
      for (const t of skillTargets(s, h.team)) if (Math.hypot(t.x - x, t.z - z) <= 2.2 + t.r * 0.6) skillHit(s, t, P('nass'), {}, h);
      fxSparkle(s, x, z, 1, h.team);
      fxRing(s, x, z, def.size, 0.6, 1, h.team);
    } else if (slot === 1) {
      const yaw = yawOf(dx, dz);
      for (const t of skillTargets(s, h.team)) {
        const d = gap(h, t);
        if (d - t.r > def.range) continue;
        let off = Math.abs(yawOf(t.x - h.x, t.z - h.z) - yaw);
        if (off > Math.PI) off = Math.PI * 2 - off;
        if (off > def.size + Math.asin(Math.min(1, t.r / Math.max(d, 0.4)))) continue;
        addBuff(t, 'geblendet', 3, P('blind'));
        skillHit(s, t, P('nass'), {}, h);
      }
      emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * def.range), t10(h.z + dz * def.range), 40, 4]);
    } else if (slot === 2) {
      addBuff(h, 'leise', P('zeit'), 1);
      addBuff(h, 'flott', P('zeit'), P('flott'));
      addBuff(h, 'tarnung', 0.15, 1);
      h.reveal = 0;
    } else {
      addArea(s, { kind: 'ausruf', team: h.team, by: h.id, x: h.x, z: h.z, r: 0.6, t: P('zeit') });
      fxRing(s, h.x, h.z, def.size, 1, 1, h.team);
      for (const t of skillTargets(s, h.team)) if (reach(h, t) <= def.size / 2) skillHit(s, t, P('nass'), { slow: 0.3, slowT: 1.5 }, h);
    }
  },
  areas: {
    laterne: (_s, a) => a.t > 0,
    ausruf: (_s, a) => a.t > 0,
  },
  bot({ h, t, d, foes, back, home, can, cast, inside, aimAt }) {
    if (back && t && d < 8 && can(2) && cast(2)) return;
    if (can(1) && t && d < 6.2 && cast(1, aimAt(t, 0))) return;
    if (back) {
      if (t && d < 6 && can(0)) cast(0, { x: h.x + (home[0] - h.x > 0 ? 2 : -2), z: h.z });
      return;
    }
    if (can(3) && (inside(7) >= 2 || (foes.length >= 2 && h.dry > h.max * 0.5)) && cast(3)) return;
    if (t && can(0) && d < 8.5 && cast(0, aimAt(t, 0.2))) return;
    if (t && can(2) && d > 6.5 && d < 11) cast(2);
  },
};
