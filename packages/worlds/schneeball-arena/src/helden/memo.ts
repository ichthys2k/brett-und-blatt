import { yawOf } from '@brett-und-blatt/strategie/light';
import { pickFriend, skillTargets } from '../abilities';
import { addArea, addBuff, dryUp, emit, FX, fxHearts, fxRing, fxSparkle, fxSplash, gap, isUp, sees, skillHit, t10 } from '../core';
import { HEROES, HERO_IDS, SLOTS } from '../heroes';
import { kit } from '../heroKit';
import type { ArenaState, Hero, Unit } from '../types';
import { LOOK, type CastContext, type HeroModule } from './types';

/* Memo: das Spiel mit den verdeckten Karten – wer zwei Gleiche findet, hat ein Pärchen. */

/** So viel nasser macht der zweite Treffer auf dieselbe Figur. */
export const PAIR_BONUS = 0.25;
/** So viel Nässe kommt beim anderen Teil eines Pärchens mit an. */
export const PAIR_SHARE = [0.35, 0.45, 0.55] as const;
const PAIR_SECONDS = 5;

/** Die zuletzt mitbekommene Fähigkeit oder `null`. */
export function remembered(h: Hero): { hero: number; slot: number } | null {
  return h.hs[1] > 0 ? { hero: Math.floor((h.hs[1] - 1) / 10), slot: (h.hs[1] - 1) % 10 } : null;
}

/**
 * „Gemerkt“ spielt die Fähigkeit schwächer nach: Form (Linie, Kreis, Fächer, rundum, Freund) und Art (Nässe, Trocknen,
 * Schirm, Tempo) kommen von dort, die Zahlen von Memo.
 */
function echo(c: CastContext, seen: { hero: number; slot: number }): void {
  const { s, h, x, z, dx, dz, P, line, aim } = c;
  const def = HEROES[HERO_IDS[seen.hero]!]!.abilities[SLOTS[seen.slot]!];
  const has = (k: string): boolean => def.v[k] !== undefined;
  const nass = P('nass');
  const helps = !has('nass') && (has('trocken') || has('schild') || def.aim === 'freund');
  const dry = (f: Hero): void => {
    if (has('trocken')) dryUp(s, f, P('trocken'), h);
    else addBuff(f, 'schild', 3, P('trocken'));
    fxHearts(s, f.x, f.z, 0.8, h.team);
  };
  const hit = (t: Unit): void => skillHit(s, t, nass, { slow: 0.3, slowT: 1.2 }, h);
  fxSparkle(s, h.x, h.z, 4, h.team);
  if (def.aim === 'freund') dry(pickFriend(s, h, Math.max(def.range, 6), aim.id) ?? h);
  else if (helps) {
    const [cx, cz] = def.aim === 'selbst' ? [h.x, h.z] : [x, z];
    const r = Math.max(2.5, Math.min(4, def.size));
    for (const f of s.heroes) if (f.team === h.team && isUp(f) && Math.hypot(f.x - cx, f.z - cz) <= r) dry(f);
    fxRing(s, cx, cz, r, 0.5, 5, h.team);
  } else if (def.aim === 'linie') line(LOOK.karte, 11, nass, { r: 0.6, left: Math.max(6, Math.min(10, def.range)), slow: 0.3, slowT: 1.2 });
  else if (def.aim === 'kegel') {
    const yaw = yawOf(dx, dz);
    const reach = Math.min(6, def.range);
    for (const t of skillTargets(s, h.team)) {
      let off = Math.abs(yawOf(t.x - h.x, t.z - h.z) - yaw);
      if (off > Math.PI) off = Math.PI * 2 - off;
      if (gap(h, t) <= reach + t.r && off <= Math.min(0.8, def.size) + 0.15) hit(t);
    }
    emit(s, h.team, [[h.x, h.z], [h.x + dx * 3, h.z + dz * 3]], [FX.wave, 2, t10(h.x), t10(h.z), t10(h.x + dx * reach), t10(h.z + dz * reach), 30, 3]);
  } else if (def.aim === 'punkt') {
    const r = Math.max(1.6, Math.min(2.6, def.size));
    addArea(s, { kind: 'platscher', team: h.team, by: h.id, x, z, r, t: 0.5, amt: nass, eff: { slow: 0.3, slowT: 1.2 } });
    emit(s, h.team, [[h.x, h.z], [x, z]], [FX.throw, LOOK.karte, t10(h.x), t10(h.z), t10(x), t10(z), 50, h.team, 16, 0]);
  } else if (has('nass')) {
    const r = Math.max(2.5, Math.min(3.5, def.size || 3));
    for (const t of skillTargets(s, h.team)) if (gap(h, t) <= r + t.r) hit(t);
    fxSplash(s, h.x, h.z, r, h.team, 0);
  } else {
    addBuff(h, 'flott', 2.5, 0.3);
    fxRing(s, h.x, h.z, 1.4, 0.4, 0, h.team);
  }
}

