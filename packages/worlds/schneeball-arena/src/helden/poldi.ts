import { nextRandom } from '@brett-und-blatt/strategie/light';
import { addBuff, dropBuff, fxSparkle, fxConfetti } from '../core';
import { kit } from '../heroKit';
import { LOOK, type HeroModule } from './types';

/* Poldi Pokerface: Man weiß bei ihm nie, woran man ist. */

/** So oft ist im „Bluff“ wirklich Schnee drin. */
export const BLUFF_REAL = 0.72;
/** Anteil der Trockenheit, den er beim „All-in“ setzt, und wie viel davon als Nässe mitfliegt. */
const STAKE = 0.4;
const STAKE_POWER = 0.6;
const POSE_SECONDS = 5;

export const poldi: HeroModule = {
  def: {
    id: 'poldi',
    name: 'Poldi Pokerface',
    short: 'Poldi',
    role: 'Schabernack',
    line: 'Blufft, spielt Schneemann und hat immer noch ein Ass im Ärmel.',
    ease: 3,
    color: '#2f8f5b',
    passive: { name: 'Verdeckte Karten', text: 'Die anderen sehen nicht, wie trocken er noch ist.' },
    base: { dry: 680, dryUp: 67, puste: 110, pusteUp: 9, pusteRegen: 3.5, arm: 59.5, armUp: 6, guard: 14, guardUp: 2.2, speed: 4.3, range: 5.9, every: 1, regen: 1.9 },
    abilities: kit(
      { name: 'Bluff', aim: 'linie', range: 9, size: 1.7, cost: [26, 29, 32], cooldown: [6.5, 6, 5.5], v: { nass: [100, 150, 200] }, craft: { nass: 0.9 }, say: (n) => `Wirft eine dicke Kugel: meist ${n('nass')} Nässe, manchmal nur Luft. Vorher sieht das keiner.` },
      { name: 'Pokerface', aim: 'selbst', range: 0, size: 0, cost: [25, 25, 25], cooldown: [18, 16, 14], v: { schild: [30, 50, 70] }, craft: { schild: 0.4 }, say: (n) => `Steht 5 s als Schneemann da, bis er sich rührt oder nass wird. Ein Schirm hält ${n('schild')} Nässe ab.` },
      { name: 'Ass im Ärmel', aim: 'selbst', range: 0, size: 0, cost: [20, 20, 20], cooldown: [24, 21, 18], v: { puste: [10, 20, 30] }, say: (n) => `Seine letzte Fähigkeit ist sofort wieder bereit (die große nur halb). Dazu ${n('puste')} Puste.` },
      { name: 'All-in', aim: 'linie', range: 14, size: 2.8, cost: [55, 55], cooldown: [70, 55], v: { nass: [90, 150] }, craft: { nass: 0.7 }, say: (n) => `Setzt 40 % seiner Trockenheit auf einen Riesenwurf: ${n('nass')} Nässe plus gut die Hälfte vom Einsatz.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'e', 'r', 'q'],
    build: ['handschuhe', 'thermos', 'wurfarm', 'muetze', 'schuhe', 'kessel', 'pudelmuetze'],
  },
  icons: [
    '<circle cx="12" cy="12" r="8.500" stroke-dasharray="4 3.500"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.500c-1 .5-1 1-1 2M12 17h.01"/>',
    '<circle cx="12" cy="16" r="5.500"/><circle cx="12" cy="7" r="3.500"/><path d="M10.800 6.500h.01M13.200 6.500h.01M10.500 8.500h3"/>',
    '<rect x="10" y="3" width="10" height="14" rx="2"/><path d="M15 7l2 3-2 3-2-3zM3 21l7-5M3 14l7 2"/>',
    '<path d="M4 16h16M4 12h16M6 8h12M9 4h6M5 20h14"/>',
  ],
  crowd: 0,
  veiled: true,
  secret: [1],
  blocked: (_s, h, slot) => slot === 2 && !(h.cds[h.hs[0]]! > 0),
  teamCast(_s, me, caster, slot) {
    if (caster === me && slot !== 2) me.hs[0] = slot;
  },
  step(_s, h, dt) {
    h.hs[1] = Math.max(0, h.hs[1] - dt);
    // Wer sich rührt, fliegt auf (kurz nach dem Hinstellen noch nicht).
    if (h.moving && h.hs[1] <= 0) dropBuff(h, 'pose');
  },
  cast({ s, h, slot, P, line }) {
    if (slot === 0) {
      const real = nextRandom(s) < BLUFF_REAL;
      line(LOOK.schnee, 10, real ? P('nass') : 0, { r: 0.85, size: 34 });
    } else if (slot === 1) {
      h.order = { k: 'none' };
      h.stick = null;
      h.hs[1] = 0.4;
      addBuff(h, 'pose', POSE_SECONDS, 1);
      addBuff(h, 'schild', POSE_SECONDS, P('schild'));
    } else if (slot === 2) {
      const last = h.hs[0];
      h.cds[last] = last === 3 ? h.cds[last]! / 2 : 0;
      h.puste = Math.min(h.s.maxPuste, h.puste + P('puste'));
      fxSparkle(s, h.x, h.z, 1, h.team);
    } else {
      const stake = Math.floor(h.dry * STAKE);
      h.dry -= stake;
      fxConfetti(s, h.x, h.z, 1.6, h.team);
      line(LOOK.schnee, 11, P('nass') + stake * STAKE_POWER, { pierce: true, push: 1.2, size: 56, r: this.def.abilities.r.size / 2 });
    }
  },
  bot({ h, t, d, back, foes, can, cast, inside, aimAt }) {
    if (can(2) && foes.length > 0 && cast(2)) return;
    if (back && t && d > 4 && d < 10 && can(1) && h.dry > h.max * 0.2 && cast(1)) return;
    if (!t) return;
    if (!back && can(3) && h.dry > h.max * 0.5 && d < 11 && (t.dry < t.max * 0.6 || inside(10) >= 2) && cast(3, aimAt(t, d / 11))) return;
    if (can(0) && d < 9 && cast(0, aimAt(t, d / 10))) return;
  },
};
