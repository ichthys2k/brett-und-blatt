import { earnedAchievements } from './achievements';
import { arrivedResidents } from './residents';
import { stageNow, totalEarned, type BrezelbachState } from './state';

/*
 * Das Dorf für die Klassenkarte (#858): nur drei kleine, personenfreie Zahlen – Stufe des Stadtrechts, Zahl der Bewohner und
 * Zahl der Stempel. Keine Brezelzahl (sie hängt am Spielstil und lässt sich nicht vergleichen), keine Namen, keine Geräte.
 */

export interface VillageCard {
  /** Stufe des Stadtrechts (0 = Marktflecken). */
  rank: number;
  residents: number;
  stamps: number;
  /** Je gebackene Mutscheln insgesamt, über alle Durchläufe und Geräte (seit 22.12.2026, für die Rangfolge der Klasse). */
  produced?: number;
}

export function villageCard(state: BrezelbachState): VillageCard {
  return { rank: stageNow(state), residents: arrivedResidents(state).length, stamps: earnedAchievements(state).length, produced: Math.floor(totalEarned(state)) };
}

/** Wert für eine Rangfolge der Dörfer: Stempel und Bewohner zählen gleich, die Stufe vorweg. */
export const villageScore = (card: VillageCard): number => card.rank * 1000 + card.stamps + card.residents;

/** Rangfolge der Dörfer: absolute Zahl je gebackener Mutscheln (größer zuerst); ohne Zahl (ältere Karten) steht ein Dorf hinten, dort entscheidet `villageScore`. */
export const compareVillages = (a: VillageCard, b: VillageCard): number => (b.produced ?? -1) - (a.produced ?? -1) || villageScore(b) - villageScore(a);
