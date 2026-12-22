import type { Rng } from '@brett-und-blatt/engine';
import { CARDS } from './cards';
import { HEROES } from './heroes';
import type { HeroId } from './types';

/** Drei verschiedene Karten zur Wahl (eine davon darf genommen werden). Startkarten kommen nicht vor. */
export function rewardOffer(hero: HeroId, rng: Rng): string[] {
  const starter = new Set(HEROES[hero].starterDeck);
  const pool = Object.values(CARDS).filter((c) => c.hero === hero && !starter.has(c.id));
  return rng.shuffle(pool).slice(0, 3).map((c) => c.id);
}
