/**
 * Rundenende im Fenster über dem Tisch und in der Leiste: Ergebnis mit Plätzen und Punkten, Aufgabe und
 * Zeitablauf beim Namen, Stand der Rundenserie (#2358) und „Wie geht es weiter?“ (Abstimmung `afterGame`
 * wie `AfterGameBar` der Web-App). Reine Rechnung ohne three.js, Test `tests/xr-rundenende.test.ts`.
 */
import type { Result } from '@brett-und-blatt/engine';
import { AFTER_RANDOM, type AfterGameInfo, type ClientMessage, type GameMessage, type RoomMessage } from '@brett-und-blatt/online';
import type { PanelBlock, PanelBtn } from './panel-extra';
import { innerView, seatScore } from './seat-scores';

type Send = (message: ClientMessage) => void;

export interface RankedSeat {
  seat: number;
  /** `null`, wenn sich außer den Siegern keine Reihenfolge ergibt. */
  place: number | null;
  score: number | null;
}

/**
 * Wie die Siegerehrung der Web-App: Sieger zuerst (teilen sich Platz 1), dahinter die übrigen nach
 * Punkten in der Richtung, in der die Sieger vorn liegen.
 */
export function rankSeats(result: Result, scores: readonly (number | null)[]): RankedSeat[] {
  const winners = new Set(result.kind === 'win' ? result.winners : []);
  const seats = scores.map((score, seat) => ({ seat, score }));
  const top = seats.filter((s) => winners.has(s.seat));
  const rest = seats.filter((s) => !winners.has(s.seat));
  let direction = 0;
  if (scores.every((s) => s !== null) && top.length > 0 && rest.length > 0) {
    const best = top.map((s) => s.score!);
    const others = rest.map((s) => s.score!);
    if (Math.min(...best) >= Math.max(...others)) direction = -1;
    else if (Math.max(...best) <= Math.min(...others)) direction = 1;
  }
  if (direction === 0) return [...top.map((s) => ({ ...s, place: 1 })), ...rest.map((s) => ({ ...s, place: null }))];
  const sorted = [...rest].sort((a, b) => direction * (a.score! - b.score!));
  const ranked: RankedSeat[] = top.map((s) => ({ ...s, place: 1 }));
  sorted.forEach((s, i) => {
    const prev = ranked[ranked.length - 1];
    const tied = i > 0 && prev!.score === s.score;
    ranked.push({ ...s, place: tied ? prev!.place : top.length + i + 1 });
  });
  return ranked;
}

const seatName = (game: GameMessage, seat: number): string => game.seats[seat]?.name ?? `Platz ${seat + 1}`;

const MEDALS = ['🥇', '🥈', '🥉'];
/** So viele Zeilen der Rangliste passen ins Fenster. */
export const RANK_ROWS = 8;

export function headline(game: GameMessage, result: Result): string {
  if (result.kind === 'draw') return 'Unentschieden';
  if (result.kind === 'loss') return 'Niemand gewinnt';
  if (game.yourSeat !== null && result.winners.includes(game.yourSeat)) return 'Gewonnen! 🎉';
  return `Es gewinnt ${result.winners.map((w) => seatName(game, w)).join(' und ')}`;
}

/** Aufgabe und Zeitablauf beim Namen. */
export function reasonLine(game: GameMessage): string | null {
  if (game.forfeit) return game.forfeit.reason === 'time' ? `⏱ Zeit abgelaufen: ${seatName(game, game.forfeit.seat)}` : `🏳 ${seatName(game, game.forfeit.seat)} hat aufgegeben`;
  return game.result?.reason === 'time' ? '⏱ Die Zeit ist abgelaufen' : null;
}

export function rankingLines(game: GameMessage): string[] {
  const result = game.result;
  if (!result) return [];
  const view = innerView(game.view);
  const scores = game.seats.map((_, seat) => seatScore(game.gameId, view, seat, game.seats.length));
  const ranked = rankSeats(result, scores);
  // Ohne Punkte und ohne Sieger sagt eine Liste nichts.
  if (ranked.every((r) => r.score === null && r.place === null)) return [];
  const line = (r: RankedSeat) => {
    const mark = r.place === null ? '•' : (MEDALS[r.place - 1] ?? `${r.place}.`);
    const you = r.seat === game.yourSeat ? ' (du)' : '';
    return `${mark} ${seatName(game, r.seat)}${you}${r.score === null ? '' : ` · ${r.score} P.`}`;
  };
  if (ranked.length <= RANK_ROWS) return ranked.map(line);
  const shown = ranked.slice(0, RANK_ROWS - 1);
  const me = ranked.find((r) => r.seat === game.yourSeat);
  if (me && !shown.includes(me)) shown[shown.length - 1] = me;
  return [...shown.map(line), `… und ${ranked.length - shown.length} weitere`];
}

