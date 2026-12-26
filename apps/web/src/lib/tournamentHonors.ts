import type { TournamentView } from '@brett-und-blatt/online';
import type { MessageKey } from '../i18n';
import { disciplineOfStage } from './tournamentText';

/*
 * Siegerehrung eines Turniers: Wer nicht auf dem Treppchen steht, bekommt eine eigene Auszeichnung. Alles wird nur
 * aus der Sicht gerechnet (gespielte Partien und Tischrunden); kampflose Ergebnisse und Freilose zählen nicht.
 * Die Begründungen sind reine Tatsachen, keine Superlative.
 */

export interface HonorStats {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** Längste Folge von Siegen. */
  streak: number;
  games: number;
  opponents: number;
}

export interface Honor {
  player: string;
  /** Schlüssel für Titel (`tournament.honor.<id>`). */
  award: string;
  /** Begründung als Textschlüssel mit Werten. */
  reason: { key: MessageKey; params?: Record<string, string | number> };
}

export interface HonorResult {
  /** Plätze 1 bis 3, wie die Turnierleitung sie ermittelt hat. */
  podium: string[];
  /** Alle übrigen, in der Reihenfolge der Ehrung (hinten in der Rangliste zuerst). */
  others: Honor[];
  stats: Map<string, HonorStats>;
}

interface Entry {
  /** Ergebnis aus eigener Sicht: 1 Sieg, 0 Remis, -1 Niederlage. */
  result: 1 | 0 | -1;
  opponents: string[];
  game: string | null;
  at: number;
  order: number;
}

/** Gespielte Partien je Teilnehmer, zeitlich geordnet. */
function entriesOf(view: TournamentView): Map<string, Entry[]> {
  const entries = new Map<string, Entry[]>();
  let order = 0;
  const add = (player: string, entry: Entry) => entries.set(player, [...(entries.get(player) ?? []), entry]);
  for (const m of view.matches) {
    const o = m.outcome;
    // Von der Leitung eingetragene Sieger zählen, Fristabläufe und Freilose nicht.
    if (!o || o.bye || (o.walkover && !(o.byLeader && (o.winner !== null || o.draw)))) continue;
    const [a, b] = m.slots.map((s) => s.player);
    if (!a || !b) continue;
    const game = m.gameId ?? disciplineOfStage(view, m.stage);
    const at = m.finishedAt ?? 0;
    order++;
    [a, b].forEach((player, side) => add(player, { result: o.winner === null ? (o.draw ? 0 : -1) : o.winner === side ? 1 : -1, opponents: [side === 0 ? b : a], game, at, order }));
  }
  for (const table of view.tableGames) {
    if (!table.places || (table.walkover && !table.byLeader)) continue;
    order++;
    const best = Math.min(...table.places);
    const shared = table.places.filter((p) => p === best).length > 1;
    table.seats.forEach((player, seat) =>
      add(player, { result: table.places![seat] !== best ? -1 : shared ? 0 : 1, opponents: table.seats.filter((id) => id !== player), game: null, at: table.finishedAt ?? 0, order }),
    );
  }
  for (const list of entries.values()) list.sort((a, b) => a.at - b.at || a.order - b.order);
  return entries;
}

