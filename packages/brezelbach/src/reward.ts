import { bookChore, bookReward, dayKey, feedSourdough, gamesOn, production, secondsOn, type BrezelbachState } from './state';

/*
 * Spielen bringt Backzeit (Plan, Abschnitt 5): Ein Partieende schreibt einige Minuten der eigenen Produktion gut,
 * je nach Ergebnis, Gegner, Dauer und Abwechslung, begrenzt durch eine Tagesration. Weil Zeit statt eines festen
 * Betrags gutgeschrieben wird, gleicht sich die Belohnung von selbst an jeden Spielstand an.
 */

export type Outcome = 'win' | 'draw' | 'loss';

/**
 * Gegner der Partie: kein Gegner oder nur Menschen am selben Gerät (`none`), Bots nach Stufe,
 * Menschen online oder im Turnier (`online`).
 */
export type Opponent = 'none' | 'easy' | 'medium' | 'hard' | 'online';

export interface RewardInput {
  /** Kennung der Partie – jede wird nur einmal gutgeschrieben. */
  sessionId: string;
  gameId: string;
  outcome: Outcome;
  durationMs: number;
  opponent: Opponent;
  /** Gewicht der Belohnung (Standard 1); Welt-Runden zählen etwa nur halb. */
  factor?: number;
}

/** Grundzeit nach Partiedauer, mit Unter- und Obergrenze (Sekunden). */
export const BASE_MIN_SECONDS = 5 * 60;
export const BASE_MAX_SECONDS = 20 * 60;

export const OUTCOME_FACTOR: Record<Outcome, number> = { win: 1, draw: 0.6, loss: 0.3 };
export const OPPONENT_FACTOR: Record<Opponent, number> = { none: 1, easy: 0.7, medium: 1, hard: 1.4, online: 1.2 };

/** Jede weitere Partie desselben Spiels am selben Tag zählt so viel weniger. */
export const REPEAT_FACTOR = 0.8;

/** Tagesration an Backzeit je Pass (Sekunden). */
export const DAILY_CAP_SECONDS = 3 * 3600;

/** Mindestgutschrift je Minute Backzeit, solange die eigene Produktion klein ist. */
export const MIN_PRETZELS_PER_MINUTE = 5;

export interface Reward {
  /** Gutgeschriebene Backzeit (Sekunden, nach Tagesration). */
  seconds: number;
  /** Gutgeschriebene Brezeln. */
  pretzels: number;
  /** Backzeit vor der Tagesration (Sekunden). */
  uncapped: number;
  /** Die Tagesration hat gekürzt. */
  capped: boolean;
  /** Die Partie wurde schon gutgeschrieben. */
  duplicate: boolean;
}

/** Was eine Partie bringen würde – rein, ohne den Stand zu ändern. */
export function rewardFor(state: BrezelbachState, input: RewardInput, now: number): Reward {
  if (state.credited.includes(input.sessionId)) return { seconds: 0, pretzels: 0, uncapped: 0, capped: false, duplicate: true };
  const day = dayKey(now);
  const base = Math.min(BASE_MAX_SECONDS, Math.max(BASE_MIN_SECONDS, Math.max(0, input.durationMs) / 1000));
  const repeats = gamesOn(state, day, input.gameId);
  const uncapped = Math.round(base * OUTCOME_FACTOR[input.outcome] * OPPONENT_FACTOR[input.opponent] * (input.factor ?? 1) * REPEAT_FACTOR ** repeats);
  const remaining = Math.max(0, DAILY_CAP_SECONDS - secondsOn(state, day));
  const seconds = Math.min(uncapped, remaining);
  const pretzels = seconds > 0 ? Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60) : 0;
  return { seconds, pretzels, uncapped, capped: seconds < uncapped, duplicate: false };
}

/** Schreibt eine Partie auf diesem Gerät gut. Doppelte Partien ändern nichts. */
export function applyReward(state: BrezelbachState, deviceId: string, input: RewardInput, now: number): { state: BrezelbachState; reward: Reward } {
  const reward = rewardFor(state, input, now);
  if (reward.duplicate) return { state, reward };
  let next = bookReward(state, deviceId, { sessionId: input.sessionId, gameId: input.gameId, seconds: reward.seconds, pretzels: reward.pretzels, now });
  // Die erste gewertete Partie oder Lernrunde des Tages füttert den Sauerteig (#928).
  if (reward.seconds > 0) next = feedSourdough(next, deviceId, now);
  return { state: next, reward };
}

/*
 * Backzeit-Gutscheine aus den Hausaufträgen (Plan `docs/spiele/hausauftraege-backzeit.md`): Der Spieleserver hat die
 * Unterschrift geprüft und den Gutschein als eingelöst vermerkt; hier wird nur noch gebucht. Ein Gutschein bringt genau
 * seine Minuten – ohne Faktoren für Ergebnis, Gegner oder Wiederholung –, aber nie mehr, als die Tagesration noch
 * zulässt. Passt er heute nicht ganz hinein, löst die Seite ihn gar nicht erst ein: Er wartet, bis Platz ist.
 */

