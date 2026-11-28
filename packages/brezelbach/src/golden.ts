import { BOOST_FACTOR, BOOST_MS } from './boosts';
import { GUILDS, type GuildId } from './buildings';
import { GUILD_DAY_LONG_MS, GUILD_DAY_MS, extendGuildDay } from './guildDays';
import { foolRuleIs, bookGolden, boostUntil, dayKey, goldenToday, goldenTotal, guildDayUntil, guildProduction, hasPrivilege, production, startBoost, startGuildDay, type BrezelbachState } from './state';

/*
 * Goldene Brezel (#883, #925): Ab und zu liegt eine goldene Brezel in der Backstube. Ihre Wirkung wechselt in fester
 * Reihenfolge (kein Zufall, gleich auf allen Geräten, nach der Zahl der je abgeholten): Goldsegen (5 Minuten Produktion
 * sofort), Ofenglut (alle Gebäude ×3 für 1 Minute), Flinke Hände (Klicks ×10 für 20 Sekunden), Zunftsegen (Zunfttag der
 * fleißigsten Zunft). Schübe und Zunfttage stapeln sich – so entstehen Kombos. Kindgerecht: kein Countdown beim Liegen,
 * wer sie verpasst, verliert nichts, höchstens `GOLDEN_PER_DAY` am Tag. Wartezeiten und die Stelle würfelt allein die Seite.
 */

/** Goldsegen: so viele Sekunden Produktion sofort. */
export const GOLDEN_SECONDS = 5 * 60;
export const GOLDEN_MIN_PRETZELS = 50;
export const GOLDEN_PER_DAY = 6;
/** So lange liegt sie in der Backstube (ms). */
export const GOLDEN_SHOW_MS = 60_000;
/** Abstand nach dem Öffnen der Seite bzw. nach einer abgeholten (ms, sichtbare Zeit). */
export const GOLDEN_GAP_MS = [4 * 60_000, 8 * 60_000] as const;
/** Abstand nach einer verpassten (ms). */
export const GOLDEN_RETRY_MS = [2 * 60_000, 4 * 60_000] as const;
/** Feste Stellen um die große Brezel. */
export const GOLDEN_SLOTS = 5;

export type GoldenEffect = 'gift' | 'glow' | 'hands' | 'guild';

/** Reihenfolge der Wirkungen; die erste goldene Brezel überhaupt ist ein Goldsegen. */
export const GOLDEN_EFFECTS: readonly GoldenEffect[] = ['gift', 'glow', 'hands', 'guild'];

export const GOLDEN_EFFECT_INFO: Readonly<Record<GoldenEffect, { name: string; text: string }>> = {
  gift: { name: 'Goldsegen', text: 'Fünf Minuten Backzeit sofort im Vorrat.' },
  glow: { name: 'Ofenglut', text: `Alle Gebäude backen ${BOOST_FACTOR.glow}-mal so viel, ${BOOST_MS.glow / 1000} Sekunden lang.` },
  hands: { name: 'Flinke Hände', text: `Jede geschlungene Brezel zählt ${BOOST_FACTOR.hands}-fach, ${BOOST_MS.hands / 1000} Sekunden lang.` },
  guild: { name: 'Zunftsegen', text: 'Die fleißigste Zunft feiert einen Zunfttag: Ihre Gebäude backen doppelt.' },
};

export function canClaimGolden(state: BrezelbachState, now: number): boolean {
  // Goldener Tag im Fasching (#936): zwei mehr.
  return goldenToday(state, dayKey(now)) < GOLDEN_PER_DAY + (foolRuleIs(now, 'goldener-tag') ? 2 : 0);
}

/** Was ein Goldsegen jetzt bringt: 5 Minuten Produktion, mindestens 50. */
export function goldenValue(state: BrezelbachState, now: number): number {
  return Math.max(production(state, now) * GOLDEN_SECONDS, GOLDEN_MIN_PRETZELS);
}

/** Die Zunft mit dem höchsten Ertrag (bei Gleichstand die erste der Liste); `null`, wenn noch nichts backt. */
export function busiestGuild(state: BrezelbachState): GuildId | null {
  const perGuild = guildProduction(state);
  let best: GuildId | null = null;
  for (const g of GUILDS) if (perGuild[g.id] > 0 && (best === null || perGuild[g.id] > perGuild[best])) best = g.id;
  return best;
}

/** Welche Wirkung die nächste goldene Brezel der Reihe nach hätte (ohne Ersatz, siehe `nextGoldenEffect`). */
export function plannedGoldenEffect(state: BrezelbachState): GoldenEffect {
  return GOLDEN_EFFECTS[goldenTotal(state) % GOLDEN_EFFECTS.length]!;
}

/**
 * Wirkung der nächsten goldenen Brezel. Wo eine Wirkung nichts brächte, wird sie zum Goldsegen: Ofenglut und Zunftsegen
 * ohne Produktion, Zunftsegen, wenn der Zunfttag schon bis zur Obergrenze vorausreicht.
 */
export function nextGoldenEffect(state: BrezelbachState, now: number): GoldenEffect {
  const planned = plannedGoldenEffect(state);
  if (planned === 'glow' && production(state) <= 0) return 'gift';
  if (planned === 'guild') {
    const guild = busiestGuild(state);
    if (guild === null) return 'gift';
    const before = guildDayUntil(state, guild);
    if (extendGuildDay(before, now, hasPrivilege(state, 'long-guild-day') ? GUILD_DAY_LONG_MS : GUILD_DAY_MS) <= before) return 'gift';
  }
  return planned;
}

export interface GoldenClaim {
  state: BrezelbachState;
  /** Gutgeschriebene Brezeln (nur beim Goldsegen, sonst 0). */
  pretzels: number;
  /** Die Wirkung; `null`, wenn die Tagesgrenze erreicht ist und nichts geschah. */
  effect: GoldenEffect | null;
  /** Beim Zunftsegen: die feiernde Zunft. */
  guild?: GuildId;
  /** Bei Ofenglut und Flinken Händen: Ende des Schubs (ms). */
  until?: number;
}

/** Holt eine goldene Brezel ab; über der Tagesgrenze bleibt der Stand unverändert und es gibt nichts. */
export function claimGolden(state: BrezelbachState, deviceId: string, now: number): GoldenClaim {
  if (!canClaimGolden(state, now)) return { state, pretzels: 0, effect: null };
  const effect = nextGoldenEffect(state, now);
  const day = dayKey(now);
  if (effect === 'gift') {
    const pretzels = goldenValue(state, now);
    return { state: bookGolden(state, deviceId, day, pretzels), pretzels, effect };
  }
  const booked = bookGolden(state, deviceId, day, 0);
  if (effect === 'guild') {
    const guild = busiestGuild(state)!;
    return { state: startGuildDay(booked, deviceId, guild, now), pretzels: 0, effect, guild };
  }
  const next = startBoost(booked, deviceId, effect, now);
  return { state: next, pretzels: 0, effect, until: boostUntil(next, effect) };
}

/** Wartezeit bis zur nächsten aus einer Zahl 0..1 (der Zufall kommt von außen). */
export function goldenDelay(r: number, missed: boolean): number {
  const [min, max] = missed ? GOLDEN_RETRY_MS : GOLDEN_GAP_MS;
  return Math.round(min + Math.min(1, Math.max(0, r)) * (max - min));
}
