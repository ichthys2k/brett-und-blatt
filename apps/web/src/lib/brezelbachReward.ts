import { currentSeasonEvent } from './seasonEvent';
import { FESTIVALS, FEST_GUILDS, GUILDS, activeFests, bornOf, awardBirthdayWishes, hasFestItem, processResearch, festGame, type FestFind, applyReward, claimHerald, createBrezelbach, dayKey, formatDuration, formatPretzels, sanitizeBrezelbach, startGuildDay, type GuildId, type HeraldReward, type Opponent, type Reward, type RewardInput, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { guildForGame } from './brezelbachGuilds';
import { announceReward } from './rewardFx';
import { addClassContribution, addClassMaibaumSign, brezelbachAllowed } from './classFlags';
import { earnWater } from '@brett-und-blatt/hof';
import { updateHof } from './hofStore';
import type { SeatConfig } from '@brett-und-blatt/engine';
import { BREZELBACH_KEY, notifyBrezelbach } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { strongestBot } from './partiebuch';
import { passBook } from './passes';
import { withStrokes } from './brezelbachStampBook';
import { applyFestSettings } from './festSettings';
import { birthdayContext } from './brezelbachBirthday';
import { loadBook } from './chronikStore';
import type { RecordRow } from './passRecorder';
import { loadBrezelbach } from './brezelbachStore';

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
  return { sessionId: row.rewardId ?? row.game.id, gameId: row.game.gameId, outcome: row.game.outcome, durationMs: row.game.durationMs, opponent: opponentFor(row, seats) };
}

/**
 * Spielabend in der Taverne (#867, Plan Abschnitt 7b): Eine Online-Partie (kein Turnier) mit mindestens so vielen Menschen
 * lässt zusätzlich die Wirtsleute einen Zunfttag feiern. Jedes Gerät bucht das lokal; der Server erfährt nichts.
 */
export const EVENING_MIN_HUMANS = 3;

/** Ist die Partie ein Spielabend? Rein. */
export function isEveningGame(row: RecordRow, seats: readonly Pick<SeatConfig, 'kind'>[]): boolean {
  return row.game.mode === 'online' && seats.filter((seat) => seat.kind === 'human').length >= EVENING_MIN_HUMANS;
}

/** Gutschrift einer Partie samt Zunfttag (#834) und Spielabend (#867). */
export type BakeResult = Reward & { guild?: GuildId; herald?: HeraldReward; evening?: boolean; fests?: FestFind[] };

/** Namen der neuen Fundstücke aus den Festen (#929 ff.), z. B. „Rotes Ei der Wirtsleute“. */
export function festFindNames(finds: readonly FestFind[] | undefined): string[] {
  return (finds ?? []).map((f) => FESTIVALS[f.fest].items[f.index]?.name ?? '').filter(Boolean);
}

/**
 * Zeigt die Belohnung groß in der Mitte und lässt die Brezeln in die Kopfzeile fliegen (`rewardFx`): eine Karte für die
 * Backzeit, bei erfülltem Auftrag des Ausrufers eine zweite, deutlichere. Muss vor `notifyBrezelbach()` laufen, damit der
 * Zähler die Brezeln erst beim Eintreffen zeigt.
 */
export function announceBake(reward: BakeResult | null): void {
  if (!reward || reward.duplicate || reward.seconds <= 0) return;
  try {
    const guild = reward.guild ? GUILDS.find((g) => g.id === reward.guild) : undefined;
    const detail = `${formatDuration(reward.seconds)} Backzeit${guild ? ` · Zunfttag der ${guild.name}` : ''}${reward.evening ? ' und Spielabend' : ''}`;
    announceReward({ kind: 'bake', pretzels: reward.pretzels, title: 'Mutscheln verdient!', detail: `${detail}${festFindNames(reward.fests).length > 0 ? ` · Fest: ${festFindNames(reward.fests).join(', ')}` : ''}` });
    if (reward.herald && reward.herald.pretzels > 0) {
      announceReward({ kind: 'quest', pretzels: reward.herald.pretzels, title: 'Auftrag des Ausrufers erfüllt!', quest: reward.herald.order.task, detail: `${formatDuration(reward.herald.seconds)} Backzeit als Festmutscheln` });
    }
  } catch {
    // Der Effekt ist Zugabe und darf nie die Gutschrift stören.
  }
}

/** Band in der Siegerehrung; `null`, wenn es nichts zu sagen gibt. */
export function bakeNoteFor(reward: BakeResult | null): string | null {
  if (!reward || reward.duplicate) return null;
  if (reward.seconds <= 0) return reward.capped ? 'Die Öfen in Mutschelland sind für heute voll – morgen geht’s weiter.' : null;
  const text = `+${formatDuration(reward.seconds)} Backzeit = ${formatPretzels(reward.pretzels)} ✴`;
  const guild = reward.guild ? GUILDS.find((g) => g.id === reward.guild) : undefined;
  const withGuild = guild ? `${text} · Zunfttag der ${guild.name}${reward.evening ? ' und Spielabend der Wirtsleute' : ''}` : text;
  const finds = festFindNames(reward.fests);
  const withFest = finds.length > 0 ? `${withGuild} · Neu im Fest: ${finds.join(', ')}` : withGuild;
  const withHerald = reward.herald && reward.herald.pretzels > 0 ? `${withFest} · Auftrag des Ausrufers erfüllt: +${formatPretzels(reward.herald.pretzels)} ✴ ${pastryText('Festmutscheln', activePastry(loadBrezelbach()))}` : withFest;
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
    // Aufgegeben (#2378): keine Backzeit.
    if (row.noReward) continue;
    const result = creditInput(row.passId, rewardInputFor(row, seats), device, activeId, now, isEveningGame(row, seats));
    if (result) mine = result;
  }
  giveToClasses(mine);
  earnHofWater(mine);
  announceBake(mine);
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
  earnHofWater(result);
  announceBake(result);
  notifyBrezelbach();
  return result;
}

