import { earnedAchievements, recordBookStamps, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { loadBook } from './chronikStore';
import { TROPHIES_KEY } from './passRecorder';
import { sanitizeTrophies } from './pokale';
import { games } from './registry';
import { stampCount } from './stamps';

/*
 * Das Stempelbuch der Backstube (#939): Jeder Stempel des aktiven Passes ist ein Strich – die Stempel je Spiel, die Pokale
 * und die Stempel aus Brezelbach. Der Stand kennt den Pass nicht; hier wird gezählt und der Zähler (nur wachsend) eingetragen.
 */

function trophyCount(): number {
  try {
    return sanitizeTrophies(JSON.parse(window.localStorage.getItem(TROPHIES_KEY) ?? 'null')).length;
  } catch {
    return 0;
  }
}

/** Striche im Stempelbuch des aktiven Passes (ohne den Zähler im Stand). */
export function strokesOf(state: BrezelbachState): number {
  const gameStamps = stampCount(loadBook(), games.map((game) => game.id));
  return gameStamps + trophyCount() + earnedAchievements(state).length;
}

/** Trägt die Striche in den Stand ein, wenn sie mehr geworden sind. */
export function withStrokes(state: BrezelbachState, device: string): BrezelbachState {
  return recordBookStamps(state, device, strokesOf(state));
}
