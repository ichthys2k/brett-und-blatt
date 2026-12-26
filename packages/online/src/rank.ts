/*
 * Rangliste der Tafelrunde: reine Rechnung für Gerät, Freundes-Zettel, Klasse und öffentliche Liste.
 * Punkte je Partie = Plätze am Tisch − eigener Platz + 1: Wer Letzter wird, bekommt 1 Punkt, jeder Platz weiter vorn einen
 * mehr (Sieg zu acht: 8). So zählt auch ein dritter Platz, und eine große Runde bringt mehr als ein Duell.
 */

export const RANK_MAX_PLACE = 8;

export interface RankStats {
  games: number;
  wins: number;
  points: number;
  /** Wie oft Platz 1 bis 8 (Index 0 = Platz 1). */
  places: number[];
}

export const emptyRank = (): RankStats => ({ games: 0, wins: 0, points: 0, places: Array<number>(RANK_MAX_PLACE).fill(0) });

export const rankPoints = (place: number, players: number): number => Math.max(1, Math.min(RANK_MAX_PLACE, players) - place + 1);

const validPlace = (place: unknown, players: number): place is number => typeof place === 'number' && Number.isInteger(place) && place >= 1 && place <= Math.min(players, RANK_MAX_PLACE);

export function addRank(stats: RankStats, place: number, players: number): RankStats {
  if (!validPlace(place, players)) return stats;
  const places = stats.places.slice();
  places[place - 1] = (places[place - 1] ?? 0) + 1;
  return { games: stats.games + 1, wins: stats.wins + (place === 1 ? 1 : 0), points: stats.points + rankPoints(place, players), places };
}

const natural = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(Math.floor(value), 1_000_000) : 0);

/** Macht aus fremden Daten gültige Zahlen (Zettel eines Freundes, Pass, Server). */
export function sanitizeRank(value: unknown): RankStats {
  const v = (value ?? {}) as Partial<Record<keyof RankStats, unknown>>;
  const places = emptyRank().places.map((_, i) => natural(Array.isArray(v.places) ? v.places[i] : 0));
  const games = natural(v.games);
  return { games, wins: Math.min(natural(v.wins), games), points: Math.min(natural(v.points), games * RANK_MAX_PLACE), places };
}

/** Summe zweier Stände (verschiedene Geräte, Bot- und Menschenpartien). */
export function sumRank(a: RankStats, b: RankStats): RankStats {
  return { games: a.games + b.games, wins: a.wins + b.wins, points: a.points + b.points, places: a.places.map((n, i) => n + (b.places[i] ?? 0)) };
}

/** Derselbe Zähler auf zwei Geräten: je Zahl der größere Wert (Zähler wachsen nur). */
export function maxRank(a: RankStats, b: RankStats): RankStats {
  return { games: Math.max(a.games, b.games), wins: Math.max(a.wins, b.wins), points: Math.max(a.points, b.points), places: a.places.map((n, i) => Math.max(n, b.places[i] ?? 0)) };
}

/** Reihenfolge: Punkte, dann Siege, dann weniger Partien (besserer Schnitt), dann Name. */
export function sortRanking<T extends { name: string; stats: RankStats }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.stats.points - a.stats.points || b.stats.wins - a.stats.wins || a.stats.games - b.stats.games || a.name.localeCompare(b.name, 'de'));
}

// ---------------------------------------------------------------- vom Spielraum bestätigte Ergebnisse

/** Ein beendeter Wettkampf, wie ihn der Spielraum selbst kennt. Die Kennungen verlassen den Server nie. */
export interface RankReport {
  id: string;
  /** Plätze am Tisch, Menschen und Bots. */
  players: number;
  seats: { token: string; name: string; place: number }[];
}

/** Bereits gewertete Partien, damit niemand dieselbe zweimal meldet. */
export const RANK_SEEN_MAX = 500;
export interface RankBoardState {
  seen: string[];
  entries: Record<string, { stats: RankStats; name?: string; at: number }>;
}
export const emptyRankBoard = (): RankBoardState => ({ seen: [], entries: {} });

/** Klassen: nur Partien, in denen mindestens zwei Mitglieder saßen; gewertet werden genau die Mitglieder. */
export function recordClassRank(board: RankBoardState, report: RankReport, isMember: (token: string) => boolean, now: number): boolean {
  if (board.seen.includes(report.id)) return false;
  const seats = report.seats.filter((seat) => isMember(seat.token));
  if (new Set(seats.map((seat) => seat.token)).size < 2) return false;
  board.seen = [report.id, ...board.seen].slice(0, RANK_SEEN_MAX);
  const done = new Set<string>();
  for (const seat of seats) {
    if (done.has(seat.token)) continue;
    done.add(seat.token);
    board.entries[seat.token] = { stats: addRank(board.entries[seat.token]?.stats ?? emptyRank(), seat.place, report.players), at: now };
  }
  return true;
}

/** Öffentliche Liste: höchstens so viele Einträge; unbenutzte verfallen nach einem Jahr. */
export const PUBLIC_RANK_MAX = 500;
export const PUBLIC_RANK_TOP = 50;
export const PUBLIC_RANK_TTL_MS = 365 * 86_400_000;

export interface PublicRankState {
  entries: Record<string, { name: string; stats: RankStats; at: number; seen: string[] }>;
}

/** Entfernt Einträge, deren letzte Meldung ein Jahr zurückliegt; `true`, wenn etwas wegfiel. */
export function prunePublicRank(state: PublicRankState, now: number): boolean {
  let changed = false;
  for (const [id, entry] of Object.entries(state.entries)) {
    if (now < entry.at + PUBLIC_RANK_TTL_MS) continue;
    delete state.entries[id];
    changed = true;
  }
  return changed;
}

/** Wann der nächste Eintrag verfällt (für den Wecker), oder `null`. */
export function nextPublicRankExpiry(state: PublicRankState): number | null {
  const times = Object.values(state.entries).map((e) => e.at + PUBLIC_RANK_TTL_MS);
  return times.length ? Math.min(...times) : null;
}

/** Öffentliche Liste: nur wer selbst meldet (und damit zugestimmt hat), nur Partien mit mindestens zwei Menschen. `key`: Prüfwert der Kennung. */
export function recordPublicRank(state: PublicRankState, key: string, report: RankReport, token: string, now: number): boolean {
  const seat = report.seats.find((s) => s.token === token);
  if (!seat || new Set(report.seats.map((s) => s.token)).size < 2) return false;
  prunePublicRank(state, now);
  const before = state.entries[key];
  if (before?.seen.includes(report.id)) return false;
  if (!before && Object.keys(state.entries).length >= PUBLIC_RANK_MAX) {
    const oldest = Object.entries(state.entries).sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) delete state.entries[oldest[0]];
  }
  state.entries[key] = { name: seat.name, stats: addRank(before?.stats ?? emptyRank(), seat.place, report.players), at: now, seen: [report.id, ...(before?.seen ?? [])].slice(0, 20) };
  return true;
}

export function publicRankView(state: PublicRankState, key: string | null, now: number): { name: string; stats: RankStats; mine: boolean }[] {
  const rows = Object.entries(state.entries).filter(([, e]) => now < e.at + PUBLIC_RANK_TTL_MS).map(([id, e]) => ({ name: e.name, stats: e.stats, mine: id === key }));
  return sortRanking(rows).slice(0, PUBLIC_RANK_TOP);
}
