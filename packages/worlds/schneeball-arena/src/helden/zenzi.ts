import { isBlockedAt, nextRandom } from '@brett-und-blatt/strategie/light';
import { startLeap, skillTargets, pickFriend } from '../abilities';
import { spawnOf } from '../arena';
import { addArea, addBuff, canMove, fxDice, fxRing, fxSparkle, gap, isUp, landing, runtimeOf, sees, skillHit } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Unit } from '../types';
import type { HeroModule } from './types';

/* Zenzi Zurück: das Brettspiel mit den vier Ecken – eine Sechs würfelt man gern, und wer Pech hat, muss zurück. */

/** So oft wird der Ort der anderen notiert (s) und so viele Orte bleiben: zusammen gut drei Sekunden. */
export const PAST_STEP = 0.75;
export const PAST_KEEP = 5;
/** Nach einer Sechs ist sie fast sofort wieder dran (s). */
const AGAIN = 0.15;

/** Wo war die Figur vor etwa drei Sekunden? (Ohne Verlauf: wo sie ist.) */
export const pastSpot = (s: ArenaState, h: Hero): [number, number] => {
  const p = s.past?.[h.slot];
  return p && p.length >= 2 ? [p[0]!, p[1]!] : [h.x, h.z];
};

function record(s: ArenaState, me: Hero): void {
  s.past ??= s.heroes.map(() => []);
  for (const f of s.heroes) {
    if (f.team === me.team) continue;
    const list = s.past[f.slot]!;
    // Wer nass ist, fängt von vorn an: Er soll nicht vom Ofen auf den Platz zurück.
    if (f.wet > 0) list.length = 0;
    else {
      list.push(Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10);
      if (list.length > PAST_KEEP * 2) list.splice(0, list.length - PAST_KEEP * 2);
    }
  }
}

/** Schiebt Schritt für Schritt Richtung eigenes Haus; an Hecken geht es schräg daran vorbei. */
function slideHome(s: ArenaState, u: Unit, meters: number): void {
  if (!canMove(u) || u.sort === 'lager') return;
  const { map } = runtimeOf(s);
  const [hx, hz] = spawnOf(u.team as 1 | 2);
  for (let done = 0; done < meters; done += 0.25) {
    const d = Math.hypot(hx - u.x, hz - u.z);
    if (d < 4) return;
    const [dx, dz] = [(hx - u.x) / d, (hz - u.z) / d];
    const step = [0, 0.6, -0.6, 1.2, -1.2, 1.55, -1.55]
      .map((a) => [u.x + (dx * Math.cos(a) - dz * Math.sin(a)) * 0.25, u.z + (dx * Math.sin(a) + dz * Math.cos(a)) * 0.25] as const)
      .find(([x, z]) => !isBlockedAt(map, x, z));
    if (!step) return;
    [u.x, u.z] = step;
  }
}

/** Nach dem Versetzen gilt kein alter Befehl mehr. */
function arrived(u: Unit): void {
  if (u.sort !== 'held') return;
  const h = u as Hero;
  h.order = { k: 'none' };
  h.stick = null;
  h.recall = 0;
}

