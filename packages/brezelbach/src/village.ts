import { earnedAchievements } from './achievements';
import { arrivedResidents } from './residents';
import { stageOf } from './rights';
import { rankOf, type BrezelbachState } from './state';

/*
 * Das Dorf für die Klassenkarte (#858): nur drei kleine, personenfreie Zahlen – Stufe des Stadtrechts, Zahl der Bewohner und
 * Zahl der Stempel. Keine Brezelzahl (sie hängt am Spielstil und lässt sich nicht vergleichen), keine Namen, keine Geräte.
 */

export interface VillageCard {
  /** Stufe des Stadtrechts (0 = Marktflecken). */
  rank: number;
  residents: number;
  stamps: number;
}

export function villageCard(state: BrezelbachState): VillageCard {
  return { rank: stageOf(rankOf(state)), residents: arrivedResidents(state).length, stamps: earnedAchievements(state).length };
}

/** Wert für eine Rangfolge der Dörfer: Stempel und Bewohner zählen gleich, die Stufe vorweg. */
export const villageScore = (card: VillageCard): number => card.rank * 1000 + card.stamps + card.residents;
