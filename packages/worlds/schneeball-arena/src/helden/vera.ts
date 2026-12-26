import { addArea, addBuff, dryUp, fxRing, fxSparkle, gap, hasBuff, isUp, reflectShot, sees } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { LOOK, type HeroModule } from './types';

/* Vera Vierfarb: aus unserem Kartenspiel „Eins!“. Ihre Farbe wechselt mit jedem Wurf. */

/** Reihenfolge der Farben (`h.hs[0]` zählt die Würfe). */
export const COLORS = ['rot', 'gelb', 'gruen', 'blau'] as const;
export type Color = (typeof COLORS)[number];
export const colorOfVera = (h: Hero): Color => COLORS[h.hs[0] % COLORS.length]!;
const RED_BONUS = 0.25;

/** Zeigt die aktuelle Farbe als Zustand an. */
function show(h: Hero): void {
  const now = colorOfVera(h);
  if (!hasBuff(h, now)) h.buffs = h.buffs.filter((b) => !(COLORS as readonly string[]).includes(b.k));
  addBuff(h, now, 0.5, 1);
}

/** Die Zugabe der Farbe fürs ganze Team. */
function gift(s: ArenaState, f: Hero, color: Color, time: number, shield: number): void {
  if (color === 'rot') addBuff(f, 'laune', time, 1);
  else if (color === 'gelb') addBuff(f, 'flott', time, 0.3);
  else if (color === 'gruen') addBuff(f, 'kakao', time, 1);
  else addBuff(f, 'schild', time, shield);
  fxSparkle(s, f.x, f.z, color === 'rot' ? 2 : color === 'gelb' ? 1 : color === 'gruen' ? 5 : 3, f.team);
}

export const vera: HeroModule = {
  def: {
    id: 'vera',
    name: 'Vera Vierfarb',
    short: 'Vera',
    role: 'Trickser',
    line: 'Spielt ihre Farbkarten: Zieh zwei, Aussetzen, Richtungswechsel.',
    ease: 2,
    color: '#b64ab0',
    passive: { name: 'Farbwechsel', text: 'Jeder Wurf wechselt die Farbe: Rot nasser, Gelb flinker, Grün trocknet, Blau schirmt.' },
    base: { dry: 600, dryUp: 66, puste: 120, pusteUp: 10, pusteRegen: 3.8, arm: 48.5, armUp: 5.8, guard: 13, guardUp: 2.2, speed: 4.3, range: 5.6, every: 1, regen: 1.9 },
    abilities: kit(
      { name: 'Zieh zwei', aim: 'linie', range: 8.5, size: 0.9, cost: [28, 30, 32], cooldown: [6.5, 6, 5.5], v: { nass: [42, 62, 82] }, craft: { nass: 0.4 }, say: (n) => `Wirft zwei Karten dicht nebeneinander: je ${n('nass')} Nässe.` },
      { name: 'Aussetzen', aim: 'punkt', range: 7.5, size: 1.6, cost: [32, 35, 38], cooldown: [15, 14, 13], v: { zeit: [0.9, 1.2, 1.5], nass: [30, 50, 70] }, craft: { nass: 0.3 }, say: (n) => `Ein Gegner muss ${n('zeit')} s aussetzen: nicht laufen, werfen oder zaubern. ${n('nass')} Nässe.` },
      { name: 'Richtungswechsel', aim: 'selbst', range: 0, size: 3.5, cost: [30, 32, 34], cooldown: [15, 13.5, 12], v: { zeit: [1.4, 1.8, 2.2] }, say: (n) => `${n('zeit')} s lang fliegen Bälle der anderen in ihrer Nähe einfach zurück.` },
      { name: 'Farbwahl', aim: 'selbst', range: 0, size: 1, cost: [65, 65], cooldown: [75, 60], v: { zeit: [6, 8], schild: [130, 200] }, craft: { schild: 0.7 }, say: (n) => `Das ganze Team bekommt ${n('zeit')} s die Zugabe ihrer Farbe (Blau: ${n('schild')} Schirm).` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'thermos', 'wurfarm', 'muetze', 'kessel', 'schuhe', 'pudelmuetze'],
  },
  icons: [
    '<rect x="4" y="6" width="9" height="13" rx="1.500" transform="rotate(-10 8 12)"/><rect x="11" y="5" width="9" height="13" rx="1.500" transform="rotate(10 16 12)"/><path d="M14 11h4M16 9v4"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M5.600 18.400L18.400 5.600"/>',
    '<path d="M4 9h13l-4-4M20 15H7l4 4"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>',
  ],
  crowd: 0,
  step(_s, h) {
    show(h);
  },
  threw(s, h) {
    const color = colorOfVera(h);
    h.hs[0] = (h.hs[0] + 1) % COLORS.length;
    if (color === 'gelb') addBuff(h, 'flott', 1.2, 0.2);
    else if (color === 'gruen') dryUp(s, h, 8 + 2 * h.level, h);
    else if (color === 'blau') addBuff(h, 'schild', 1.5, 12 + 3 * h.level);
    show(h);
    return color === 'rot' ? 1 + RED_BONUS : 1;
  },
  cast({ s, h, slot, def, x, z, P, line }) {
    if (slot === 0) {
      for (const yaw of [-0.07, 0.07]) line(LOOK.karte, 12, P('nass'), { yaw, size: 14 });
    } else if (slot === 1) {
      const t = s.heroes.filter((f) => f.team !== h.team && isUp(f) && !f.leap && sees(h.team, f) && Math.hypot(f.x - x, f.z - z) <= def.size + 0.4).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      fxRing(s, x, z, def.size, 0.4, 4, h.team);
      if (!t) return;
      addBuff(t, 'aussetzen', P('zeit'), 1);
      line(LOOK.karte, 20, P('nass'), { size: 16, left: Math.min(def.range, gap(h, t)) + 0.5 });
      fxSparkle(s, t.x, t.z, 4, h.team);
    } else if (slot === 2) {
      addArea(s, { kind: 'wende', team: h.team, by: h.id, x: h.x, z: h.z, r: def.size, t: P('zeit') });
      fxRing(s, h.x, h.z, def.size, 0.6, 3, h.team);
    } else {
      const color = colorOfVera(h);
      for (const f of s.heroes) if (f.team === h.team && isUp(f)) gift(s, f, color, P('zeit'), P('schild'));
      fxRing(s, h.x, h.z, 3, 0.7, color === 'rot' ? 2 : color === 'gelb' ? 1 : color === 'gruen' ? 5 : 3, h.team);
    }
  },
  areas: {
    wende(s, a, _dt, src) {
      if (!src || src.wet > 0) return false;
      a.x = src.x;
      a.z = src.z;
      for (const p of [...s.shots]) if (p.team !== a.team && Math.hypot(p.x - a.x, p.z - a.z) <= a.r) reflectShot(s, p, src);
      return a.t > 0;
    },
  },
  bot({ s, h, t, d, foes, pals, back, can, cast, aimAt }) {
    if (can(2) && s.shots.some((p) => p.team !== h.team && gap(p, h) < 7) && h.dry < h.max * 0.85 && foes.length > 0 && cast(2)) return;
    if (!t) return;
    if (can(1) && d < 7.5 && (t.dry < t.max * 0.75 || back) && cast(1, { x: t.x, z: t.z })) return;
    if (back) return;
    if (can(3) && d < 9 && pals.some((p) => gap(p, h) <= 10) && cast(3)) return;
    if (can(0) && d < 8 && cast(0, aimAt(t, d / 12))) return;
  },
};