export const memo: HeroModule = {
  def: {
    id: 'memo',
    name: 'Memo Merkur',
    short: 'Memo',
    role: 'Trickser',
    line: 'Merkt sich alles, findet Pärchen und dreht die Karten um.',
    ease: 3,
    color: '#5a6fd0',
    passive: { name: 'Zwei Gleiche', text: 'Trifft Memo dieselbe Figur zweimal, ist das ein Pärchen: Der zweite Treffer macht 25 % nasser.' },
    base: { dry: 590, dryUp: 64, puste: 125, pusteUp: 11, pusteRegen: 4, arm: 51, armUp: 5.8, guard: 12, guardUp: 2, speed: 4.25, range: 5.2, every: 1, regen: 1.9 },
    abilities: kit(
      { name: 'Pärchen', aim: 'punkt', range: 8, size: 4, cost: [30, 33, 36], cooldown: [11, 10, 9], v: { nass: [50, 75, 100] }, craft: { nass: 0.5 }, say: (n) => `Verbindet zwei Gegner 5 s lang: ${n('nass')} Nässe, und wird einer nass, wird der andere mit nass.` },
      { name: 'Aufgedeckt', aim: 'punkt', range: 9, size: 4, cost: [28, 30, 32], cooldown: [13, 12, 11], v: { zeit: [3, 4, 5], nass: [40, 60, 80] }, craft: { nass: 0.4 }, say: (n) => `Deckt ${n('zeit')} s lang alles im Kreis auf, auch Versteckte und Verkleidete: ${n('nass')} Nässe.` },
      { name: 'Gemerkt', aim: 'punkt', range: 8, size: 1.6, cost: [30, 32, 34], cooldown: [10, 9, 8], v: { nass: [60, 90, 120], trocken: [50, 75, 100] }, craft: { nass: 0.6, trocken: 0.5 }, say: (n) => `Spielt die zuletzt gesehene Fähigkeit (nie die große) schwächer nach: ${n('nass')} nass, ${n('trocken')} trocken.` },
      { name: 'Alles umgedreht', aim: 'selbst', range: 0, size: 10, cost: [60, 60], cooldown: [75, 60], v: { zeit: [4, 5], nass: [90, 140] }, craft: { nass: 0.6 }, say: (n) => `Gegner in der Nähe: ${n('nass')} Nässe, und ${n('zeit')} s sehen sie bei allen nur Kartenrücken.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['handschuhe', 'thermos', 'wurfarm', 'muetze', 'kessel', 'schuhe', 'pudelmuetze'],
  },
  icons: [
    '<rect x="3" y="5" width="7" height="11" rx="1.500"/><rect x="14" y="8" width="7" height="11" rx="1.500"/><path d="M6.500 9v3M17.500 12v3M10 11l4 2"/>',
    '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    '<path d="M12 4a8 8 0 1 1-7.500 5M4 4v5h5M12 8v4l3 2"/>',
    '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 6h6v12H9zM9 6l6 12M15 6L9 18"/>',
  ],
  crowd: 0,
  dealt(s, h, target) {
    void s;
    const again = h.hs[0] === target.id;
    h.hs[0] = again ? 0 : target.id;
    return again ? 1 + PAIR_BONUS : 1;
  },
  anyCast(_s, me, caster, slot) {
    // Nie die große Fähigkeit und nie „Gemerkt“ selbst (auch nicht von einem anderen Memo).
    if (slot === 3 || (HERO_IDS[caster.hero] === 'memo' && slot === 2)) return;
    me.hs[1] = caster.hero * 10 + slot + 1;
  },
  blocked: (_s, h, slot) => slot === 2 && !remembered(h),
  cast(c) {
    const { s, h, slot, rank, def, x, z, P } = c;
    if (slot === 0) {
      const near = skillTargets(s, h.team)
        .filter((t) => t.sort !== 'lager' && sees(h.team, t) && Math.hypot(t.x - x, t.z - z) <= def.size + t.r)
        .sort((a, b) => Number(b.sort === 'held') - Number(a.sort === 'held') || Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
        .slice(0, 2);
      const amt = P('nass');
      for (const t of near) skillHit(s, t, amt, {}, h);
      if (near.length === 2) {
        const share = PAIR_SHARE[Math.min(3, rank) - 1]!;
        for (const [i, t] of near.entries()) {
          t.buffs = t.buffs.filter((b) => b.k !== 'paar');
          addBuff(t, 'paar', PAIR_SECONDS, near[1 - i]!.id + share);
          fxSparkle(s, t.x, t.z, 4, h.team);
        }
        emit(s, h.team, [[near[0]!.x, near[0]!.z], [near[1]!.x, near[1]!.z]], [FX.throw, LOOK.karte, t10(near[0]!.x), t10(near[0]!.z), t10(near[1]!.x), t10(near[1]!.z), 30, h.team, 10, 0]);
      }
      fxRing(s, x, z, def.size, 0.4, 4, h.team);
    } else if (slot === 1) {
      addArea(s, { kind: 'laterne', team: h.team, by: h.id, x, z, r: def.size, t: P('zeit') });
      for (const t of skillTargets(s, h.team)) {
        if (Math.hypot(t.x - x, t.z - z) > def.size) continue;
        t.buffs = t.buffs.filter((b) => b.k !== 'tarnung' && b.k !== 'pose');
        skillHit(s, t, P('nass'), {}, h);
      }
      fxRing(s, x, z, def.size, 0.8, 1, h.team);
    } else if (slot === 2) {
      echo(c, remembered(h)!);
    } else {
      const time = P('zeit');
      for (const t of skillTargets(s, h.team)) {
        if (t.sort === 'lager' || gap(h, t) > def.size + t.r) continue;
        // Nur die Anzeige ändert sich; Spielregeln und Zielen bleiben, wie sie sind.
        addBuff(t, 'verdeckt', time, 1);
        skillHit(s, t, P('nass'), { slow: 0.25, slowT: 1.5 }, h);
      }
      fxRing(s, h.x, h.z, def.size, 0.7, 4, h.team);
    }
  },
  bot({ s, h, t, d, foes, weak, back, can, cast, inside, aimAt }) {
    const seen = remembered(h);
    if (can(2) && seen) {
      const def = HEROES[HERO_IDS[seen.hero]!]!.abilities[SLOTS[seen.slot]!];
      const helps = def.v.nass === undefined && (def.v.trocken !== undefined || def.v.schild !== undefined || def.aim === 'freund');
      if (helps ? weak.dry < weak.max * 0.7 && cast(2, { x: weak.x, z: weak.z, id: weak.id }) : t && d < (def.aim === 'selbst' ? 3 : def.aim === 'kegel' ? 5.5 : 8) && cast(2, aimAt(t, 0.35))) return;
    }
    if (!t || back) return;
    if (can(3) && inside(9) >= 2 && cast(3)) return;
    if (can(1) && d < 9.5 && (t.buffs.some((b) => b.k === 'tarnung' || b.k === 'pose') || d < 7) && cast(1, aimAt(t, 0.2))) return;
    if (can(0) && d < 8.5 && (foes.filter((f) => gap(f, t) < 4).length >= 2 || s.helpers.some((u) => u.team !== h.team && sees(h.team, u) && gap(u, t) < 4) || t.dry < t.max * 0.5) && cast(0, aimAt(t, 0.1))) return;
  },
};