/** Stand der Rundenserie, während der Partie und danach. */
export function seriesLines(game: GameMessage): string[] {
  const tally = game.tally;
  if (!tally) return [];
  const stand = tally.wins.map((wins, seat) => `${seatName(game, seat)} ${wins}`).join(' · ');
  const lines = [`🔁 Runde ${tally.round} von ${tally.rounds} · ${stand}`];
  if (tally.done) {
    lines.push(tally.champions.length === 0 ? 'Serie zu Ende: niemand hat eine Runde gewonnen.' : `👑 ${tally.champions.length === 1 ? 'Gesamtsieg' : 'Gemeinsamer Gesamtsieg'}: ${tally.champions.map((s) => seatName(game, s)).join(' & ')}`);
  }
  return lines;
}

/** Die Abstimmung samt Zeitpunkt (Ortszeit), an dem sie endet. */
export interface AfterState {
  info: AfterGameInfo;
  endsAt: number;
}

export interface RoundEndContext {
  room: RoomMessage;
  game: GameMessage;
  you: string | null;
  after: AfterState | null;
  now: number;
  send: Send;
  /** Spielregal aufschlagen, um ein anderes Spiel vorzuschlagen oder (allein) direkt zu wählen. */
  onChooseGame: () => void;
  gameName: (id: string) => string;
}

export function roundEndBlock({ room, game, you, after, now, send, onChooseGame, gameName }: RoundEndContext): PanelBlock {
  const result = game.result!;
  const host = room.hostId === you;
  const lines = [headline(game, result)];
  const reason = reasonLine(game);
  if (reason) lines.push(reason);
  lines.push(...rankingLines(game), ...seriesLines(game));
  const rows: PanelBtn[][] = [];
  const again = game.tally && !game.tally.done ? `▶ Nächste Runde (${game.tally.round + 1}/${game.tally.rounds})` : '🔁 Nochmal';
  const info = after?.info ?? null;
  if (info) {
    // Mehrere Menschen am Tisch: die Mehrheit entscheidet, bei Gleichstand „Nochmal“.
    const left = Math.max(0, Math.ceil((after!.endsAt - now) / 1000));
    lines.push(`Wie geht es weiter? ${info.voted}/${info.voters} haben abgestimmt · noch ${left} s`);
    if (info.canVote) {
      const choice = info.you?.choice;
      rows.push([
        { label: `${again} (${info.again})`, press: () => send({ type: 'afterVote', choice: 'again' }), active: choice === 'again' },
        { label: `🎲 Anderes Spiel (${info.other})`, press: () => send({ type: 'afterVote', choice: 'other' }), active: choice === 'other' },
      ]);
      if (choice === 'other') {
        for (const c of info.candidates) {
          const name = c.gameId === AFTER_RANDOM ? '🎲 Zufälliges Spiel' : gameName(c.gameId);
          rows.push([{ label: `${name} (${c.votes})`, press: () => send({ type: 'afterPick', gameId: c.gameId }), active: info.you?.pick === c.gameId }]);
        }
        rows.push([{ label: '➕ Spiel vorschlagen', press: onChooseGame }]);
      }
    }
  } else if (host) {
    // Allein mit Bots gibt es keine Abstimmung; die Leitung entscheidet.
    rows.push([
      { label: again, press: () => send({ type: 'start', rotate: true }), active: true },
      {
        label: '🎲 Anderes Spiel',
        press: () => {
          send({ type: 'toLobby' });
          onChooseGame();
        },
      },
    ]);
  } else if (game.yourSeat !== null) lines.push('Die Tischleitung entscheidet, wie es weitergeht.');
  if (host) rows.push([{ label: '↩ Zur Lobby', press: () => send({ type: 'toLobby' }) }]);
  return { lines, rows };
}
