/**
 * Rückblick (#2381): Welche Legung hätte dem Platz am meisten zusätzlich gebracht? Nachgerechnet aus Startwert und
 * Zugliste, je eigenem Zug nur mit dem Brett und dem Bänkchen von damals – nichts, was der Platz nicht wissen konnte.
 * Gesucht wird wie beim Computer mit allen Wörtern der Liste; eigener Lernstoff bleibt außen vor.
 */
import type { Actor, Options, SeatId } from '@brett-und-blatt/engine';
import { BOARD_SIZE } from './board';
import type { Tile } from './letters';
import { generatePlays } from './movegen';
import { applyMove, checkPlay, setup, type ScrabbleMove, type ScrabbleState } from './rules';

/** So lange darf die Suche höchstens dauern; danach zählen nur die bis dahin geprüften Züge. */
export const HINDSIGHT_BUDGET_MS = 4000;

interface Missed {
  turn: number;
  /** Felder des Hauptworts, der Reihe nach. */
  cells: number[];
  word: string;
  best: number;
  actual: number;
}

export function hindsight(
  game: { seats: number; options: Options; seed: string; log: { actor: Actor; move: unknown }[] },
  seat: SeatId,
  now: () => number,
): string | null {
  // Erst die eigenen Züge sammeln, dann suchen: So kostet das Nachspielen nichts vom Zeitbudget.
  const turns: { before: ScrabbleState; actual: number }[] = [];
  let state = setup(game.seats, game.options, game.seed);
  let open: ScrabbleState | null = null;
  for (const { actor, move } of game.log) {
    const next = applyMove(state, actor, move as ScrabbleMove).state;
    if (actor === seat && (move as ScrabbleMove).type !== 'vote') open = state;
    // Ein vorgeschlagenes Wort zählt erst nach der Abstimmung.
    if (open && !next.proposal) {
      turns.push({ before: open, actual: next.scores[seat]! - open.scores[seat]! });
      open = null;
    }
    state = next;
  }

  const deadline = now() + HINDSIGHT_BUDGET_MS;
  let missed: Missed | null = null;
  for (const [index, { before, actual }] of turns.entries()) {
    if (now() > deadline) break;
    const rack = before.racks[seat]!.filter((t): t is Tile => t !== null);
    for (const tiles of generatePlays(before.board, rack)) {
      const check = checkPlay(before.board, tiles, before.bingoBonus);
      if (!check.ok || check.score - actual <= (missed ? missed.best - missed.actual : 0)) continue;
      missed = { turn: index + 1, cells: check.words[0]!.cells, word: check.words[0]!.word, best: check.score, actual };
    }
  }
  return missed ? describe(missed) : null;
}

function describe({ turn, cells, word, best, actual }: Missed): string {
  const [first, second] = cells as [number, number];
  const field = `${String.fromCharCode(65 + (first % BOARD_SIZE))}${Math.floor(first / BOARD_SIZE) + 1}`;
  const direction = second - first === 1 ? 'waagerecht' : 'senkrecht';
  return `Dein bester Zug wäre „${word}“ gewesen (${direction} ab ${field}): ${best} statt ${actual} Punkte, in deinem ${turn}. Zug.`;
}
