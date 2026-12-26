/**
 * Abspielen eines Laufs, ohne Oberfläche. Es rechnet mit demselben Kern wie `run`; die Lage der Waren
 * folgt allein aus dem Zustand (`warePosition`), es gibt keine zweite Bewegung in der Anzeige.
 */
import { advanceSite, TICKS_PER_MINUTE, warePosition, type Site } from '@brett-und-blatt/fabrik';
import { puzzleOf, WIDTH, type Goal } from './puzzles';
import { closeMinute, createRunSite, newTally, type Tally, type TinkerState } from './rules';

export interface Playback {
  site: Site;
  goals: readonly Goal[];
  /** Letzter Takt des Laufs. */
  end: number;
  /** Am Ziel angekommen bis zum Beginn der laufenden Minute, dazu die letzten Wagenladungen. */
  tally: Tally;
  /** Je abgeschlossener Minute die Menge je Ziel, wie `RunResult.minutes`. */
  minutes: number[][];
}

export function createPlayback(state: TinkerState): Playback {
  const { goals } = puzzleOf(state.puzzle);
  return {
    site: createRunSite(state),
    goals,
    end: (state.run?.minutes.length ?? 0) * TICKS_PER_MINUTE,
    tally: newTally(goals),
    minutes: [],
  };
}

/** Rechnet bis zum Takt `to`, höchstens bis zum Ende des Laufs. */
export function advancePlayback(p: Playback, to: number): void {
  const target = Math.min(p.end, Math.floor(to));
  while (p.site.tick < target) {
    const boundary = (p.minutes.length + 1) * TICKS_PER_MINUTE;
    advanceSite(p.site, Math.min(target, boundary));
    if (p.site.tick !== boundary) continue;
    p.minutes.push(closeMinute(p.site, p.goals, p.minutes.length + 1, p.tally));
  }
}

/** In der laufenden Minute je Ziel angekommen; nach dem Ende die letzte Minute. */
export function currentCounts(p: Playback): number[] {
  if (p.site.tick >= p.end && p.minutes.length > 0) return p.minutes[p.minutes.length - 1]!;
  return p.goals.map((goal, i) => (goal.wagon ? p.tally.loads[i]! : p.site.buildings.get(goal.target)!.total - p.tally.base[i]!));
}

export interface WareDot {
  ware: number;
  /** In Feldern ab der linken oberen Ecke, die Mitte des ersten Felds ist 0,5. */
  x: number;
  y: number;
}

/**
 * Alle Waren auf den Bahnen zur Zeit `time` (zwischen dem gerechneten Takt und dem nächsten).
 * `still` zeigt sie ohne Zwischenschritte auf ihrem Feld.
 */
export function wareDots(site: Site, time: number, still = false): WareDot[] {
  const dots: WareDot[] = [];
  const center = (lane: number): [number, number] => [((lane >> 1) % WIDTH) + 0.5, Math.floor((lane >> 1) / WIDTH) + 0.5];
  for (const strand of site.strands.values()) {
    for (let j = 0; j < strand.count; j++) {
      const at = warePosition(strand, j, time);
      const index = Math.floor(still ? Math.round(at) : at);
      const [x, y] = center(strand.lanes[index]!);
      const next = strand.lanes[index + 1];
      const part = still || next === undefined ? 0 : at - index;
      const [nx, ny] = next === undefined ? [x, y] : center(next);
      dots.push({ ware: strand.ware[(strand.head + j) % strand.lanes.length]!, x: x + (nx - x) * part, y: y + (ny - y) * part });
    }
  }
  return dots;
}