function statsOf(entries: Entry[]): HonorStats {
  let streak = 0;
  let run = 0;
  for (const e of entries) {
    run = e.result === 1 ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  return {
    played: entries.length,
    wins: entries.filter((e) => e.result === 1).length,
    draws: entries.filter((e) => e.result === 0).length,
    losses: entries.filter((e) => e.result === -1).length,
    streak,
    games: new Set(entries.flatMap((e) => (e.game ? [e.game] : []))).size,
    opponents: new Set(entries.flatMap((e) => e.opponents)).size,
  };
}

/** Auszeichnungen ohne Bezug auf besondere Ergebnisse; reichen für große Runden, danach beginnen sie von vorn. */
export const FALLBACK_AWARDS = ['guest', 'friend', 'round', 'star', 'lucky', 'thumbs', 'company', 'heart', 'spark', 'anchor', 'sunshine', 'clover', 'compass', 'lantern', 'feather', 'chestnut'] as const;

export function tournamentHonors(view: TournamentView): HonorResult {
  const people = view.players.filter((p) => !p.pair && !p.pending);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const entries = entriesOf(view);
  const stats = new Map(people.map((p) => [p.id, statsOf(entries.get(p.id) ?? [])]));
  // Zufallspartner: Die Partien laufen unter Teams einer Runde, die Zahlen je Person stehen nur in der Tabelle.
  if (view.settings.format === 'dyp') {
    for (const row of view.table) {
      const s = stats.get(row.player);
      if (s) Object.assign(s, { played: row.played, wins: row.wins, draws: row.draws, losses: row.losses });
    }
  }
  const podium = view.podium.filter((id) => byId.has(id));
  const rank = new Map(view.ranking.map((id, i) => [id, i]));
  // Von hinten nach vorn; wer nicht in der Rangliste steht, kommt zuerst.
  const rest = people.map((p) => p.id).filter((id) => !podium.includes(id)).sort((a, b) => (rank.get(b) ?? people.length) - (rank.get(a) ?? people.length));

  const everything = [...entries.values()].flat();
  const firstOrder = [...everything].sort((a, b) => a.at - b.at || a.order - b.order)[0]?.order;
  const lastOrder = [...everything].sort((a, b) => b.at - a.at || b.order - a.order)[0]?.order;
  const name = (id: string) => byId.get(id)?.name ?? '';
  const count = (key: string, n: number): Honor['reason'] => ({ key: `tournament.honor.${key}.${n === 1 ? 'one' : 'many'}` as MessageKey, params: { n } });

  /** Je Auszeichnung: Stärke (0 = trifft nicht zu) und Begründung. Reihenfolge = Vergabereihenfolge. */
  const awards: [string, (id: string, s: HonorStats) => number, (id: string, s: HonorStats) => Honor['reason']][] = [
    ['marathon', (_, s) => (s.played >= 2 ? s.played : 0), (_, s) => count('played', s.played)],
    ['streak', (_, s) => (s.streak >= 2 ? s.streak : 0), (_, s) => count('streak', s.streak)],
    ['variety', (_, s) => (s.games >= 2 ? s.games : 0), (_, s) => count('games', s.games)],
    [
      'giant',
      (id) => (entries.get(id)?.some((e) => e.result === 1 && podium.includes(e.opponents[0]!)) ? 1 : 0),
      (id) => ({ key: 'tournament.honor.beat', params: { name: name(entries.get(id)!.find((e) => e.result === 1 && podium.includes(e.opponents[0]!))!.opponents[0]!) } }),
    ],
    ['unbeaten', (_, s) => (s.played >= 1 && s.losses === 0 ? s.played : 0), (_, s) => count('unbeaten', s.played)],
    [
      'comeback',
      (id) => (entries.get(id)?.[0]?.result === -1 && entries.get(id)!.some((e) => e.result === 1) ? 1 : 0),
      () => ({ key: 'tournament.honor.comebackReason' }),
    ],
    ['peace', (_, s) => s.draws, (_, s) => count('draws', s.draws)],
    ['social', (_, s) => (s.opponents >= 2 ? s.opponents : 0), (_, s) => count('opponents', s.opponents)],
    ['opener', (id) => (entries.get(id)?.some((e) => e.order === firstOrder) ? 1 : 0), () => ({ key: 'tournament.honor.openerReason' })],
    ['closer', (id) => (entries.get(id)?.some((e) => e.order === lastOrder) ? 1 : 0), () => ({ key: 'tournament.honor.closerReason' })],
    ['fighter', (_, s) => (s.played >= 2 && s.losses > 0 ? s.losses : 0), (_, s) => count('again', s.played)],
    ['winner', (_, s) => s.wins, (_, s) => count('wins', s.wins)],
    ['brave', (_, s) => s.played, (_, s) => count('played', s.played)],
  ];

  const given = new Map<string, Honor>();
  for (const [award, strength, reason] of awards) {
    let best: string | null = null;
    let top = 0;
    // Gleich starke: Wer in der Rangliste weiter hinten steht (in `rest` zuerst), bekommt sie.
    for (const id of rest) {
      if (given.has(id)) continue;
      const value = strength(id, stats.get(id)!);
      if (value > top) [best, top] = [id, value];
    }
    if (best) given.set(best, { player: best, award, reason: reason(best, stats.get(best)!) });
  }
  let next = 0;
  for (const id of rest) {
    if (given.has(id)) continue;
    const played = stats.get(id)!.played;
    given.set(id, { player: id, award: FALLBACK_AWARDS[next++ % FALLBACK_AWARDS.length]!, reason: played > 0 ? count('played', played) : { key: 'tournament.honor.none' } });
  }
  return { podium, others: rest.map((id) => given.get(id)!), stats };
}
