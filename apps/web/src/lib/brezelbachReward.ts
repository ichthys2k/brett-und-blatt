import { GUILDS, applyReward, claimHerald, createBrezelbach, dayKey, formatDuration, formatPretzels, sanitizeBrezelbach, startGuildDay, type GuildId, type HeraldReward, type Opponent, type Reward, type RewardInput } from '@brett-und-blatt/brezelbach';
import { guildForGame } from './brezelbachGuilds';
import { addClassContribution, brezelbachAllowed } from './classFlags';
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

/** Gutschrift einer Partie samt Zunfttag (#834). */
export type BakeResult = Reward & { guild?: GuildId; herald?: HeraldReward };

/** Band in der Siegerehrung; `null`, wenn es nichts zu sagen gibt. */
export function bakeNoteFor(reward: BakeResult | null): string | null {
  if (!reward || reward.duplicate) return null;
  if (reward.seconds <= 0) return reward.capped ? 'Die Öfen in Brezelbach sind für heute voll – morgen geht’s weiter.' : null;
  const text = `+${formatDuration(reward.seconds)} Backzeit = ${formatPretzels(reward.pretzels)} 🥨`;
  const guild = reward.guild ? GUILDS.find((g) => g.id === reward.guild) : undefined;
  const withGuild = guild ? `${text} · Zunfttag der ${guild.name}` : text;
  const withHerald = reward.herald && reward.herald.pretzels > 0 ? `${withGuild} · Auftrag des Ausrufers erfüllt: +${formatPretzels(reward.herald.pretzels)} 🥨 Festbrezeln` : withGuild;
  return reward.capped ? `${withHerald} – damit sind die Öfen für heute voll.` : withHerald;
}

/**
 * Schreibt allen Zeilen ihre Backzeit gut (je Pass, nie doppelt) und gibt die Gutschrift des aktiven Passes zurück.
 * Gäste bekommen nichts (wie im Rekorder).
 */
export function creditBrezelbach(rows: readonly RecordRow[], seats: readonly SeatConfig[], now: number): BakeResult | null {
  // Hat die Leitung einer Klasse Brezelbach abgeschaltet (#856), gibt es keine Backzeit.
  if (rows.length === 0 || !brezelbachAllowed()) return null;
  const device = deviceCounterId();
  const activeId = passBook.activeId();
  const guestId = passBook.activeIsGuest() ? activeId : undefined;
  let mine: BakeResult | null = null;
  for (const row of rows) {
    if (guestId !== undefined && (row.passId === null || row.passId === guestId)) continue;
    const result = creditInput(row.passId, rewardInputFor(row, seats), device, activeId, now);
    if (result) mine = result;
  }
  giveToClasses(mine);
  notifyBrezelbach();
  return mine;
}

/** Eine Lernrunde (#845) zählt ab so vielen gewussten Karten (nicht „Nochmal“). */
export const LEARN_MIN_KNOWN = 5;

/** Kennung des Spiels für Lernrunden im Tagesbuch und bei den Zünften (Kloster, `GUILD_BY_GAME`). */
export const LEARN_GAME_ID = 'lernen';

/**
 * Schreibt dem aktiven Pass die Backzeit einer Lernrunde gut (#845): wie eine kurze Partie, Zunft Kloster, gleiche
 * Tagesration. `roundId` gibt es nur einmal; Gäste bekommen nichts; unter `LEARN_MIN_KNOWN` gewussten Karten nichts.
 */
export function creditLearningRound(roundId: string, known: number, durationMs: number, now = Date.now()): BakeResult | null {
  if (known < LEARN_MIN_KNOWN || passBook.activeIsGuest() || !brezelbachAllowed()) return null;
  const input: RewardInput = { sessionId: `lernen:${roundId}`, gameId: LEARN_GAME_ID, outcome: 'win', durationMs, opponent: 'none' };
  const result = creditInput(passBook.activeId(), input, deviceCounterId(), passBook.activeId(), now);
  giveToClasses(result);
  notifyBrezelbach();
  return result;
}

/** Die Backzeit des aktiven Passes kommt dem Klassenziel seiner Klassen zugute (#857): nur die Sekunden, nichts sonst. */
function giveToClasses(result: BakeResult | null): void {
  if (!result || result.duplicate) return;
  addClassContribution(result.seconds + (result.herald?.seconds ?? 0));
}

/** Gutschrift im Speicher eines Passes (`passId`); gibt sie zurück, wenn es der aktive Pass ist. */
function creditInput(passId: string | null, input: RewardInput, device: string, activeId: string | null, now: number): BakeResult | null {
  let mine: BakeResult | null = null;
  passBook.updateStored(passId, BREZELBACH_KEY, (raw) => {
    let state = createBrezelbach();
    try {
      state = sanitizeBrezelbach(raw ? JSON.parse(raw) : null);
    } catch {
      // kaputter Stand: neu anfangen
    }
    let { state: next, reward } = applyReward(state, device, input, now) as { state: typeof state; reward: BakeResult };
    // Zunfttag (#834): nur wenn die Partie Backzeit gebracht hat (nicht nach der Tagesration, nicht doppelt).
    if (!reward.duplicate && reward.seconds > 0) {
      const guild = guildForGame(input.gameId);
      next = startGuildDay(next, device, guild, now);
      reward = { ...reward, guild };
    }
    // Tagesauftrag des Ausrufers (#844): erfüllt er sich mit dieser Partie, gibt es einmal die Festbrezeln.
    if (!reward.duplicate) {
      const claimed = claimHerald(next, device, now, dayKey(now), guildForGame);
      next = claimed.state;
      if (claimed.reward) reward = { ...reward, herald: claimed.reward };
    }
    if (passId === null || passId === activeId) mine = reward;
    return JSON.stringify(next);
  });
  return mine;
}
