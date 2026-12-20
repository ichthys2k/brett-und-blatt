import { BOOST_FACTOR, BOOST_MS } from './boosts';
import { GUILDS, type GuildId } from './buildings';
import { GUILD_DAY_LONG_MS, GUILD_DAY_MS, extendGuildDay } from './guildDays';
import { foolRuleIs, bookGolden, boostUntil, dayKey, goldenToday, goldenTotal, guildDayUntil, guildProduction, hasPrivilege, production, startBoost, startGuildDay, type BrezelbachState } from './state';

/*
 * Goldene Brezel (#883, #925, #986): Ab und zu liegt eine goldene Brezel in der Backstube. Ihre Wirkung wird gezogen
 * (Zufall aus Gerät, Tag und Zähler, siehe `drawGoldenEffect`; nie etwas Schlechtes, nie weniger als der Goldsegen):
 * Goldsegen (5 Minuten Produktion sofort), Brezelregen (10 Minuten), Ofenglut (alle Gebäude ×3 für 1 Minute), Flinke Hände
 * (Klicks ×10 für 20 Sekunden), Doppelglück (Ofenglut und Flinke Hände zugleich), Zunftsegen (Zunfttag der fleißigsten Zunft)
 * und Zunftbesuch (Zunfttag einer zufälligen backenden Zunft). Schübe und Zunfttage stapeln sich – so entstehen unterschiedliche
 * Kombos. Die erste goldene Brezel überhaupt ist immer ein Goldsegen. Kindgerecht: kein Countdown beim Liegen, wer sie verpasst,
 * verliert nichts, höchstens `GOLDEN_PER_DAY` am Tag. Wartezeiten und die Stelle würfelt allein die Seite.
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

export type GoldenEffect = 'gift' | 'glow' | 'hands' | 'guild' | 'rain' | 'double' | 'focus';

/** Alle Wirkungen; gezogen wird daraus (die erste goldene Brezel überhaupt ist immer ein Goldsegen). */
export const GOLDEN_EFFECTS: readonly GoldenEffect[] = ['gift', 'glow', 'hands', 'guild', 'rain', 'double', 'focus'];

/** Brezelregen: so viele Sekunden Produktion sofort. */
export const GOLDEN_RAIN_SECONDS = 10 * 60;

export const GOLDEN_EFFECT_INFO: Readonly<Record<GoldenEffect, { name: string; text: string }>> = {
  gift: { name: 'Goldsegen', text: 'Fünf Minuten Backzeit sofort im Vorrat.' },
  glow: { name: 'Ofenglut', text: `Alle Gebäude backen ${BOOST_FACTOR.glow}-mal so viel, ${BOOST_MS.glow / 1000} Sekunden lang.` },
  hands: { name: 'Flinke Hände', text: `Jede geschlungene Mutschel zählt ${BOOST_FACTOR.hands}-fach, ${BOOST_MS.hands / 1000} Sekunden lang.` },
  guild: { name: 'Zunftsegen', text: 'Die fleißigste Zunft feiert einen Zunfttag: Ihre Gebäude backen doppelt.' },
  rain: { name: 'Mutschelregen', text: 'Zehn Minuten Backzeit sofort im Vorrat.' },
  double: { name: 'Doppelglück', text: `Ofenglut und Flinke Hände zugleich: Gebäude ×${BOOST_FACTOR.glow}, Klicks ×${BOOST_FACTOR.hands}.` },
  focus: { name: 'Zunftbesuch', text: 'Eine Zunft, die gerade backt, feiert einen Zunfttag: Ihre Gebäude backen doppelt.' },
};

export function canClaimGolden(state: BrezelbachState, now: number): boolean {
  // Goldener Tag im Fasching (#936): zwei mehr.
  return goldenToday(state, dayKey(now)) < GOLDEN_PER_DAY + (foolRuleIs(now, 'goldener-tag') ? 2 : 0);
}

/** Was ein Goldsegen (oder, mit `seconds`, ein Brezelregen) jetzt bringt: Produktion mal Sekunden, mindestens 50. */
export function goldenValue(state: BrezelbachState, now: number, seconds = GOLDEN_SECONDS): number {
  return Math.max(production(state, now) * seconds, GOLDEN_MIN_PRETZELS);
}

/** Die Zunft mit dem höchsten Ertrag (bei Gleichstand die erste der Liste); `null`, wenn noch nichts backt. */
export function busiestGuild(state: BrezelbachState): GuildId | null {
  const perGuild = guildProduction(state);
  let best: GuildId | null = null;
  for (const g of GUILDS) if (perGuild[g.id] > 0 && (best === null || perGuild[g.id] > perGuild[best])) best = g.id;
  return best;
}

