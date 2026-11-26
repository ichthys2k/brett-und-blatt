import { applyReward, createBrezelbach, formatDuration, formatPretzels, sanitizeBrezelbach, type Opponent, type Reward, type RewardInput } from '@brett-und-blatt/brezelbach';
import type { SeatConfig } from '@brett-und-blatt/engine';
import { BREZELBACH_KEY, notifyBrezelbach } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { strongestBot } from './partiebuch';
import { passBook } from './passes';
import type { RecordRow } from './passRecorder';

/*
 * Spielen bringt Backzeit (#825, Plan `docs/spiele/brezelbach.md` Abschnitt 5): Für jede Zeile, die der Rekorder
 * aufzeichnet, schreibt Brezelbach dem Dorf des jeweiligen Passes Backzeit gut – ohne Arbeit in den Spielen.
 * Hot-Seat: jeder beteiligte Pass bekommt seine eigene Gutschrift; online nur der eigene Platz.
 */

/** Gegner der Partie für die Belohnung: online und im Turnier Menschen, sonst der stärkste Bot, ohne Bots `none`. */
export function opponentFor(row: RecordRow, seats: readonly Pick<SeatConfig, 'kind' | 'level'>[]): Opponent {
  if (row.game.mode === 'online' || row.game.mode === 'tournament') return 'online';
  return strongestBot(seats) ?? 'none';
}

/** Eingabe für `applyReward` aus einer Zeile des Rekorders. Rein. */
export function rewardInputFor(row: RecordRow, seats: readonly Pick<SeatConfig, 'kind' | 'level'>[]): RewardInput {
  return { sessionId: row.game.id, gameId: row.game.gameId, outcome: row.game.outcome, durationMs: row.game.durationMs, opponent: opponentFor(row, seats) };
}

/** Band in der Siegerehrung; `null`, wenn es nichts zu sagen gibt. */
export function bakeNoteFor(reward: Reward | null): string | null {
  if (!reward || reward.duplicate) return null;
  if (reward.seconds <= 0) return reward.capped ? 'Die Öfen in Brezelbach sind für heute voll – morgen geht’s weiter.' : null;
  const text = `+${formatDuration(reward.seconds)} Backzeit = ${formatPretzels(reward.pretzels)} 🥨`;
  return reward.capped ? `${text} – damit sind die Öfen für heute voll.` : text;
}

/**
 * Schreibt allen Zeilen ihre Backzeit gut (je Pass, nie doppelt) und gibt die Gutschrift des aktiven Passes zurück.
 * Gäste bekommen nichts (wie im Rekorder).
 */
export function creditBrezelbach(rows: readonly RecordRow[], seats: readonly SeatConfig[], now: number): Reward | null {
  if (rows.length === 0) return null;
  const device = deviceCounterId();
  const activeId = passBook.activeId();
  const guestId = passBook.activeIsGuest() ? activeId : undefined;
  let mine: Reward | null = null;
  for (const row of rows) {
    if (guestId !== undefined && (row.passId === null || row.passId === guestId)) continue;
    const input = rewardInputFor(row, seats);
    passBook.updateStored(row.passId, BREZELBACH_KEY, (raw) => {
      let state = createBrezelbach();
      try {
        state = sanitizeBrezelbach(raw ? JSON.parse(raw) : null);
      } catch {
        // kaputter Stand: neu anfangen
      }
      const { state: next, reward } = applyReward(state, device, input, now);
      if (row.passId === null || row.passId === activeId) mine = reward;
      return JSON.stringify(next);
    });
  }
  notifyBrezelbach();
  return mine;
}
