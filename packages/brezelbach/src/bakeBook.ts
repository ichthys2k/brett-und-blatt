import { BUILDINGS, type BuildingId } from './buildings';
import { DAILY_CAP_SECONDS } from './reward';
import { buildingRate, dayKey, gamesOfDay, owned, production, secondsOn, totalClicks, totalEarned, eraEarned, type BrezelbachState } from './state';

/** Das Backbuch (#877): Zahlen zum Dorf und die heutige Tagesration, alles aus vorhandenen Zählern. */
export interface BakeBook {
  /** Heute gutgeschriebene Backzeit (Sekunden). */
  todaySeconds: number;
  capSeconds: number;
  full: boolean;
  /** Partien heute ohne Lernrunden. */
  gamesToday: number;
  /** Verschiedene Spiele heute ohne Lernrunden. */
  distinctToday: number;
  lessonsToday: number;
  totalEarned: number;
  eraEarned: number;
  clicks: number;
  buildings: number;
  rate: number;
  /** Nur Gebäude mit Stückzahl > 0, nach Ertrag absteigend; `share` ist der Anteil (0..1) an der Produktion ohne Zunfttag. */
  perBuilding: { id: BuildingId; count: number; rate: number; share: number }[];
}

export function bakeBook(state: BrezelbachState, now: number): BakeBook {
  const day = dayKey(now);
  const todaySeconds = secondsOn(state, day);
  const games = gamesOfDay(state, day);
  const play = Object.entries(games).filter(([id, n]) => id !== 'lernen' && n > 0);
  const rows = BUILDINGS.map((b) => ({ id: b.id, count: owned(state, b.id), rate: owned(state, b.id) * buildingRate(state, b.id) })).filter((r) => r.count > 0);
  const sum = rows.reduce((s, r) => s + r.rate, 0);
  return {
    todaySeconds,
    capSeconds: DAILY_CAP_SECONDS,
    full: todaySeconds >= DAILY_CAP_SECONDS,
    gamesToday: play.reduce((s, [, n]) => s + n, 0),
    distinctToday: play.length,
    lessonsToday: games.lernen ?? 0,
    totalEarned: totalEarned(state),
    eraEarned: eraEarned(state),
    clicks: totalClicks(state),
    buildings: rows.reduce((s, r) => s + r.count, 0),
    rate: production(state, now),
    perBuilding: rows.map((r) => ({ ...r, share: sum > 0 ? r.rate / sum : 0 })).sort((a, b) => b.rate - a.rate),
  };
}
