import { pickFriend, skillTargets } from '../abilities';
import { spawnOf } from '../arena';
import { addArea, addBuff, dryUp, emit, FX, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, skillHit, t10 } from '../core';
import { kit } from '../heroKit';
import type { ArenaState, Hero } from '../types';
import { LOOK, type HeroModule } from './types';

/* Balduin Backofen: der Bäcker mit den Reutlinger Mutscheln. */

/** Alle so viele Sekunden fällt eine Mutschel aus dem Korb; höchstens `CRUMBS` liegen herum. */
export const CRUMB_EVERY = 11;
const CRUMBS = 3;
const CRUMB_SECONDS = 20;
/** Die acht Zacken des Mutscheltags: je ein kleines Geschenk. */
const GIFTS = ['trocken', 'schild', 'flott', 'puste', 'trocken', 'schild', 'flott', 'trocken'] as const;

const team = (s: ArenaState, team: number): Hero[] => s.heroes.filter((f) => f.team === team && isUp(f));

export const balduin: HeroModule = {
  def: {
    id: 'balduin',
    name: 'Balduin Backofen',
    short: 'Balduin',
    role: 'Hilfe',
    line: 'Der Bäcker verteilt warme Mutscheln und macht die Ofentür auf.',
    ease: 1,
    color: '#c8893c',
    passive: { name: 'Aus dem Korb', text: 'Ab und zu verliert er eine Mutschel. Wer aus dem Team sie aufhebt, trocknet.' },
    base: { dry: 600, dryUp: 68, puste: 120, pusteUp: 10, pusteRegen: 3.8, arm: 47.5, armUp: 5.3, guard: 16, guardUp: 2.4, speed: 4.1, range: 5.2, every: 1.05, regen: 2.1 },
    abilities: kit(
      { name: 'Mutschelwurf', aim: 'freund', range: 8, size: 0, cost: [32, 36, 40], cooldown: [7.5, 6.8, 6], v: { trocken: [75, 115, 155] }, craft: { trocken: 0.9 }, say: (n) => `Wirft einem Freund eine Mutschel zu: ${n('trocken')} trockener. Ohne Freund isst er sie selbst.` },
      { name: 'Ofentür', aim: 'punkt', range: 3, size: 2.6, cost: [30, 32, 34], cooldown: [16, 15, 14], v: { zeit: [1.8, 2.3, 2.8] }, say: (n) => `Warme Luft aus dem Ofen: ${n('zeit')} s lang schmelzen alle Würfe der anderen, die hineinfliegen.` },
      { name: 'Mehlsack', aim: 'punkt', range: 7.5, size: 2.4, cost: [34, 37, 40], cooldown: [9, 8.3, 7.6], v: { nass: [50, 75, 100], langsam: [40, 46, 52] }, craft: { nass: 0.6 }, say: (n) => `Ein Mehlsack platzt: ${n('nass')} Nässe und 2 s lang ${n('langsam')} % langsamer.` },
      { name: 'Mutscheltag', aim: 'selbst', range: 0, size: 1, cost: [70, 70], cooldown: [80, 65], v: { trocken: [40, 62] }, craft: { trocken: 0.2 }, say: (n) => `Acht Zacken, acht Geschenke fürs ganze Team: trocknen (${n('trocken')}), Puste, Tempo und Schirm.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'schal', 'schuhe', 'pudelmuetze', 'laterne'],
  },
  icons: [
    '<path d="M12 2.500l2 5 5-2-2 5 4.500 2-4.500 2 2 5-5-2-2 4.500-2-4.500-5 2 2-5-4.500-2 4.500-2-2-5 5 2z"/>',
    '<path d="M4 21V9a8 6 0 0 1 16 0v12zM4 21h16"/><path d="M9 17c-1.500-2 1.500-3 0-5M15 17c-1.500-2 1.500-3 0-5"/>',
    '<path d="M8 8h8l3 11a1.500 1.500 0 0 1-1.500 2h-11A1.500 1.500 0 0 1 5 19zM8 8L7 4h10l-1 4M10 14h4"/>',
    '<rect x="3.500" y="4" width="17" height="17" rx="2"/><path d="M3.500 9h17M8 2.500V5M16 2.500V5M12 11.500l1.200 2.500 2.500.5-1.800 1.800.5 2.700-2.400-1.300-2.400 1.300.5-2.700-1.800-1.800 2.500-.5z"/>',
  ],
  crowd: 2,
  step(s, h, dt) {
    h.hs[0] += dt;
    if (h.hs[0] < CRUMB_EVERY) return;
    // Am Ofen bäckt er nur; fallen lässt er sie unterwegs.
    const [x, z] = spawnOf(h.team);
    if (Math.hypot(h.x - x, h.z - z) < 7) return;
    h.hs[0] = 0;
    const mine = s.areas.filter((a) => a.kind === 'mutschel' && a.by === h.id);
    if (mine.length >= CRUMBS) s.areas = s.areas.filter((a) => a !== mine[0]);
    addArea(s, { kind: 'mutschel', team: h.team, by: h.id, x: h.x, z: h.z, r: 0.8, t: CRUMB_SECONDS, amt: 50 + 9 * h.level });
  },
  cast({ s, h, slot, def, aim, x, z, P }) {
    if (slot === 0) {
      const f = pickFriend(s, h, def.range, aim.id) ?? h;
      if (f !== h) emit(s, h.team, [[h.x, h.z], [f.x, f.z]], [FX.throw, LOOK.brezel, t10(h.x), t10(h.z), t10(f.x), t10(f.z), 25, h.team, 14, 0]);
      dryUp(s, f, P('trocken'), h);
      fxHearts(s, f.x, f.z, 1, h.team);
    } else if (slot === 1) {
      addArea(s, { kind: 'ofentuer', team: h.team, by: h.id, x, z, r: def.size, t: P('zeit') });
      fxRing(s, x, z, def.size, 0.6, 1, h.team);
    } else if (slot === 2) {
      addArea(s, { kind: 'mehlsack', team: h.team, by: h.id, x, z, r: def.size, t: 0.6, amt: P('nass'), eff: { slow: P('langsam'), slowT: 2 } });
      emit(s, h.team, [[h.x, h.z], [x, z]], [FX.throw, LOOK.schnee, t10(h.x), t10(h.z), t10(x), t10(z), 60, h.team, 30, 0]);
    } else {
      addArea(s, { kind: 'mutscheltag', team: h.team, by: h.id, x: h.x, z: h.z, r: 0.6, t: 4.2, amt: P('trocken') });
    }
  },
  areas: {
    mutschel(s, a, _dt, src) {
      for (const f of team(s, a.team)) {
        if (f.id === a.by || f.leap || f.dry >= f.max || Math.hypot(f.x - a.x, f.z - a.z) > a.r + f.r) continue;
        dryUp(s, f, a.amt, src);
        fxHearts(s, f.x, f.z, 0.8, a.team);
        return false;
      }
      return a.t > 0;
    },
    ofentuer(s, a) {
      for (const p of s.shots) {
        if (p.team === a.team || p.left <= 0 || Math.hypot(p.x - a.x, p.z - a.z) > a.r) continue;
        p.left = 0;
        emit(s, a.team, [[p.x, p.z]], [FX.stop, p.id, t10(p.x), t10(p.z)]);
        fxSplash(s, p.x, p.z, 0.6, a.team, 1);
      }
      s.shots = s.shots.filter((p) => p.left > 0 || p.fan > 0);
      return a.t > 0;
    },
    mehlsack(s, a, _dt, src) {
      if (a.t > 0) return true;
      fxSplash(s, a.x, a.z, a.r, a.team, 0);
      for (const t of skillTargets(s, a.team)) if (Math.hypot(t.x - a.x, t.z - a.z) <= a.r + t.r * 0.6) skillHit(s, t, a.amt, a.eff, src);
      return false;
    },
    mutscheltag(s, a, dt, src) {
      a.beat -= dt;
      if (a.beat > 0) return true;
      a.beat += 0.5;
      const gift = GIFTS[a.v];
      if (!gift) return false;
      a.v += 1;
      for (const f of team(s, a.team)) {
        if (gift === 'trocken') dryUp(s, f, a.amt, src);
        else if (gift === 'puste') f.puste = Math.min(f.s.maxPuste, f.puste + 14);
        else if (gift === 'flott') addBuff(f, 'flott', 1.2, 0.2);
        else addBuff(f, 'schild', 4, a.amt * 1.5);
        fxSparkle(s, f.x, f.z, gift === 'trocken' ? 2 : gift === 'puste' ? 3 : gift === 'flott' ? 5 : 1, a.team);
      }
      return a.v < GIFTS.length;
    },
  },
  bot({ h, t, d, foes, pals, back, weak, can, cast, aimAt }) {
    const hurt = [h, ...pals].filter((p) => gap(p, h) <= 12 && p.dry < p.max * 0.6);
    if (can(3) && (hurt.length >= 2 || (foes.length >= 2 && pals.length >= 1 && weak.dry < weak.max * 0.7)) && cast(3)) return;
    if (can(0) && weak.dry < weak.max * 0.72 && cast(0, { id: weak.id })) return;
    if (!t) return;
    // Die Ofentür zwischen sich und das Gegenüber.
    if (can(1) && d < 8 && (back || weak.dry < weak.max * 0.55) && cast(1, { x: h.x + ((t.x - h.x) / d) * 2.4, z: h.z + ((t.z - h.z) / d) * 2.4 })) return;
    if (can(2) && d < 8.5) cast(2, aimAt(t, 0.6));
  },
};