/** Kennung des Spiels für Welt-Runden im Tagesbuch. */
export const WORLD_GAME_ID = 'welt';
/** Aktive Eingabezeit (Sekunden), die eine Welt-Runde ergibt: freies Bauen und Erkunden, je 5 Minuten. */
export const WORLD_ROUND_SECONDS = 300;
/** Eine Welt-Runde bringt halb so viel Backzeit wie eine gewertete Partie (Entscheidung Cornelius 17.12.2026, #1703). */
export const WORLD_ROUND_FACTOR = 0.5;

/**
 * Schreibt dem aktiven Pass die Backzeit einer Welt-Runde gut (E6, #1703): 5 Minuten aktive Eingabe beim freien Bauen und
 * Erkunden, halbe Backzeit, gleiche Tagesration wie Partien. `roundId` gibt es nur einmal; Gäste bekommen nichts.
 */
export function creditWorldRound(roundId: string, now = Date.now()): BakeResult | null {
  if (passBook.activeIsGuest() || !brezelbachAllowed()) return null;
  const input: RewardInput = { sessionId: `welt:${roundId}`, gameId: WORLD_GAME_ID, outcome: 'win', durationMs: WORLD_ROUND_SECONDS * 1000, opponent: 'none', factor: WORLD_ROUND_FACTOR };
  const result = creditInput(passBook.activeId(), input, deviceCounterId(), passBook.activeId(), now);
  giveToClasses(result);
  earnHofWater(result);
  announceBake(result);
  notifyBrezelbach();
  return result;
}

/** Jede gutgeschriebene Partie des aktiven Passes füllt die Gießkanne seines Hofs (#988), höchstens bis zur Tagesration. */
function earnHofWater(result: BakeResult | null): void {
  if (!result || result.duplicate || result.seconds <= 0) return;
  updateHof((state) => earnWater(state, deviceCounterId(), Date.now()).state);
}

/** Die Backzeit des aktiven Passes kommt dem Klassenziel seiner Klassen zugute (#857): nur die Sekunden, nichts sonst. */
function giveToClasses(result: BakeResult | null): void {
  if (!result || result.duplicate) return;
  addClassContribution(result.seconds + (result.herald?.seconds ?? 0));
}

/** Gutschrift im Speicher eines Passes (`passId`); gibt sie zurück, wenn es der aktive Pass ist. */
function creditInput(passId: string | null, input: RewardInput, device: string, activeId: string | null, now: number, evening = false): BakeResult | null {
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
      // Spielabend (#867): zusätzlich feiern die Wirtsleute, solange es nicht ohnehin ihre Rubrik ist.
      if (evening && guild !== 'innkeeper') {
        next = startGuildDay(next, device, 'innkeeper', now);
        reward = { ...reward, evening: true };
      }
    }
    // Warteschlange des Entdeckungsbaums (#954): das neue Wissen der Partie kann eine Entdeckung freischalten.
    if (!reward.duplicate && reward.seconds > 0) next = processResearch(next, device, now);
    // Feste (#929 ff.): Zunft-Ei zu Ostern, Schilder im Maifest. Abgeschaltete Feste (#955) laufen nicht.
    if (!reward.duplicate && reward.seconds > 0) {
      applyFestSettings();
      const fest = festGame(next, device, guildForGame(input.gameId), now, input.gameId);
      next = fest.state;
      // Klassen-Maibaum (#987): im Maifest hängt die Zunft dieser Partie ihr Schild auch an den Baum der Klasse (nur die Zunft-Nummer).
      if (passId === null || passId === activeId) {
        const slot = (FEST_GUILDS as readonly string[]).indexOf(guildForGame(input.gameId));
        if (slot >= 0 && activeFests(new Date(now), bornOf(next)).includes('mai')) addClassMaibaumSign(slot);
      }
      // Geburtstagswünsche aus dem Partiebuch (#958): nur beim aktiven Pass, dessen Buch geladen ist.
      if (passId === null || passId === activeId) next = awardBirthdayWishes(next, device, now, birthdayContext(next, loadBook(), now));
      const found = [...fest.found];
      for (let i = 0; i < FESTIVALS.geburtstag.items.length; i++) {
        if (!hasFestItem(state, 'geburtstag', i) && hasFestItem(next, 'geburtstag', i) && !found.some((f) => f.fest === 'geburtstag' && f.index === i)) found.push({ fest: 'geburtstag', index: i });
      }
      if (found.length > 0) reward = { ...reward, fests: found };
    }
    // Stempelbuch (#939): neue Stempel dieser Partie zählen schon jetzt (nur beim aktiven Pass, dessen Buch geladen ist).
    if (passId === null || passId === activeId) next = withStrokes(next, device);
    // Tagesauftrag des Ausrufers (#844): erfüllt er sich mit dieser Partie, gibt es einmal die Festbrezeln.
    if (!reward.duplicate) {
      const claimed = claimHerald(next, device, now, dayKey(now), guildForGame, currentSeasonEvent(new Date(now)));
      next = claimed.state;
      if (claimed.reward) reward = { ...reward, herald: claimed.reward };
    }
    if (passId === null || passId === activeId) mine = reward;
    return JSON.stringify(next);
  });
  return mine;
}
