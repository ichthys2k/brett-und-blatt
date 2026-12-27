import { FLAG_WET, type ActorView } from '@brett-und-blatt/strategie/light';

import { HERO_IDS } from '../heroes';
import { BUFF_KINDS, THING_KINDS, kindIndex } from '../types';

/** „Alles umgedreht“: Die eigene Ansicht zeigt bei allen anderen nur Kartenrücken. Ändert nichts an Zielen und Befehlen. */
export const isFlipped = (own: { buffs: readonly (readonly number[])[] } | null | undefined): boolean => Boolean(own?.buffs.some((b) => BUFF_KINDS[b[0]!] === 'verdeckt'));

/* Auswahl von Zielen aus den sichtbaren Figuren (reine Rechnung für „Werfen“, Zeiger und Zielhilfe). */

export const KIND = {
  helper: kindIndex('baeuerchen'),
  sled: kindIndex('schlitten'),
  snowman: kindIndex('schneemann'),
  banner: kindIndex('teamfahne'),
  stall: kindIndex('bude'),
  camp: kindIndex('lager'),
  fake: kindIndex('attrappe'),
} as const;

/** Arten der Figuren: eine Menge, kein Bereich (neue Figuren stehen hinten in der Liste). */
let heroKinds: ReadonlySet<number> | null = null;
export const isHeroKind = (kind: number): boolean => (heroKinds ??= new Set([...HERO_IDS.map(kindIndex), kindIndex('bennoturm'), kindIndex('konradoben'), kindIndex('schneeriese')])).has(kind);

type Seen = Pick<ActorView, 'id' | 'kind' | 'team' | 'x' | 'z' | 'dry' | 'flags'>;

/** Aufgestellte Dinge (Schafe, Fässer, Steine): nie ein Ziel. */
let thingKinds: ReadonlySet<number> | null = null;
export const isThingKind = (kind: number): boolean => (thingKinds ??= new Set(THING_KINDS.map(kindIndex))).has(kind);

/** Kann mein Team diese Figur bewerfen? `open` = Teamfahnen erreichbar (Brett, Blatt). */
export function canThrowAt(a: Seen, team: 1 | 2, open: readonly number[]): boolean {
  if (a.team === team || a.kind === KIND.stall || a.kind === KIND.fake || isThingKind(a.kind) || a.dry <= 0 || a.flags & FLAG_WET) return false;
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