/** Kleiner, fester Mischer (FNV-1a) für die Ziehung; gleiche Eingabe, gleiche Zahl auf jedem Gerät. */
export function goldenHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Zufallszahl der Ziehung: Gerät, Tag, wie viele heute schon und insgesamt abgeholt wurden. */
function goldenSeed(state: BrezelbachState, deviceId: string, now: number, salt = ''): number {
  const day = dayKey(now);
  return goldenHash(`${deviceId}|${day}|${goldenToday(state, day)}|${goldenTotal(state)}|${salt}`);
}

/** Die Zünfte, die gerade etwas backen (Reihenfolge der Liste). */
function bakingGuilds(state: BrezelbachState): GuildId[] {
  const perGuild = guildProduction(state);
  return GUILDS.filter((g) => perGuild[g.id] > 0).map((g) => g.id);
}

/** Die Zunft, die ein Zunftbesuch bedenkt (gezogen aus den backenden Zünften); `null`, wenn keine backt. */
export function focusGuild(state: BrezelbachState, deviceId: string, now: number): GuildId | null {
  const guilds = bakingGuilds(state);
  return guilds.length === 0 ? null : guilds[goldenSeed(state, deviceId, now, 'zunft') % guilds.length]!;
}

/** Würde ein Zunfttag der Zunft jetzt etwas bringen (er reicht noch nicht bis zur Obergrenze voraus)? */
function guildDayHelps(state: BrezelbachState, guild: GuildId, now: number): boolean {
  const before = guildDayUntil(state, guild);
  return extendGuildDay(before, now, hasPrivilege(state, 'long-guild-day') ? GUILD_DAY_LONG_MS : GUILD_DAY_MS) > before;
}

/**
 * Die Wirkung der nächsten goldenen Brezel (#986): gezogen aus allen Wirkungen, aus Gerät, Tag und Zähler (also nicht
 * vorhersehbar, aber auf Wunsch reproduzierbar). Die allererste ist ein Goldsegen. Wo eine Wirkung nichts brächte, wird sie
 * zum Goldsegen: Ofenglut und Doppelglück ohne Produktion (Doppelglück hat immer noch die Flinken Hände, es bleibt),
 * Zunftsegen und Zunftbesuch ohne backende Zunft oder bei einem Zunfttag, der schon bis zur Obergrenze reicht.
 */
export function drawGoldenEffect(state: BrezelbachState, deviceId: string, now: number): GoldenEffect {
  if (goldenTotal(state) === 0) return 'gift';
  const drawn = GOLDEN_EFFECTS[goldenSeed(state, deviceId, now) % GOLDEN_EFFECTS.length]!;
  if (drawn === 'glow' && production(state) <= 0) return 'gift';
  if (drawn === 'guild') {
    const guild = busiestGuild(state);
    return guild !== null && guildDayHelps(state, guild, now) ? 'guild' : 'gift';
  }
  if (drawn === 'focus') {
    const guild = focusGuild(state, deviceId, now);
    return guild !== null && guildDayHelps(state, guild, now) ? 'focus' : 'gift';
  }
  return drawn;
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
  const effect = drawGoldenEffect(state, deviceId, now);
  const day = dayKey(now);
  if (effect === 'gift' || effect === 'rain') {
    const pretzels = goldenValue(state, now, effect === 'rain' ? GOLDEN_RAIN_SECONDS : GOLDEN_SECONDS);
    return { state: bookGolden(state, deviceId, day, pretzels), pretzels, effect };
  }
  const booked = bookGolden(state, deviceId, day, 0);
  if (effect === 'guild' || effect === 'focus') {
    const guild = (effect === 'guild' ? busiestGuild(state) : focusGuild(state, deviceId, now))!;
    return { state: startGuildDay(booked, deviceId, guild, now), pretzels: 0, effect, guild };
  }
  if (effect === 'double') {
    const both = startBoost(startBoost(booked, deviceId, 'glow', now), deviceId, 'hands', now);
    return { state: both, pretzels: 0, effect, until: Math.max(boostUntil(both, 'glow'), boostUntil(both, 'hands')) };
  }
  const next = startBoost(booked, deviceId, effect, now);
  return { state: next, pretzels: 0, effect, until: boostUntil(next, effect) };
}

/** Wartezeit bis zur nächsten aus einer Zahl 0..1 (der Zufall kommt von außen). */
export function goldenDelay(r: number, missed: boolean): number {
  const [min, max] = missed ? GOLDEN_RETRY_MS : GOLDEN_GAP_MS;
  return Math.round(min + Math.min(1, Math.max(0, r)) * (max - min));
}