/** Kennung im Kassenbuch (`credited`) für einen Gutschein. */
export const choreSessionId = (codeId: string): string => `hausauftrag:${codeId}`;

/** Wie viel Backzeit (Sekunden) passt heute noch in die Tagesration? Rein. */
export function rewardRoomSeconds(state: BrezelbachState, now: number): number {
  return Math.max(0, DAILY_CAP_SECONDS - secondsOn(state, dayKey(now)));
}

/** Passt ein Gutschein mit so vielen Minuten heute vollständig in die Tagesration? Rein. */
export function choreFitsToday(state: BrezelbachState, minutes: number, now: number): boolean {
  return rewardRoomSeconds(state, now) >= minutes * 60;
}

/** Was ein Gutschein bringen würde – rein, ohne den Stand zu ändern. */
export function choreRewardFor(state: BrezelbachState, codeId: string, minutes: number, now: number): Reward {
  if (state.credited.includes(choreSessionId(codeId))) return { seconds: 0, pretzels: 0, uncapped: 0, capped: false, duplicate: true };
  const uncapped = Math.max(0, Math.round(minutes * 60));
  const seconds = Math.min(uncapped, rewardRoomSeconds(state, now));
  const pretzels = seconds > 0 ? Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60) : 0;
  return { seconds, pretzels, uncapped, capped: seconds < uncapped, duplicate: false };
}

/** Bucht einen vom Server bestätigten Gutschein auf diesem Gerät. Doppelte Gutscheine ändern nichts. */
export function applyChoreReward(state: BrezelbachState, deviceId: string, codeId: string, minutes: number, now: number): { state: BrezelbachState; reward: Reward } {
  const reward = choreRewardFor(state, codeId, minutes, now);
  if (reward.duplicate) return { state, reward };
  return { state: bookChore(state, deviceId, { sessionId: choreSessionId(codeId), seconds: reward.seconds, pretzels: reward.pretzels, now }), reward };
}

/*
 * Backzeit aus Quests (Q2.3, #1666; Warten seit Q2.4, #1699): wie ein Gutschein ein fester Betrag in Minuten. Passt er
 * heute nicht ganz in die Tagesration, wird nichts gebucht: Die Belohnung wartet abholbar, bis Platz ist (frühestens
 * morgen), und nichts wird zerstückelt. Die Kennung im Kassenbuch (`credited`) sorgt dafür, dass eine Quest nur einmal
 * bucht – auch nach dem Geräteabgleich.
 */

/** Kennung im Kassenbuch (`credited`) für die Backzeit einer Quest. */
export const questSessionId = (questId: string): string => `quest:${questId}`;

/** Wurde die Backzeit dieser Quest in diesem Dorf schon gebucht? Rein. */
export function questBackzeitBooked(state: BrezelbachState, questId: string): boolean {
  return state.credited.includes(questSessionId(questId));
}

/** Passt die ganze Backzeit mit so vielen Minuten heute in die Tagesration (genau passend zählt)? Rein. */
export function questBackzeitFits(state: BrezelbachState, minutes: number, now: number): boolean {
  return rewardRoomSeconds(state, now) >= Math.max(0, Math.round(minutes * 60));
}

/**
 * Was die Quest-Backzeit bringen würde – rein, ohne den Stand zu ändern. Passt sie heute nicht ganz, ist `seconds` 0 und
 * `capped` gesetzt (sie wartet; gebucht wird dann nichts).
 */
export function questBackzeitFor(state: BrezelbachState, questId: string, minutes: number, now: number): Reward {
  if (questBackzeitBooked(state, questId)) return { seconds: 0, pretzels: 0, uncapped: 0, capped: false, duplicate: true };
  const uncapped = Math.max(0, Math.round(minutes * 60));
  const seconds = questBackzeitFits(state, minutes, now) ? uncapped : 0;
  const pretzels = seconds > 0 ? Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60) : 0;
  return { seconds, pretzels, uncapped, capped: seconds < uncapped, duplicate: false };
}

/**
 * Bucht die Backzeit einer Quest auf diesem Gerät, aber nur ganz und nur einmal. Eine schon gebuchte Quest oder eine
 * Backzeit, die heute nicht mehr in die Ration passt (`reward.capped`), ändert den Stand nicht.
 */
export function applyQuestBackzeit(state: BrezelbachState, deviceId: string, questId: string, minutes: number, now: number): { state: BrezelbachState; reward: Reward } {
  const reward = questBackzeitFor(state, questId, minutes, now);
  if (reward.duplicate || reward.capped) return { state, reward };
  return { state: bookChore(state, deviceId, { sessionId: questSessionId(questId), seconds: reward.seconds, pretzels: reward.pretzels, now }), reward };
}
