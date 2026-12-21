import { FLAG_WET, type ActorView } from '@brett-und-blatt/strategie/light';

import { kindIndex } from '../types';

/* Auswahl von Zielen aus den sichtbaren Figuren (reine Rechnung für „Werfen“, Zeiger und Zielhilfe). */

export const KIND = {
  helper: kindIndex('baeuerchen'),
  sled: kindIndex('schlitten'),
  heroFirst: kindIndex('roessel'),
  heroLast: kindIndex('ente'),
  snowman: kindIndex('schneemann'),
  banner: kindIndex('teamfahne'),
  stall: kindIndex('bude'),
  camp: kindIndex('lager'),
} as const;

export const isHeroKind = (kind: number): boolean => kind >= KIND.heroFirst && kind <= KIND.heroLast;

type Seen = Pick<ActorView, 'id' | 'kind' | 'team' | 'x' | 'z' | 'dry' | 'flags'>;

/** Kann mein Team diese Figur bewerfen? `open` = Teamfahnen erreichbar (Brett, Blatt). */
export function canThrowAt(a: Seen, team: 1 | 2, open: readonly number[]): boolean {
  if (a.team === team || a.kind === KIND.stall || a.dry <= 0 || a.flags & FLAG_WET) return false;
  if (a.kind === KIND.banner) return open[a.team - 1] === 1;
  return true;
}

/** Nächstes Ziel für den Knopf „Werfen“: Heldinnen und Helden vor Helfern, dann Schneemann und Fahne, Lager zuletzt. */
export function nearestTarget(list: readonly Seen[], team: 1 | 2, open: readonly number[], x: number, z: number, range: number): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  for (const a of list) {
    if (!canThrowAt(a, team, open)) continue;
    const big = a.kind === KIND.snowman || a.kind === KIND.banner;
    const d = Math.hypot(a.x - x, a.z - z) - (big ? 1.1 : 0.45);
    if (d > range + (a.kind === KIND.camp ? 1.5 : 4)) continue;
    const near = d <= range + 0.4;
    const score = d + (near ? 0 : 6) + (isHeroKind(a.kind) ? 0 : big ? 5 : a.kind === KIND.camp ? 9 : 2.5);
    if (score < bestScore) {
      bestScore = score;
      best = a.id;
    }
  }
  return best;
}

/** Mitspielende Figur nahe am Zeiger (für Herzkarte und Rochade). */
export function friendNear(list: readonly Seen[], team: 1 | 2, x: number, z: number, own: number, reach = 2.4): number | null {
  let best: number | null = null;
  let bestD = reach;
  for (const a of list) {
    if (a.team !== team || !isHeroKind(a.kind) || a.flags & FLAG_WET) continue;
    const d = Math.hypot(a.x - x, a.z - z) + (a.id === own ? 0.6 : 0);
    if (d < bestD) {
      bestD = d;
      best = a.id;
    }
  }
  return best;
}