export const zenzi: HeroModule = {
  def: {
    id: 'zenzi',
    name: 'Zenzi Zurück',
    short: 'Zenzi',
    role: 'Störer',
    line: 'Schickt andere zurück an den Anfang und freut sich über jede Sechs.',
    ease: 2,
    color: '#d84a3a',
    passive: { name: 'Noch eine Sechs!', text: 'Bei jedem Wurf würfelt sie: Mit einer Sechs darf sie sofort noch einmal werfen.' },
    base: { dry: 665, dryUp: 70, puste: 115, pusteUp: 10, pusteRegen: 3.6, arm: 57.5, armUp: 5.9, guard: 14, guardUp: 2.2, speed: 4.25, range: 5.6, every: 1.05, regen: 1.9 },
    abilities: kit(
      { name: 'Zurücksetzen', aim: 'punkt', range: 8, size: 1.6, cost: [30, 33, 36], cooldown: [11, 10, 9], v: { nass: [65, 100, 135] }, craft: { nass: 0.6 }, say: (n) => `Wer getroffen wird, landet dort, wo er vor 3 s stand, und bekommt ${n('nass')} Nässe.` },
      { name: 'Vorrücken', aim: 'freund', range: 8, size: 0, cost: [28, 30, 32], cooldown: [12, 11, 10], v: { flott: [25, 30, 35], schild: [50, 80, 110] }, craft: { schild: 0.5 }, say: (n) => `Ein Freund (oder sie) hüpft weit nach vorn, ist ${n('flott')} % schneller und hat ${n('schild')} Schirm.` },
      { name: 'Sicheres Feld', aim: 'punkt', range: 6, size: 2.6, cost: [35, 38, 41], cooldown: [18, 16.5, 15], v: { zeit: [2.2, 2.7, 3.2] }, say: (n) => `${n('zeit')} s lang ein sicherer Kreis: Niemand darin wird nass, und keiner darin wirft.` },
      { name: 'Alles auf Anfang', aim: 'punkt', range: 7, size: 4, cost: [65, 65], cooldown: [75, 60], v: { nass: [100, 160], weit: [8, 11] }, craft: { nass: 0.7 }, say: (n) => `Alle Gegner im Kreis rutschen ${n('weit')} m Richtung Zuhause: ${n('nass')} Nässe.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'muetze', 'wurfarm', 'schuhe', 'thermos', 'pudelmuetze', 'kessel'],
  },
  icons: [
    '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 0 0-10h-2M20 17h.01M16 20h.01"/>',
    '<circle cx="7" cy="8" r="3"/><path d="M4 20l1-6h4l1 6zM13 12h8M17 8l4 4-4 4"/>',
    '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><path d="M12 7l5 2v3c0 3-2 5-5 6-3-1-5-3-5-6V9z"/>',
    '<path d="M3 12a9 9 0 1 0 3-6.700M3 3v5h5M9 12h.01M12 9h.01M15 12h.01M12 15h.01M12 12h.01"/>',
  ],
  crowd: null,
  step(s, h, dt) {
    h.hs[0] -= dt;
    if (h.hs[0] > 0) return;
    h.hs[0] = PAST_STEP;
    // Nach einer Pause (selbst nass gewesen) sind die alten Orte zu alt.
    if (s.time - h.hs[1] > PAST_STEP * 2) s.past?.forEach((list) => (list.length = 0));
    h.hs[1] = s.time;
    record(s, h);
  },
  threw(s, h) {
    if (nextRandom(s) < 1 / 6) {
      h.cd = AGAIN;
      h.pause = 0.1;
      fxDice(s, h.x, h.z, 6, 0, h.team);
    }
    return 1;
  },
  cast({ s, h, slot, rank, def, aim, x, z, P }) {
    if (slot === 0) {
      const t = s.heroes.filter((f) => f.team !== h.team && isUp(f) && !f.leap && sees(h.team, f) && Math.hypot(f.x - x, f.z - z) <= def.size + 0.4).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      fxRing(s, x, z, def.size, 0.4, 2, h.team);
      if (!t) return;
      if (canMove(t)) {
        const [px, pz] = pastSpot(s, t);
        fxSparkle(s, t.x, t.z, 2, h.team);
        [t.x, t.z] = landing(s, px, pz);
        arrived(t);
        fxSparkle(s, t.x, t.z, 2, h.team);
      }
      skillHit(s, t, P('nass'), { slow: 0.25, slowT: 1 }, h);
    } else if (slot === 1) {
      const f = pickFriend(s, h, def.range, aim.id) ?? h;
      addBuff(f, 'flott', 2.5, P('flott'));
      addBuff(f, 'schild', 3, P('schild'));
      fxSparkle(s, f.x, f.z, 1, h.team);
      if (!canMove(f)) return;
      const to = landing(s, f.x + Math.sin(f.yaw) * 5, f.z + Math.cos(f.yaw) * 5);
      startLeap(f, to, 1, rank, 0, to[0], to[1], 0.4);
      f.leap!.hop = true;
    } else if (slot === 2) {
      addArea(s, { kind: 'sicher', team: h.team, by: h.id, x, z, r: def.size, t: P('zeit') });
      fxRing(s, x, z, def.size, 0.6, 5, h.team);
    } else {
      fxRing(s, x, z, def.size, 0.6, 2, h.team);
      for (const t of skillTargets(s, h.team)) {
        if (Math.hypot(t.x - x, t.z - z) > def.size + t.r * 0.5) continue;
        fxSparkle(s, t.x, t.z, 2, h.team);
        slideHome(s, t, P('weit'));
        arrived(t);
        fxSparkle(s, t.x, t.z, 2, h.team);
        skillHit(s, t, P('nass'), { slow: 0.3, slowT: 1.5 }, h);
      }
    }
  },
  areas: {
    sicher: (_s, a) => a.t > 0,
  },
  bot({ s, h, t, d, foes, pals, back, weak, home, can, cast, inside, aimAt }) {
    // Sicheres Feld: wenn es eng wird.
    if (can(2) && weak.dry < weak.max * 0.4 && foes.some((f) => gap(f, weak) < 6.5) && gap(weak, h) <= 6 && cast(2, { x: weak.x, z: weak.z })) return;
    if (back) {
      // Sich selbst Richtung Haus hüpfen lassen.
      if (can(1) && Math.abs(h.yaw - Math.atan2(home[0] - h.x, home[1] - h.z)) < 0.7) cast(1, { id: h.id });
      return;
    }
    if (!t) return;
    if (can(3) && d < 8 && (foes.filter((f) => gap(f, t) <= 4).length >= 2 || (t.dry < t.max * 0.5 && pals.length > 0)) && cast(3, { x: t.x, z: t.z })) return;
    // Zurücksetzen lohnt, wenn sich der andere in den letzten Sekunden weit bewegt hat.
    const [px, pz] = pastSpot(s, t);
    if (can(0) && d < 8.5 && (t.dry < t.max * 0.6 || Math.hypot(px - t.x, pz - t.z) > 3) && cast(0, aimAt(t, 0.1))) return;
    if (can(1) && inside(7) >= 1) {
      const runner = [h, ...pals].find((f) => gap(f, h) <= 8 && f.dry > f.max * 0.6 && Math.hypot(t.x - f.x, t.z - f.z) > 5 && Math.abs(f.yaw - Math.atan2(t.x - f.x, t.z - f.z)) < 0.6);
      if (runner) cast(1, { id: runner.id });
    }
  },
};
