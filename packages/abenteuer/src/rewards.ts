import type { Rng } from '@brett-und-blatt/engine';
import { CARDS } from './cards';
import { HEROES } from './heroes';
import type { HeroId } from './types';

/**
 * Drei verschiedene Karten zur Wahl (eine davon darf genommen werden). Startkarten kommen nicht vor.
 * `rarePercent` ist die Chance je Karte, eine seltene zu sein.
 */
export function rewardOffer(hero: HeroId, rng: Rng, rarePercent = 20): string[] {
  const starter = new Set(HEROES[hero].starterDeck);
  const pool = Object.values(CARDS).filter((c) => c.hero === hero && !starter.has(c.id));
  const common = rng.shuffle(pool.filter((c) => !c.rarity));
  const rare = rng.shuffle(pool.filter((c) => c.rarity));
  return Array.from({ length: 3 }, () => (rng.chance(rarePercent / 100) ? rare : common).pop()!.id);
}
