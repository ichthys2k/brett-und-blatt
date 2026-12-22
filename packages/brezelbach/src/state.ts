import { BUILDINGS, GUILDS, PRICE_GROWTH, buildingById, type BuildingId, type GuildId } from './buildings';
import { GUILD_DAY_FACTOR, GUILD_DAY_LONG_MS, GUILD_DAY_MAX_AHEAD_MS, GUILD_DAY_MS, extendGuildDay } from './guildDays';
import { APPRENTICE_DISCOUNT, START_KIT, START_KIT_2, sealsFor } from './privileges';
import { DISCOVERIES, KNOWLEDGE_PER_MINUTE, KNOWLEDGE_PER_SEAL, REPEAT_MAX, SCRIPTORIUM_MAX_MONASTERIES, SCRIPTORIUM_PER_HOUR, discoveryById, discoveryCost, type Discovery } from './tree';
import { MAX_ERA, sealFactor, sealsOfPretzels, stageOfSeals } from './rights';
import { UPGRADES, upgradeById, type Upgrade } from './upgrades';
import { glazeFactor } from './achievements';
import { residentPercent } from './residents';
import { TREATS, TREAT_BITS, TREAT_PERCENT, treatById, type Treat } from './treats';
import { eventFor } from './events';
import { SANTA_MAX, santaPercent, santaStep } from './santa';
import { CRIB_BITS, CRIB_FIGURES, CRIB_PERCENT } from './crib';
import type { BakeryName } from './bakery';
import { stampBookFactor } from './hinze';
import { FEST_IDS, activeFests, festDay, festYear, type FestId } from './calendar';
import { BIRTHDAY_WISHES, CROWN_BANDS, CROWN_PERCENT, DRAGON_THRESHOLDS, FESTIVALS, FEST_GUILDS, FEST_PERCENT, FOOL_RULES, HARVEST_NEEDS, MAIBAUM_PERCENT, MAIBAUM_SPITZE_DAY, MAY_THRESHOLDS, SHARE_NEEDED, ORDERERS, ORDER_MINUTES, ORDER_MIN_COST, ORDER_THRESHOLDS_ALL, RACE_MEDALS, huntSpots } from './festivals';
import { RHYTHM_MEDALS } from './rhythm';
import { awayBoundaries, awayFactorAt, awayWarmMs, clampStaff } from './away';
import { BOOST_FACTOR, GOLDEN_BOOSTS, extendBoost, type GoldenBoost } from './boosts';
import { FED_DAYS_KEPT, LEVEL_MAX, LEVEL_PERCENT, SOURDOUGH_FEED_MS, SOURDOUGH_JAR, SOURDOUGH_RIPE_MS, SOURDOUGH_UNLOCK, levelCost, sourdoughUnits } from './sourdough';

/*
 * Stand von Brezelbach als reines JSON und reine Funktionen (#822). Kein Bildschirm, keine Uhr, kein Speicher:
 * Zeitpunkte kommen immer als `now` (Millisekunden) herein.
 *
 * Abgleich (Plan, Abschnitt 8): Jedes Gerät führt ein eigenes Kassenbuch mit nur wachsenden Zählern. Der Stand ist die
 * Summe über alle Geräte; beim Zusammenführen (#824) gilt je Gerät und Zähler der größere Wert. So geht nie eine
 * Brezel verloren, auch wenn auf zwei Geräten gleichzeitig gebacken wird.
 */

export const STATE_VERSION = 1;

/** Dauer der Ofenglut durch „Warme Öfen“ (ms). */
const GLOW_MS_WARM = 60_000;

/** Ein Klick (eine geschlungene Brezel) bringt so viele Brezeln. */
export const CLICK_VALUE = 1;

/** So viele Tage hebt ein Kassenbuch für Tagesration und Abwechslung auf. */
export const DAYS_KEPT = 7;

/** So viele gutgeschriebene Partien merkt sich der Stand (gegen doppelte Gutschrift). */
export const CREDITED_LIMIT = 200;

/** Höchstens so viele Geräte je Stand (ältere fallen beim Bereinigen nicht weg, aber mehr werden nicht angenommen). */
export const DEVICES_LIMIT = 32;

export interface DayLog {
  /** Gutgeschriebene Backzeit an diesem Tag (Sekunden). */
  seconds: number;
  /** Gespielte Partien je Spiel-id an diesem Tag (für die Abwechslung). */
  games: Record<string, number>;
  /** Abgeholte goldene Brezeln an diesem Tag (#883); zählen nicht zur Tagesration. Fehlt, wenn keine. */
  golden?: number;
  /** Abgeholte Sterne von Bethlehem an diesem Tag (W6); zählen zur Tagesration. Fehlt, wenn keine. */
  stars?: number;
}

/** Was ein Aufstieg (#843) aus früheren Abschnitten behält: nur wachsende Werte, damit der Abgleich verlustfrei bleibt. */
export interface Kept {
  /** Brezeln, die in früheren Abschnitten gebacken wurden. */
  earned: number;
  /** Früher geschlungene Brezeln. */
  clicks: number;
  /** Höchster Bestand je Gebäudeart in früheren Abschnitten. */
  bought: Partial<Record<BuildingId, number>>;
  /** Früher gekaufte Verbesserungen: Kennung → 1. */
  upgrades: Record<string, number>;
  /** Zünfte, die früher einen Zunfttag gefeiert haben: Kennung → 1. */
  guilds: Partial<Record<GuildId, number>>;
}

/** Weihnachtsbäckerei eines Jahres (W3, #888): welche Türchen und Feste geöffnet wurden – Bitmasken, wachsen nur. */
export interface XmasLog {
  /** Bit `n − 1` gesetzt: Türchen `n` (1–24) ist offen. */
  doors: number;
  /** Bit 0 Nikolaustag, Bit 1 Neujahrsbrezel. */
  feasts: number;
}

/** So viele Jahre hebt ein Kassenbuch die Weihnachtsbäckerei auf. */
export const XMAS_YEARS_KEPT = 3;

export interface DeviceLedger {
  /** Je verdient: Klicks, Produktion, Backzeit. */
  earned: number;
  /** Je für Gebäude ausgegeben. */
  spent: number;
  /** Geschlungene Brezeln (Klicks). */
  clicks: number;
  /** Gekaufte Gebäude je Art. */
  bought: Partial<Record<BuildingId, number>>;
  /** Letzter Zeitpunkt, bis zu dem dieses Gerät die Produktion gutgeschrieben hat (ms). */
  lastTick: number;
  /** Tagesbuch für Tagesration und Abwechslung, Schlüssel `JJJJ-MM-TT`. */
  days: Record<string, DayLog>;
  /** Ende des Zunfttags je Zunft (ms), von diesem Gerät ausgelöst (#834); fehlt, wenn keiner lief. */
  guildUntil?: Partial<Record<GuildId, number>>;
  /** Ende der Schübe der goldenen Brezel je Art (ms, #925), von diesem Gerät ausgelöst; fehlt, wenn keiner lief. */
  goldenUntil?: Partial<Record<GoldenBoost, number>>;
  /** Auf diesem Gerät gekaufte Verbesserungen (#835): Kennung → 1; fehlt, wenn keine. */
  upgrades?: Record<string, number>;
  /** Übernommene Spielstände des alten Emoji Clickers (#847): Kennungen; fehlt, wenn keiner. */
  imports?: string[];
  /** Tage, an denen der Tagesauftrag des Ausrufers abgeholt wurde (#844), `JJJJ-MM-TT`; fehlt, wenn keiner. */
  herald?: string[];
  /** Je Gerät: wie oft der Tagesauftrag des Ausrufers abgeholt wurde (#881), wächst nur und bleibt beim Aufstieg; fehlt bei alten Ständen. */
  heraldCount?: number;
  /** Gekaufte Privilegien des Königs (#882): Kennung → 1; bleibt beim Aufstieg; fehlt, wenn keine. */
  privileges?: Record<string, 1>;
  /** Je Gerät: wie viele goldene Brezeln abgeholt wurden (#883), wächst nur und bleibt beim Aufstieg. */
  goldenCount?: number;
  /** Spiel-ids, für die je Backzeit gebucht wurde (#881): sortiert, höchstens `GAMES_EVER_LIMIT`; bleibt beim Aufstieg. */
  gamesEver?: string[];
  /** Sterne von Bethlehem, die dieses Gerät je abgeholt hat (W6); wächst nur. */
  starCount?: number;
  /** Gefundene Krippenfiguren (W6): Bitmaske, wächst nur und bleibt für immer; fehlt, wenn keine. */
  crib?: number;
  /** Nikolaus von Brezelbach (W5): höchste erreichte Stufe 0–8, wächst nur und bleibt für immer; fehlt bei 0. */
  santa?: number;
  /** Gekaufte Teile der Spielfigur (#1603, `<platz>:<form>`): wächst nur, bleibt beim Aufstieg und für immer; fehlt, wenn keine. */
  shop?: string[];
  /** Erspielte Backzeit in Sekunden, die dieses Gerät je gebucht hat; wächst nur und bleibt für immer (Konto des Ladens, #1703). */
  playSec?: number;
  /** Minuten Backzeit, die dieses Gerät im Laden ausgegeben hat; wächst nur. */
  shopMin?: number;
  /** Weihnachtsgebäck (W4): Bitmaske der gesammelten Sorten, wächst nur und bleibt für immer; fehlt, wenn keine. */
  treats?: number;
  /** Weihnachtsbäckerei je Saisonjahr (W3): Türchen und Feste; fehlt, wenn nichts geöffnet wurde. */
  xmas?: Record<string, XmasLog>;
  /** Stufe des Stadtrechts, in der dieses Kassenbuch zuletzt geschrieben wurde (#843); fehlt bei 0. */
  rank?: number;
  /** Sauerteig dieses Geräts (#928); bleibt beim Aufstieg; fehlt, solange keiner angestellt ist. */
  sourdough?: SourdoughLedger;
  /** Striche im Stempelbuch (#939), von der Seite eingetragen; wächst nur und bleibt beim Aufstieg; fehlt bei 0. */
  bookStamps?: number;
  /** Warteschlange des Entdeckungsbaums (#954): Kennungen in der Reihenfolge, `at` = Zeitpunkt der letzten Änderung (die jüngste gilt). */
  queue?: { ids: string[]; at: number };
  /** Dauerhafte Prozent je Gebäudeart aus den Zutaten des Hofs (H4); die Seite trägt sie ein, größerer Wert gewinnt, bleibt beim Aufstieg. */
  hofBoost?: Partial<Record<BuildingId, number>>;
  /** Marken des Hofs (Bitmaske), aus denen die Stempel entstehen; die Seite trägt sie ein, nur ODER, bleibt beim Aufstieg. */
  hofMarks?: number;
  /** Dauerhafte Verbesserungsplätze (#984): Kennungen gekaufter Klick- oder Gebäude-Verbesserungen, die jeden Aufstieg überdauern; `at` = Zeitpunkt der letzten Änderung (die jüngste gilt). */
  slots?: { ids: string[]; at: number };
  /** Wissen, das dieses Gerät erspielt hat (#941): Backzeit und Schreibstube; wächst nur und bleibt beim Aufstieg; fehlt bei 0. */
  knowledge?: number;
  /** Stufen der wiederholbaren Entdeckungen (#941), Kennung → Stufe; wächst nur und bleibt beim Aufstieg; fehlt, wenn keine. */
  discoveryLevels?: Record<string, number>;
  /** Wann die erste Brezel in diesem Dorf geschlungen wurde (ms), für den Dorfgeburtstag (#938); das früheste Gerät gilt, bleibt beim Aufstieg. */
  born?: number;
  /** Fundstücke der Feste (#929): je Fest eine Bitmaske, wächst nur und bleibt für immer; fehlt, wenn nichts gefunden wurde. */
  fest?: Partial<Record<FestId, number>>;
  /** Je Kalenderjahr eine Bitmaske der Feste (Reihenfolge `FEST_IDS`), aus denen in dem Jahr etwas gefunden wurde (#955); höchstens fünf Jahre. */
  festYears?: Record<string, number>;
  /** Fortschritt in Festen (z. B. Partien je Zunft im Maifest), Schlüssel `fest:jahr:name`; je Gerät nur wachsend, die Summe zählt. */
  festCounts?: Record<string, number>;
  /** Name der Backstube (#942); die jüngste Änderung über alle Geräte gilt; bleibt beim Aufstieg; fehlt, solange keiner vergeben wurde. */
  bakery?: BakeryName;
  /** Gewähltes Klickgebäck (#2215), reine Darstellung; die jüngste Wahl über alle Geräte gilt; fehlt, solange keins gewählt wurde. */
  pastry?: { id: string; at: number };
  /** Wurde die Backstube auf diesem Gerät je benannt (für den Stempel, auch nach dem Zurücksetzen); wächst nur. */
  namedEver?: true;
  /** Stufe der Angestellten, die die Öfen heiß halten (#943): höchste erreichte 0–8, wächst nur und bleibt beim Aufstieg; fehlt bei 0. */
  staff?: number;
  /** Auf diesem Gerät gekaufte Gebäudestufen je Art (#928); bleiben beim Aufstieg; fehlt, wenn keine. */
  levels?: Partial<Record<BuildingId, number>>;
  /** Aus früheren Abschnitten (nach Aufstiegen); fehlt, wenn es keine gab. */
  kept?: Kept;
  /** Zeitspannen, für die dieses Gerät Produktion gutgeschrieben hat (#1354): `[von, bis, Mutscheln]`, die jüngsten `BAKES_KEPT`; fehlt, wenn keine. */
  bakes?: Bake[];
  /** Brezeln, die dieses Gerät für Zeit gutgeschrieben hat, die ein anderes Gerät schon gebacken hatte (#1354); zählt vom Vorrat ab, wächst nur, fehlt bei 0. */
  dup?: number;
}

/** Eine gutgeschriebene Zeitspanne der Produktion: von (ms), bis (ms), Brezeln. */
export type Bake = [from: number, to: number, pretzels: number];

/** So viele Zeitspannen merkt sich ein Kassenbuch für den Abgleich. */
export const BAKES_KEPT = 60;

/**
 * Sauerteig je Gerät (#928). Fortschritt = jetzt − frühestes `started` + Summe `fedMs` − Summe `lostMs`; jede
 * `SOURDOUGH_RIPE_MS` reift ein Ansatz. Alle Zähler wachsen nur (Abgleich: größerer Wert, `started` der frühere).
 */
export interface SourdoughLedger {
  /** Wann dieses Gerät den ersten Ansatz angestellt hat (ms); 0, wenn ein anderes Gerät es tat. */
  started: number;
  /** Durch Füttern gewonnene Reifezeit (ms). */
  fedMs: number;
  /** Zeit, in der der volle Topf nichts nachreifen ließ (ms), beim Ernten festgehalten. */
  lostMs: number;
  /** Geerntete Ansätze (Stück, ohne den Doppelwert der Großvater-Ansätze). */
  harvested: number;
  /** Für Stufen ausgegebene Ansätze. */
  spent: number;
  /** Tage, an denen gefüttert wurde (`JJJJ-MM-TT`), höchstens `FED_DAYS_KEPT`. */
  fed?: string[];
}

export interface BrezelbachState {
  version: typeof STATE_VERSION;
  devices: Record<string, DeviceLedger>;
  /** Kennungen gutgeschriebener Partien, älteste zuerst. */
  credited: string[];
  /** Zeitpunkt (ms) eines „Von vorn beginnen“: Stände mit älterem Zeitpunkt zählen beim Abgleich nicht mehr. */
  resetAt?: number;
}

export function createBrezelbach(): BrezelbachState {
  return { version: STATE_VERSION, devices: {}, credited: [] };
}

/** Ein leeres Dorf, das den Abgleich gewinnt: alle Geräte beginnen von vorn, sobald sie es sehen. */
export function resetBrezelbach(now: number): BrezelbachState {
  return { ...createBrezelbach(), resetAt: Math.max(1, Math.floor(now)) };
}

function emptyLedger(): DeviceLedger {
  return { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
}

/** Kopie des Stands mit (neu angelegtem) Kassenbuch des Geräts, das sich gefahrlos ändern lässt. */
export function withLedger(state: BrezelbachState, deviceId: string): { next: BrezelbachState; ledger: DeviceLedger } {
  const old = state.devices[deviceId] ?? emptyLedger();
  const ledger: DeviceLedger = {
    ...old,
    bought: { ...old.bought },
    days: Object.fromEntries(Object.entries(old.days).map(([day, log]) => [day, { ...log, games: { ...log.games } }])),
    ...(old.guildUntil ? { guildUntil: { ...old.guildUntil } } : {}),
    ...(old.goldenUntil ? { goldenUntil: { ...old.goldenUntil } } : {}),
    ...(old.sourdough ? { sourdough: { ...old.sourdough, ...(old.sourdough.fed ? { fed: [...old.sourdough.fed] } : {}) } } : {}),
    ...(old.levels ? { levels: { ...old.levels } } : {}),
    ...(old.upgrades ? { upgrades: { ...old.upgrades } } : {}),
    ...(old.herald ? { herald: [...old.herald] } : {}),
    ...(old.imports ? { imports: [...old.imports] } : {}),
    ...(old.gamesEver ? { gamesEver: [...old.gamesEver] } : {}),
    ...(old.shop ? { shop: [...old.shop] } : {}),
    ...(old.playSec ? { playSec: old.playSec } : {}),
    ...(old.shopMin ? { shopMin: old.shopMin } : {}),
    ...(old.privileges ? { privileges: { ...old.privileges } } : {}),
    ...(old.xmas ? { xmas: Object.fromEntries(Object.entries(old.xmas).map(([y, l]) => [y, { ...l }])) } : {}),
    ...(old.kept ? { kept: { ...old.kept, bought: { ...old.kept.bought }, upgrades: { ...old.kept.upgrades }, guilds: { ...old.kept.guilds } } } : {}),
  };
  // Ein Gerät, das einen Aufstieg eines anderen Geräts verpasst hat, schließt seinen alten Abschnitt jetzt ab.
  if (rankOfLedger(ledger) < rankOf(state)) startEra(ledger, rankOf(state));
  return { next: { ...state, devices: { ...state.devices, [deviceId]: ledger }, credited: [...state.credited] }, ledger };
}

const allLedgers = (state: BrezelbachState): DeviceLedger[] => Object.values(state.devices);

const rankOfLedger = (l: DeviceLedger): number => l.rank ?? 0;

/** Aktuelle Stufe des Stadtrechts (#843): die höchste, die ein Gerät erreicht hat. */
export function rankOf(state: BrezelbachState): number {
  return Math.min(MAX_ERA, allLedgers(state).reduce((max, l) => Math.max(max, rankOfLedger(l)), 0));
}

/** Kassenbücher des aktuellen Abschnitts: Geräte, die einen Aufstieg verpasst haben, zählen erst nach ihrem Abschluss. */
const ledgers = (state: BrezelbachState): DeviceLedger[] => {
  const rank = rankOf(state);
  return allLedgers(state).filter((l) => rankOfLedger(l) === rank);
};

/** Kassenbücher aller Geräte (nur lesen). */
export const ledgersOf = (state: BrezelbachState): readonly DeviceLedger[] => allLedgers(state);

/** Schließt den bisherigen Abschnitt eines Kassenbuchs ab und beginnt einen neuen auf `rank` (verändert `ledger`). */
function startEra(ledger: DeviceLedger, rank: number): void {
  const kept: Kept = ledger.kept ?? { earned: 0, clicks: 0, bought: {}, upgrades: {}, guilds: {} };
  kept.earned += ledger.earned - (ledger.dup ?? 0);
  kept.clicks += ledger.clicks;
  for (const [id, n] of Object.entries(ledger.bought)) kept.bought[id as BuildingId] = Math.max(kept.bought[id as BuildingId] ?? 0, n ?? 0);
  for (const id of Object.keys(ledger.upgrades ?? {})) kept.upgrades[id] = 1;
  for (const id of Object.keys(ledger.guildUntil ?? {})) kept.guilds[id as GuildId] = 1;
  ledger.kept = kept;
  ledger.earned = 0;
  ledger.spent = 0;
  delete ledger.bakes;
  delete ledger.dup;
  ledger.clicks = 0;
  ledger.bought = {};
  delete ledger.upgrades;
  delete ledger.guildUntil;
  delete ledger.goldenUntil;
  if (rank > 0) ledger.rank = rank;
  else delete ledger.rank;
}

/** Je verdiente Brezeln über alle Geräte und alle Abschnitte. */
export function totalEarned(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + l.earned - (l.dup ?? 0) + (l.kept?.earned ?? 0), 0);
}

/** Brezeln, die im aktuellen Abschnitt gebacken wurden (für den Aufstieg). */
export function eraEarned(state: BrezelbachState): number {
  return ledgers(state).reduce((sum, l) => sum + l.earned - (l.dup ?? 0), 0);
}

/** Vorrat in der Backstube. Kann nach einem Abgleich kurz negativ sein, dann ist Kaufen gesperrt. */
export function balance(state: BrezelbachState): number {
  return ledgers(state).reduce((sum, l) => sum + l.earned - (l.dup ?? 0) - l.spent, 0);
}

/** Geschlungene Brezeln über alle Geräte und Abschnitte. */
export function totalClicks(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + l.clicks + (l.kept?.clicks ?? 0), 0);
}

/** Höchster Bestand einer Gebäudeart, auch aus früheren Abschnitten (für Bewohner und Erfolge). */
export function everOwned(state: BrezelbachState, id: BuildingId): number {
  return allLedgers(state).reduce((sum, l) => sum + Math.max(l.bought[id] ?? 0, l.kept?.bought[id] ?? 0), 0);
}

/** Alle je gekauften Verbesserungen, auch aus früheren Abschnitten. */
export function everUpgrades(state: BrezelbachState): string[] {
  const ids = new Set<string>();
  for (const l of allLedgers(state)) for (const id of [...Object.keys(l.upgrades ?? {}), ...Object.keys(l.kept?.upgrades ?? {})]) ids.add(id);
  return [...ids];
}

/** Hat die Zunft je einen Zunfttag gefeiert (ohne Zunft: irgendeine)? */
export function everGuildDay(state: BrezelbachState, guild?: GuildId): boolean {
  return allLedgers(state).some((l) => {
    const keys = [...Object.keys(l.guildUntil ?? {}), ...Object.keys(l.kept?.guilds ?? {})];
    return guild ? keys.includes(guild) : keys.length > 0;
  });
}

/** Anzahl einer Gebäudeart über alle Geräte. */
export function owned(state: BrezelbachState, id: BuildingId): number {
  return ledgers(state).reduce((sum, l) => sum + (l.bought[id] ?? 0), 0) + (hasPrivilege(state, 'starter-kit') ? (START_KIT[id] ?? 0) : 0) + (hasPrivilege(state, 'starter-kit-2') ? (START_KIT_2[id] ?? 0) : 0);
}

/** Ist das Privileg des Königs gekauft (auf irgendeinem Gerät, auch nach Aufstiegen)? */
export function hasPrivilege(state: BrezelbachState, id: string): boolean {
  return allLedgers(state).some((l) => l.privileges?.[id] === 1);
}

/** Brezeln, die vor den bisherigen Aufstiegen gebacken wurden (alle Geräte). */
export const keptEarned = (state: BrezelbachState): number => allLedgers(state).reduce((sum, l) => sum + (l.kept?.earned ?? 0), 0);

/** Siegel des Stadtrechts (Variante E): Kubikwurzel der vor den Aufstiegen gebackenen Brezeln, je 1e9; jedes gibt +1 % Ertrag. */
export const sealCount = (state: BrezelbachState): number => sealsOfPretzels(keptEarned(state));

/** Siegel, die ein Aufstieg jetzt insgesamt ergäbe. */
export const sealPotential = (state: BrezelbachState): number => sealsOfPretzels(keptEarned(state) + eraEarned(state));

/** Sichtbare Stadtstufe (0–4) nach Siegeln. */
export const stageNow = (state: BrezelbachState): number => stageOfSeals(sealCount(state));

/** Siegel, die der Aufstieg Nr. 1…rank für das Wissen gebracht haben (Wissens-Siegel, nicht die Ertrags-Siegel). */
export function sealsEarned(state: BrezelbachState): number {
  let sum = 0;
  for (let r = 1; r <= rankOf(state); r += 1) sum += sealsFor(r);
  return sum;
}





/** Preis einer Verbesserung (mit „Fleißigen Lehrlingen“ 10 % weniger). */
export function upgradeCost(state: BrezelbachState, upgrade: Upgrade): number {
  return hasPrivilege(state, 'apprentices') ? upgrade.cost * APPRENTICE_DISCOUNT : upgrade.cost;
}

/** Ist die Verbesserung gekauft (auf irgendeinem Gerät)? */
export function hasUpgrade(state: BrezelbachState, id: string): boolean {
  return ledgers(state).some((l) => (l.upgrades?.[id] ?? 0) > 0) || activeSlots(state).includes(id);
}

// ---------------------------------------------------------------- Zutaten vom Hof (H4)

/** Obergrenze der Prozent je Gebäudeart aus dem Hof, damit Brezelbach das Hauptspiel bleibt. */
export const HOF_BOOST_CAP = 20;

/** Dauerhafte Prozent für eine Gebäudeart aus den Zutaten des Hofs (der größte Wert über alle Geräte). */
export function hofBoostPercent(state: BrezelbachState, id: BuildingId): number {
  let best = 0;
  for (const l of allLedgers(state)) best = Math.max(best, l.hofBoost?.[id] ?? 0);
  return Math.min(HOF_BOOST_CAP, best);
}

/** Die Seite trägt die Prozent ein, die der Hof gerade für eine Gebäudeart gibt (nur steigend, höchstens `HOF_BOOST_CAP`). */
export function setHofBoost(state: BrezelbachState, deviceId: string, id: BuildingId, percent: number): BrezelbachState {
  const value = Math.min(HOF_BOOST_CAP, Math.max(0, Math.floor(percent)));
  if (!(value > hofBoostPercent(state, id))) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.hofBoost = { ...(ledger.hofBoost ?? {}), [id]: value };
  return next;
}

/** Die Marken des Hofs (Bitmaske, siehe `HOF_MARKS` im Paket `hof`) über alle Geräte. */
export function hofMarksOf(state: BrezelbachState): number {
  return allLedgers(state).reduce((mask, l) => mask | (l.hofMarks ?? 0), 0);
}

/** Hat der Hof die Marke Nummer `bit`? */
export const hasHofMark = (state: BrezelbachState, bit: number): boolean => (hofMarksOf(state) & (1 << bit)) !== 0;

/** Die Seite trägt neue Marken des Hofs ein (nur ODER, höchstens 6 Bits). */
export function setHofMarks(state: BrezelbachState, deviceId: string, mask: number): BrezelbachState {
  const clean = Math.floor(mask) & 0b111111;
  if (!Number.isFinite(mask) || (hofMarksOf(state) | clean) === hofMarksOf(state)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.hofMarks = (ledger.hofMarks ?? 0) | clean;
  return next;
}

// ---------------------------------------------------------------- Dauerhafte Verbesserungsplätze (#984)

/** So viele Plätze gibt es höchstens (die Entdeckungen „Ehrenplatz I bis III“ im Baum schalten sie frei). */
export const SLOT_MAX = 3;
/** Welche Verbesserungen sich dauerhaft legen lassen. */
export const SLOT_KINDS: readonly string[] = ['click', 'building'];

/** Freigeschaltete Plätze: die Entdeckungen `slot-1` bis `slot-3`. */
export function slotCount(state: BrezelbachState): number {
  let n = 0;
  for (let i = 1; i <= SLOT_MAX; i++) if (allLedgers(state).some((l) => l.privileges?.[`slot-${i}`] === 1)) n += 1;
  return n;
}

/** Die gelegten Verbesserungen (die jüngste Belegung über alle Geräte), höchstens so viele wie freigeschaltete Plätze. */
function activeSlots(state: BrezelbachState): readonly string[] {
  let best: { ids: string[]; at: number } | undefined;
  for (const l of allLedgers(state)) if (l.slots && (!best || l.slots.at > best.at)) best = l.slots;
  if (!best || best.ids.length === 0) return [];
  return best.ids.slice(0, slotCount(state));
}

/** Die dauerhaft gelegten Verbesserungen für die Anzeige. */
export const slottedUpgrades = (state: BrezelbachState): string[] => [...activeSlots(state)];

/** Wurde die Verbesserung je gekauft (in diesem oder einem früheren Abschnitt, auf irgendeinem Gerät)? */
function everBought(state: BrezelbachState, id: string): boolean {
  return allLedgers(state).some((l) => (l.upgrades?.[id] ?? 0) > 0 || (l.kept?.upgrades?.[id] ?? 0) > 0);
}

/** Lässt sich die Verbesserung in einen Platz legen? Nur gekaufte Klick- und Gebäude-Verbesserungen. */
export function slotEligible(state: BrezelbachState, id: string): boolean {
  const u = upgradeById(id);
  return !!u && SLOT_KINDS.includes(u.kind) && everBought(state, id);
}

/** Legt eine Verbesserung in einen freien Platz oder nimmt sie wieder heraus; jederzeit, ohne Kosten und ohne Wartezeit. */
export function toggleSlot(state: BrezelbachState, deviceId: string, id: string, now: number): BrezelbachState {
  const current = [...activeSlots(state)];
  const has = current.includes(id);
  if (!has && (!slotEligible(state, id) || current.length >= slotCount(state))) return state;
  const ids = has ? current.filter((x) => x !== id) : [...current, id];
  const { next, ledger } = withLedger(state, deviceId);
  const at = Math.max(now, ...allLedgers(state).map((l) => (l.slots?.at ?? 0) + 1));
  ledger.slots = { ids, at };
  return next;
}

/** Ertrag eines Stücks einer Gebäudeart mit Verbesserungen, Synergien und Salzglanz (ohne Zunfttag); `glaze` darf vorab berechnet werden. */
export function buildingRate(state: BrezelbachState, id: BuildingId, glaze: number = glazeFactor(state)): number {
  const building = buildingById(id);
  if (!building) return 0;
  let factor = 1;
  let percent = 0;
  let village = 0;
  const leagued = hasPrivilege(state, 'guild-league');
  for (const u of UPGRADES) {
    if (!hasUpgrade(state, u.id)) continue;
    if (u.kind === 'village') {
      village += u.villagePercent ?? 0;
      continue;
    }
    if (u.building === undefined || u.building !== id) continue;
    if (u.kind === 'building') factor *= 2;
    else if (u.source && u.percent) percent += u.percent * owned(state, u.source) * (leagued ? 2 : 1);
  }
  percent += residentPercent(state, id, (source) => owned(state, source)) * (leagued ? 2 : 1);
  percent += hofBoostPercent(state, id);
  return building.rate * factor * (1 + percent / 100) * (1 + village / 100) * glaze * sealFactor(sealCount(state)) * treatFactor(state) * santaFactor(state) * cribFactor(state) * (1 + (LEVEL_PERCENT / 100) * levelOf(state, id)) * (1 + discoveryLevel(state, 'meister-bakery') / 100) * festFactor(state) * maibaumFactor(state) * crownFactor(state, building.guild) * stampBookFactor(bookStampCount(state), boughtUpgradeIds(state));
}

/** Brezeln je Sekunde je Zunft (ohne Zunfttag). */
export function guildProduction(state: BrezelbachState): Record<GuildId, number> {
  const out = Object.fromEntries(GUILDS.map((g) => [g.id, 0])) as Record<GuildId, number>;
  const glaze = glazeFactor(state);
  for (const b of BUILDINGS) out[b.guild] += owned(state, b.id) * buildingRate(state, b.id, glaze);
  return out;
}

/** Bis wann läuft der Zunfttag (ms, über alle Geräte); 0, wenn nie. */
export function guildDayUntil(state: BrezelbachState, guild: GuildId): number {
  return ledgers(state).reduce((max, l) => Math.max(max, l.guildUntil?.[guild] ?? 0), 0);
}

/**
 * Brezeln je Sekunde aus allen Gebäuden. Mit `now` zählen laufende Zunfttage mit (#834), ohne `now` nur der
 * Grundertrag mit Verbesserungen.
 */
export function production(state: BrezelbachState, now?: number): number {
  const perGuild = guildProduction(state);
  // Im Fasching backt der Hof (Narrenhof) immer doppelt, auch ohne Zunfttag.
  const faschingHof = now !== undefined && festDay('fasching', new Date(now)) !== null;
  const sum = GUILDS.reduce((total, g) => total + perGuild[g.id] * (now !== undefined && (guildDayUntil(state, g.id) > now || (faschingHof && g.id === 'court')) ? GUILD_DAY_FACTOR : 1), 0);
  return sum * (now !== undefined ? boostFactor(state, 'glow', now) * (foolRuleIs(now, 'narrenfreiheit') ? 1.25 : 1) : 1);
}

/** Bis wann läuft ein Schub der goldenen Brezel (#925, ms, über alle Geräte); 0, wenn nie. */
export function boostUntil(state: BrezelbachState, kind: GoldenBoost): number {
  return ledgers(state).reduce((max, l) => Math.max(max, l.goldenUntil?.[kind] ?? 0), 0);
}

/** Faktor eines Schubs zum Zeitpunkt `now` (1, wenn er nicht läuft). */
export function boostFactor(state: BrezelbachState, kind: GoldenBoost, now: number): number {
  return boostUntil(state, kind) > now ? BOOST_FACTOR[kind] : 1;
}

/** Startet oder verlängert einen Schub der goldenen Brezel auf diesem Gerät (#925). */
export function startBoost(state: BrezelbachState, deviceId: string, kind: GoldenBoost, now: number): BrezelbachState {
  const until = extendBoost(kind, boostUntil(state, kind), now, (hasPrivilege(state, 'golden-long') ? 1.5 : 1) * (foolRuleIs(now, 'ofenfest') ? 2 : 1));
  const { next, ledger } = withLedger(state, deviceId);
  ledger.goldenUntil = { ...(ledger.goldenUntil ?? {}), [kind]: Math.max(ledger.goldenUntil?.[kind] ?? 0, until) };
  return next;
}

/** Alle Schübe, die gerade laufen, mit ihrem Ende (für Anzeige und Live-Vorrat). */
export function runningBoosts(state: BrezelbachState, now: number): { kind: GoldenBoost; until: number }[] {
  return GOLDEN_BOOSTS.map((kind) => ({ kind, until: boostUntil(state, kind) })).filter((b) => b.until > now);
}

/** Preis für die nächsten `amount` Stück einer Art (geometrische Reihe mit `PRICE_GROWTH`). */
export function priceOf(state: BrezelbachState, id: BuildingId, amount = 1): number {
  const building = buildingById(id);
  if (!building || amount < 1) return 0;
  const start = building.baseCost * PRICE_GROWTH ** owned(state, id);
  return (start * (PRICE_GROWTH ** amount - 1)) / (PRICE_GROWTH - 1);
}

/** Obergrenze für „Max“ beim Mehrfachkauf. */
export const BULK_MAX = 1000;

/** Kaufmenge der Umschaltleiste (#876). */
export type BuyAmount = 1 | 10 | 100 | 'max';

/** Größte Menge n ≥ 0, deren Preis der Vorrat deckt (höchstens `BULK_MAX`). */
export function maxAffordable(state: BrezelbachState, id: BuildingId): number {
  const building = buildingById(id);
  const stock = balance(state);
  if (!building || !(stock > 0)) return 0;
  const start = building.baseCost * PRICE_GROWTH ** owned(state, id);
  let n = Math.floor(Math.log(1 + (stock * (PRICE_GROWTH - 1)) / start) / Math.log(PRICE_GROWTH));
  if (!Number.isFinite(n)) return 0;
  n = Math.min(BULK_MAX, Math.max(0, n));
  // Rundungsfehler der Logarithmen abfangen.
  while (n > 0 && priceOf(state, id, n) > stock) n -= 1;
  while (n < BULK_MAX && priceOf(state, id, n + 1) <= stock) n += 1;
  return n;
}

/** Wie viele Stück gekauft werden: bei „Max“ so viele wie möglich (0, wenn nicht einmal eines reicht). */
export function resolveAmount(state: BrezelbachState, id: BuildingId, amount: BuyAmount): number {
  return amount === 'max' ? maxAffordable(state, id) : amount;
}

export function canBuy(state: BrezelbachState, id: BuildingId, amount = 1): boolean {
  return Number.isInteger(amount) && amount >= 1 && buildingById(id) !== undefined && balance(state) >= priceOf(state, id, amount);
}

/** Kauft `amount` Stück auf diesem Gerät. Reicht der Vorrat nicht, bleibt der Stand unverändert. */
export function buy(state: BrezelbachState, deviceId: string, id: BuildingId, amount = 1): BrezelbachState {
  if (!canBuy(state, id, amount)) return state;
  const price = priceOf(state, id, amount);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += price;
  ledger.bought[id] = (ledger.bought[id] ?? 0) + amount;
  return next;
}

/** Brezeln, die ein Klick jetzt bringt (#880): Grundwert mal Klick-Verbesserungen plus Anteil an der Produktion. */
export function clickValue(state: BrezelbachState, now?: number): number {
  let base = CLICK_VALUE;
  let percent = (hasPrivilege(state, 'royal-hand') ? 2 : 0) + (hasPrivilege(state, 'click-master') ? 3 : 0) + (now !== undefined && foolRuleIs(now, 'klick-wiegt') ? 10 : 0);
  for (const u of UPGRADES) {
    if (u.kind !== 'click' || !hasUpgrade(state, u.id)) continue;
    base *= u.clickBase ?? 1;
    percent += u.clickPercent ?? 0;
  }
  const value = base + (percent > 0 ? (production(state, now) * percent) / 100 : 0);
  return value * (now !== undefined ? boostFactor(state, 'hands', now) : 1);
}

/** Eine Brezel schlingen. Mit `now` zählen laufende Zunfttage beim Klickwert mit. */
export function click(state: BrezelbachState, deviceId: string, now?: number): BrezelbachState {
  const value = clickValue(state, now);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.earned += value;
  ledger.clicks += 1;
  return next;
}

export interface TickResult {
  state: BrezelbachState;
  /** Gutgeschriebene Brezeln. */
  gained: number;
  /** Sekunden, in denen die Öfen etwas gebacken haben (bis sie erkaltet sind, #943). */
  seconds: number;
  /** Sind die Öfen in der Pause ganz erkaltet? */
  capped: boolean;
}

/** So weit darf ein Zeitstempel eines anderen Geräts der eigenen Uhr vorausgehen, ohne als „Zukunft“ zu gelten. */
export const FUTURE_TICK_TOLERANCE_MS = 60_000;

/**
 * Jüngster Zeitstempel aller Geräte, **ohne** solche aus der Zukunft (mehr als eine Minute nach `now`): Ein Gerät mit falscher
 * Uhr oder ein Besuch mit Testdatum darf sonst alles Backen anhalten, weil `tick` nichts mehr gutschreibt und die Anzeige
 * jede Sekunde auf den alten Stand zurückfällt.
 */
export function lastTickAt(state: BrezelbachState, now: number): number {
  const limit = now + FUTURE_TICK_TOLERANCE_MS;
  // Auch das Ende der zuletzt gutgeschriebenen Zeitspanne zählt: Stellt jemand die Uhr zurück und wieder vor, darf dieselbe Zeit nicht erneut als Abwesenheit gutgeschrieben werden.
  return allLedgers(state).reduce((max, l) => {
    const baked = l.bakes?.reduce((m, bake) => (bake[1] <= limit ? Math.max(m, bake[1]) : m), 0) ?? 0;
    return Math.max(max, l.lastTick <= limit ? l.lastTick : 0, baked);
  }, 0);
}

/**
 * Schreibt die Produktion seit dem letzten Zeitpunkt gut – im laufenden Betrieb (jede Sekunde) wie nach einer Pause.
 * Gerechnet wird ab dem jüngsten `lastTick` **aller** Geräte, damit dieselbe Zeit nicht auf zwei Geräten zählt.
 * Beim allerersten Aufruf wird nur die Uhr gestellt.
 */
/** Hängt eine Zeitspanne an (lückenlos anschließende werden verlängert) und kürzt auf die jüngsten `BAKES_KEPT`. */
function addBake(bakes: Bake[] | undefined, from: number, to: number, pretzels: number): Bake[] {
  const list = (bakes ?? []).map((b): Bake => [b[0], b[1], b[2]]);
  const lastBake = list[list.length - 1];
  if (lastBake && lastBake[1] === from) {
    lastBake[1] = to;
    lastBake[2] += pretzels;
  } else list.push([from, to, pretzels]);
  return list.slice(-BAKES_KEPT);
}

export function tick(state: BrezelbachState, deviceId: string, now: number): TickResult {
  const last = lastTickAt(state, now);
  const { next, ledger } = withLedger(state, deviceId);
  // Eine Uhr in der Zukunft (Testdatum, vorgehende Uhr, Gerät mit falscher Zeit) darf den Takt nicht festhalten: Der eigene
  // Zeitstempel springt dann auf die Gegenwart zurück, statt für immer vorauszuliegen.
  ledger.lastTick = ledger.lastTick > now + FUTURE_TICK_TOLERANCE_MS ? now : Math.max(ledger.lastTick, now);
  // Dorfgeburtstag (#938): der erste Besuch hält den Geburtstag des Dorfs fest.
  if (bornOf(state) <= 0) ledger.born = now;
  // Sauerteig (#928): Ab der Million stellt das erste Gerät, das hier vorbeikommt, den Ansatz an.
  if (sourdoughStarted(state) <= 0 && totalEarned(state) >= SOURDOUGH_UNLOCK) ledger.sourdough = { ...emptySourdough(), ...ledger.sourdough, started: now };
  if (last <= 0 || now <= last) return { state: next, gained: 0, seconds: 0, capped: false };
  const gap = now - last;
  const level = staffLevel(state);
  const nightWatch = hasPrivilege(state, 'night-watch');
  // Die Öfen kühlen ab (#943), Zunfttage und die Ofenglut (#925) zählen nur, soweit sie in die Lücke fallen: Die Lücke wird
  // an jedem Wechsel geteilt, in jedem Stück gilt ein fester Ertrag.
  const perGuild = guildProduction(state);
  const guildEnds = GUILDS.map((g) => guildDayUntil(state, g.id));
  const glowEnd = boostUntil(state, 'glow');
  const cooling = awayBoundaries(level).map((b) => last + b);
  const cuts = [...new Set([last, now, glowEnd, ...guildEnds, ...cooling].filter((t) => t >= last && t <= now))].sort((a, b) => a - b);
  let gained = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const from = cuts[i]!;
    const to = cuts[i + 1]!;
    const mid = (from + to) / 2;
    // Nachtwächter (#941): Der Mehrertrag eines Zunfttags kühlt in der Abwesenheit nicht ab.
    const cooling = awayFactorAt(level, mid - last);
    const base = GUILDS.reduce((sum, g) => sum + perGuild[g.id], 0);
    const guildExtra = GUILDS.reduce((sum, g, k) => sum + (guildEnds[k]! > mid ? perGuild[g.id] * (GUILD_DAY_FACTOR - 1) : 0), 0);
    const rate = (base * cooling + guildExtra * (nightWatch ? 1 : cooling)) * (glowEnd > mid ? BOOST_FACTOR.glow : 1);
    gained += (rate * (to - from)) / 1000;
  }
  // Narrenfreiheit (#936): Der Mehrertrag des Tages gilt für die ganze Lücke bis jetzt.
  if (foolRuleIs(now, 'narrenfreiheit')) gained *= 1.25;
  ledger.earned += gained;
  if (gained > 0) ledger.bakes = addBake(ledger.bakes, last, now, gained);
  // Schreibstube (#941): Das Kloster forscht Wissen, solange die Öfen noch etwas backen.
  ledger.knowledge = (ledger.knowledge ?? 0) + scriptoriumRate(state) * awayWarmMs(level, gap) / 1000;
  // Warme Öfen (#941): Wer nach mindestens einer Stunde zurückkommt, bekommt eine Minute Ofenglut.
  if (hasPrivilege(state, 'warm-ovens') && gap >= 3600_000) ledger.goldenUntil = { ...(ledger.goldenUntil ?? {}), glow: Math.max(ledger.goldenUntil?.glow ?? 0, now + GLOW_MS_WARM) };
  return { state: next, gained, seconds: awayWarmMs(level, gap) / 1000, capped: gap > awayWarmMs(level, gap) };
}

/** Tagesschlüssel `JJJJ-MM-TT` in der Ortszeit des Geräts. */
export function dayKey(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Gutgeschriebene Backzeit an einem Tag über alle Geräte (Sekunden). */
export function secondsOn(state: BrezelbachState, day: string): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.days[day]?.seconds ?? 0), 0);
}

/** Partien eines Spiels an einem Tag über alle Geräte. */
export function gamesOn(state: BrezelbachState, day: string, gameId: string): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.days[day]?.games[gameId] ?? 0), 0);
}

/** Partien je Spiel an einem Tag über alle Geräte. */
export function gamesOfDay(state: BrezelbachState, day: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of allLedgers(state)) for (const [id, n] of Object.entries(l.days[day]?.games ?? {})) out[id] = (out[id] ?? 0) + n;
  return out;
}

/** Wurde dieser Spielstand des alten Emoji Clickers schon übernommen (auf irgendeinem Gerät)? */
export function hasImported(state: BrezelbachState, id: string): boolean {
  return allLedgers(state).some((l) => l.imports?.includes(id));
}

/** Schreibt das Startguthaben aus dem alten Emoji Clicker gut (#847), einmal je Spielstand und Pass. */
export function importStart(state: BrezelbachState, deviceId: string, id: string, amount: number): BrezelbachState {
  if (hasImported(state, id) || !Number.isFinite(amount) || amount < 1) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.earned += amount;
  ledger.imports = [...new Set([...(ledger.imports ?? []), id])].slice(-IMPORTS_KEPT);
  return next;
}

/** So viele übernommene Spielstände merkt sich ein Kassenbuch. */
export const IMPORTS_KEPT = 10;

/** So viele Spiel-ids merkt sich ein Kassenbuch für „verschiedene Spiele je gespielt“. */
export const GAMES_EVER_LIMIT = 200;

/** Abgeholte Tagesaufträge des Ausrufers insgesamt (#881), auch aus alten Ständen ohne Zähler. */
export function heraldTotal(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + Math.max(l.heraldCount ?? 0, l.herald?.length ?? 0), 0);
}

/** Spiel-ids, für die je Backzeit gebucht wurde (alle Geräte, auch aus dem Tagesbuch alter Stände). */
export function gamesEverOf(state: BrezelbachState): string[] {
  const ids = new Set<string>();
  for (const l of allLedgers(state)) {
    for (const id of l.gamesEver ?? []) ids.add(id);
    for (const log of Object.values(l.days)) for (const id of Object.keys(log.games)) ids.add(id);
  }
  return [...ids].sort();
}

/** Goldene Brezeln, die an einem Tag über alle Geräte abgeholt wurden (#883). */
export function goldenToday(state: BrezelbachState, day: string): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.days[day]?.golden ?? 0), 0);
}

/** Goldene Brezeln insgesamt (Lebenszähler über alle Geräte). */
export function goldenTotal(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.goldenCount ?? 0), 0);
}

/** Bucht eine goldene Brezel (#883): Brezeln, Tageszähler, Lebenszähler. Die Backzeit der Tagesration bleibt unberührt. */
export function bookGolden(state: BrezelbachState, deviceId: string, day: string, pretzels: number): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.golden = (log.golden ?? 0) + 1;
  ledger.days[day] = log;
  ledger.days = pruneDays(ledger.days);
  ledger.earned += pretzels;
  ledger.goldenCount = (ledger.goldenCount ?? 0) + 1;
  return next;
}

/** Wurde der Tagesauftrag des Ausrufers an diesem Tag schon abgeholt (auf irgendeinem Gerät)? */
export function heraldDone(state: BrezelbachState, day: string): boolean {
  return allLedgers(state).some((l) => l.herald?.includes(day));
}

/** Bucht die Festbrezeln des Tagesauftrags (#844): einmal je Tag, die Backzeit zählt zur Tagesration. */
export function bookHerald(state: BrezelbachState, deviceId: string, day: string, seconds: number, pretzels: number): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += seconds;
  ledger.playSec = (ledger.playSec ?? 0) + seconds;
  ledger.knowledge = (ledger.knowledge ?? 0) + knowledgeForSeconds(state, seconds);
  ledger.days[day] = log;
  ledger.days = pruneDays(ledger.days);
  ledger.earned += pretzels;
  ledger.heraldCount = Math.max(ledger.heraldCount ?? 0, ledger.herald?.length ?? 0) + 1;
  ledger.herald = pruneHerald([...(ledger.herald ?? []), day]);
  return next;
}

/** Behält nur die jüngsten `DAYS_KEPT` Tage, ohne doppelte. */
export function pruneHerald(days: readonly string[]): string[] {
  return [...new Set(days)].sort().slice(-DAYS_KEPT);
}

/** Bucht eine Gutschrift aus Backzeit ins Kassenbuch des Geräts (für `applyReward`). */
export function bookReward(
  state: BrezelbachState,
  deviceId: string,
  entry: { sessionId: string; gameId: string; seconds: number; pretzels: number; now: number },
): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const day = dayKey(entry.now);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += entry.seconds;
  ledger.playSec = (ledger.playSec ?? 0) + entry.seconds;
  ledger.knowledge = (ledger.knowledge ?? 0) + knowledgeForSeconds(state, entry.seconds, entry.now);
  log.games[entry.gameId] = (log.games[entry.gameId] ?? 0) + 1;
  ledger.days[day] = log;
  ledger.earned += entry.pretzels;
  ledger.days = pruneDays(ledger.days);
  ledger.gamesEver = [...new Set([...(ledger.gamesEver ?? []), entry.gameId])].sort().slice(0, GAMES_EVER_LIMIT);
  next.credited = [...next.credited.filter((id) => id !== entry.sessionId), entry.sessionId].slice(-CREDITED_LIMIT);
  return next;
}

/**
 * Bucht einen Backzeit-Gutschein aus den Hausaufträgen (`applyChoreReward`): Backzeit zählt zur Tagesration und bringt
 * Wissen wie eine Partie, zählt aber nicht als gespieltes Spiel (kein Eintrag in `games`/`gamesEver`, also keine
 * Wirkung auf Ausrufer-Aufträge, Abwechslung oder Erfolge).
 */
export function bookChore(state: BrezelbachState, deviceId: string, entry: { sessionId: string; seconds: number; pretzels: number; now: number }): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const day = dayKey(entry.now);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += entry.seconds;
  ledger.playSec = (ledger.playSec ?? 0) + entry.seconds;
  ledger.knowledge = (ledger.knowledge ?? 0) + knowledgeForSeconds(state, entry.seconds, entry.now);
  ledger.days[day] = log;
  ledger.earned += entry.pretzels;
  ledger.days = pruneDays(ledger.days);
  next.credited = [...next.credited.filter((id) => id !== entry.sessionId), entry.sessionId].slice(-CREDITED_LIMIT);
  return next;
}

/** Behält nur die jüngsten `DAYS_KEPT` Tage. */
export function pruneDays(days: Record<string, DayLog>): Record<string, DayLog> {
  const keep = Object.keys(days).sort().slice(-DAYS_KEPT);
  return Object.fromEntries(keep.map((day) => [day, days[day]!]));
}

/** Startet oder verlängert den Zunfttag einer Zunft auf diesem Gerät (#834). */
export function startGuildDay(state: BrezelbachState, deviceId: string, guild: GuildId, now: number): BrezelbachState {
  const until = extendGuildDay(guildDayUntil(state, guild), now, guildDayLength(state) * (foolRuleIs(now, 'zunft-trubel') ? 2 : 1), hasPrivilege(state, 'guild-cap') ? GUILD_DAY_MAX_AHEAD_MS + 3600_000 : GUILD_DAY_MAX_AHEAD_MS);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.guildUntil = { ...(ledger.guildUntil ?? {}), [guild]: Math.max(ledger.guildUntil?.[guild] ?? 0, until) };
  return next;
}

/** Fortschritt, an dem die Schwelle einer Verbesserung gemessen wird (je nach Art Stück oder Klicks). */
export function unlockProgress(state: BrezelbachState, upgrade: Upgrade): number {
  if (upgrade.kind === 'click') return totalClicks(state);
  if (upgrade.kind === 'village') return eraEarned(state);
  if (upgrade.kind === 'hinze') return bookStampCount(state);
  return upgrade.building ? owned(state, upgrade.building) : 0;
}

/** Ist die Verbesserung freigeschaltet (genug Gebäude bzw. Klicks) und noch nicht gekauft? */
export function upgradeAvailable(state: BrezelbachState, upgrade: Upgrade): boolean {
  return !hasUpgrade(state, upgrade.id) && unlockProgress(state, upgrade) >= upgrade.threshold;
}

export function canBuyUpgrade(state: BrezelbachState, id: string): boolean {
  const upgrade = upgradeById(id);
  return upgrade !== undefined && upgradeAvailable(state, upgrade) && balance(state) >= upgradeCost(state, upgrade);
}

/**
 * Kauft eine Verbesserung auf diesem Gerät. Kaufen zwei Geräte dieselbe gleichzeitig, wirkt sie einmal und beide
 * Preise sind bezahlt – ein seltener Fall, den der Abgleich nicht rückgängig machen kann.
 */
export function buyUpgrade(state: BrezelbachState, deviceId: string, id: string): BrezelbachState {
  if (!canBuyUpgrade(state, id)) return state;
  const upgrade = upgradeById(id)!;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += upgradeCost(state, upgrade);
  ledger.upgrades = { ...(ledger.upgrades ?? {}), [id]: 1 };
  return next;
}

/** Kann Brezelbach in die nächste Stufe aufsteigen? */
export function canRise(state: BrezelbachState): boolean {
  return rankOf(state) < MAX_ERA && sealPotential(state) > sealCount(state);
}

/**
 * Stadtrecht (#843): Brezelbach steigt auf. Vorrat, Gebäude und Verbesserungen beginnen neu, jeder Ertrag backt dauerhaft
 * mehr, und zum Brezelfest feiern alle Zünfte einen Zunfttag. Bewohner, Stempel und das Tagesbuch bleiben.
 */
export function rise(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  if (!canRise(state)) return state;
  const rank = rankOf(state) + 1;
  const fest = hasPrivilege(state, 'long-fest');
  const { next, ledger } = withLedger(state, deviceId);
  startEra(ledger, rank);
  ledger.guildUntil = Object.fromEntries(GUILDS.map((g) => [g.id, now + (fest ? 2 * GUILD_DAY_MS : GUILD_DAY_MS)])) as Partial<Record<GuildId, number>>;
  return next;
}

/** Behält nur die jüngsten `XMAS_YEARS_KEPT` Jahre. */
export function pruneXmas(xmas: Record<string, XmasLog>): Record<string, XmasLog> {
  const keep = Object.keys(xmas).sort().slice(-XMAS_YEARS_KEPT);
  return Object.fromEntries(keep.map((y) => [y, xmas[y]!]));
}

/** Türchen und Feste eines Saisonjahrs über alle Geräte (Bits vereinigt). */
export function xmasOf(state: BrezelbachState, year: number): XmasLog {
  const log: XmasLog = { doors: 0, feasts: 0 };
  for (const l of allLedgers(state)) {
    const x = l.xmas?.[String(year)];
    if (x) {
      log.doors |= x.doors;
      log.feasts |= x.feasts;
    }
  }
  return log;
}

/** Bucht Türchen/Feste mit Backzeit und Festbrezeln (wie der Tagesauftrag: die Backzeit zählt zur Tagesration). */
export function bookXmas(state: BrezelbachState, deviceId: string, year: number, bits: Partial<XmasLog>, day: string, seconds: number, pretzels: number): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += seconds;
  ledger.playSec = (ledger.playSec ?? 0) + seconds;
  ledger.days[day] = log;
  ledger.days = pruneDays(ledger.days);
  ledger.earned += pretzels;
  const old = ledger.xmas?.[String(year)] ?? { doors: 0, feasts: 0 };
  ledger.xmas = pruneXmas({ ...(ledger.xmas ?? {}), [String(year)]: { doors: old.doors | (bits.doors ?? 0), feasts: old.feasts | (bits.feasts ?? 0) } });
  return next;
}

/** Gesammeltes Weihnachtsgebäck über alle Geräte (Bits vereinigt). */
export function treatsOf(state: BrezelbachState): number {
  return allLedgers(state).reduce((bits, l) => bits | ((l.treats ?? 0) & TREAT_BITS), 0);
}

export const hasTreat = (state: BrezelbachState, id: string): boolean => {
  const treat = treatById(id);
  return treat !== undefined && (treatsOf(state) & treat.bit) !== 0;
};

/** Zahl der gesammelten Sorten. */
export const treatCount = (state: BrezelbachState): number => TREATS.filter((t) => (treatsOf(state) & t.bit) !== 0).length;

/** Ertragsfaktor der Sammlung: 1 % je Sorte auf alle Gebäude. */
export function treatFactor(state: BrezelbachState): number {
  return 1 + (TREAT_PERCENT / 100) * treatCount(state);
}

/** Preis einer Sorte: Minuten der eigenen Produktion (ohne Zunfttag), mindestens der Sockelpreis. */
export function treatCost(state: BrezelbachState, treat: Treat): number {
  return Math.ceil(Math.max(treat.floor, production(state) * treat.minutes * 60));
}

/** Kann die Sorte jetzt gekauft werden (Saison, noch nicht gesammelt, genug Brezeln)? */
export function canBuyTreat(state: BrezelbachState, now: number, id: string): boolean {
  const treat = treatById(id);
  return treat !== undefined && eventFor(new Date(now)) !== null && !hasTreat(state, id) && balance(state) >= treatCost(state, treat);
}

/** Kauft eine Sorte Weihnachtsgebäck auf diesem Gerät; sie bleibt für immer. */
export function buyTreat(state: BrezelbachState, deviceId: string, now: number, id: string): BrezelbachState {
  if (!canBuyTreat(state, now, id)) return state;
  const treat = treatById(id)!;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += treatCost(state, treat);
  ledger.treats = (ledger.treats ?? 0) | treat.bit;
  return next;
}

/** Die meisten Türchen, die in einem Saisonjahr geöffnet wurden (für Stempel). */
export function xmasBestDoors(state: BrezelbachState): number {
  const years = new Set(allLedgers(state).flatMap((l) => Object.keys(l.xmas ?? {})));
  let best = 0;
  for (const y of years) {
    const bits = xmasOf(state, Number(y)).doors;
    let n = 0;
    for (let door = 0; door < 24; door += 1) if (bits & (1 << door)) n += 1;
    best = Math.max(best, n);
  }
  return best;
}

/** Wie viele Feste (Nikolaustag, Neujahrsbrezel) wurden je gefeiert, über alle Jahre? */
export function xmasFeastsEver(state: BrezelbachState): number {
  const years = new Set(allLedgers(state).flatMap((l) => Object.keys(l.xmas ?? {})));
  let n = 0;
  for (const y of years) {
    const f = xmasOf(state, Number(y)).feasts;
    n += (f & 1 ? 1 : 0) + (f & 2 ? 1 : 0);
  }
  return n;
}

/** Höchste erreichte Stufe des Nikolaus über alle Geräte (0 bis 8). */
export function santaOf(state: BrezelbachState): number {
  return Math.min(SANTA_MAX, allLedgers(state).reduce((max, l) => Math.max(max, Math.floor(l.santa ?? 0)), 0));
}

/** Ertragsfaktor des Nikolaus auf alle Gebäude. */
export const santaFactor = (state: BrezelbachState): number => 1 + santaPercent(santaOf(state)) / 100;

/** Preis der nächsten Stufe; `null`, wenn die Endstufe erreicht ist. */
export function santaCost(state: BrezelbachState): number | null {
  const next = santaStep(santaOf(state) + 1);
  return next ? Math.ceil(Math.max(next.floor, production(state) * next.minutes * 60)) : null;
}

/** Kann die nächste Stufe jetzt gekauft werden (Saison, nicht am Ende, genug Brezeln)? */
export function canBuySanta(state: BrezelbachState, now: number): boolean {
  const cost = santaCost(state);
  return cost !== null && eventFor(new Date(now)) !== null && balance(state) >= cost;
}

/** Kauft die nächste Stufe des Nikolaus auf diesem Gerät; sie bleibt für immer. */
export function buySanta(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  if (!canBuySanta(state, now)) return state;
  const cost = santaCost(state)!;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += cost;
  ledger.santa = santaOf(state) + 1;
  return next;
}

/** Höchste Zahl gemerkter Teile je Kassenbuch (es gibt weniger als 100 Teile im Laden). */
export const SHOP_OWNED_LIMIT = 120;

/** Gekaufte Teile der Spielfigur über alle Geräte und Abschnitte (#1603). */
export const shopOwned = (state: BrezelbachState): ReadonlySet<string> => new Set(allLedgers(state).flatMap((l) => l.shop ?? []));

/** Erspielte Backzeit in Minuten über alle Geräte; ältere Stände ohne Zähler zählen ihr Tagesbuch. */
export function backzeitEarnedMinutes(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + Math.max(l.playSec ?? 0, Object.values(l.days).reduce((s2, d) => s2 + d.seconds, 0)), 0) / 60;
}

/** Minuten Backzeit, die der Laden bisher gekostet hat (alle Geräte). */
export const backzeitSpentMinutes = (state: BrezelbachState): number => allLedgers(state).reduce((sum, l) => sum + (l.shopMin ?? 0), 0);

/** Backzeit-Konto: erspielte Minuten abzüglich dessen, was im Laden ausgegeben wurde. Der Laden kostet keine Brezeln. */
export const backzeitAccount = (state: BrezelbachState): number => Math.max(0, Math.floor(backzeitEarnedMinutes(state) - backzeitSpentMinutes(state) + 1e-6));

/** Reicht das Backzeit-Konto für ein Teil von `minutes` Minuten? */
export const canBuyShop = (state: BrezelbachState, minutes: number): boolean => backzeitAccount(state) >= minutes;

/** Merkt ein Teil als gehörend (Wertmarke, Geschenk); ohne Kosten. Doppeltes ändert nichts. */
export function grantShop(state: BrezelbachState, deviceId: string, key: string): BrezelbachState {
  if (shopOwned(state).has(key)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.shop = [...(ledger.shop ?? []), key].slice(-SHOP_OWNED_LIMIT);
  return next;
}

/** Kauft ein Teil mit Backzeit: bucht die Minuten vom Konto und merkt das Teil im selben Kassenbuch; ohne genug Backzeit oder bei Besitz bleibt alles, wie es ist. */
export function buyShop(state: BrezelbachState, deviceId: string, key: string, minutes: number): BrezelbachState {
  if (shopOwned(state).has(key) || !canBuyShop(state, minutes)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.shopMin = (ledger.shopMin ?? 0) + minutes;
  ledger.shop = [...(ledger.shop ?? []), key].slice(-SHOP_OWNED_LIMIT);
  return next;
}

/** Gefundene Krippenfiguren über alle Geräte (Bits vereinigt). */
export const cribOf = (state: BrezelbachState): number => allLedgers(state).reduce((bits, l) => bits | ((l.crib ?? 0) & CRIB_BITS), 0);

/** Abgeholte Sterne von Bethlehem an einem Tag (über alle Geräte, der größte Zähler je Gerät zählt). */
export const starsOn = (state: BrezelbachState, day: string): number => allLedgers(state).reduce((sum, l) => sum + (l.days[day]?.stars ?? 0), 0);

/** Sterne, die über alle Geräte je abgeholt wurden. */
export const starsTotal = (state: BrezelbachState): number => allLedgers(state).reduce((sum, l) => sum + (l.starCount ?? 0), 0);

/** Bucht einen Stern: Backzeit zählt zur Tagesration, Festbrezeln, eventuell eine Krippenfigur (`figureBit`). */
export function bookStar(state: BrezelbachState, deviceId: string, day: string, seconds: number, pretzels: number, figureBit: number): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += seconds;
  ledger.playSec = (ledger.playSec ?? 0) + seconds;
  log.stars = (log.stars ?? 0) + 1;
  ledger.days[day] = log;
  ledger.days = pruneDays(ledger.days);
  ledger.earned += pretzels;
  ledger.starCount = (ledger.starCount ?? 0) + 1;
  if (figureBit) ledger.crib = (ledger.crib ?? 0) | figureBit;
  return next;
}

/** Zahl der gefundenen Krippenfiguren. */
export const cribCount = (state: BrezelbachState): number => CRIB_FIGURES.filter((f) => (cribOf(state) & f.bit) !== 0).length;

/** Ertragsfaktor der Krippe: 1 % je gefundener Figur auf alle Gebäude (W8). */
export const cribFactor = (state: BrezelbachState): number => 1 + (CRIB_PERCENT / 100) * cribCount(state);

/* ---------- Sauerteig und Gebäudestufen (#928) ---------- */

const emptySourdough = (): SourdoughLedger => ({ started: 0, fedMs: 0, lostMs: 0, harvested: 0, spent: 0 });

const sumSourdough = (state: BrezelbachState, key: 'fedMs' | 'lostMs' | 'harvested' | 'spent'): number =>
  allLedgers(state).reduce((sum, l) => sum + (l.sourdough?.[key] ?? 0), 0);

/** Wann der erste Ansatz angestellt wurde (ms, das früheste Gerät); 0, wenn noch keiner. */
export function sourdoughStarted(state: BrezelbachState): number {
  return allLedgers(state).reduce((min, l) => {
    const t = l.sourdough?.started ?? 0;
    return t > 0 && (min === 0 || t < min) ? t : min;
  }, 0);
}

/** Ist der Sauerteig angestellt? */
export const sourdoughActive = (state: BrezelbachState): boolean => sourdoughStarted(state) > 0;

/** Gesamte Reifezeit seit dem Anstellen (ms). */
export function sourdoughProgress(state: BrezelbachState, now: number): number {
  const started = sourdoughStarted(state);
  if (started <= 0) return 0;
  return Math.max(0, now - started + sumSourdough(state, 'fedMs') - sumSourdough(state, 'lostMs'));
}

/** Geerntete Ansätze insgesamt (Stück). */
export const sourdoughHarvested = (state: BrezelbachState): number => sumSourdough(state, 'harvested');

/** Reife Ansätze im Topf (0 … `jarSize`). */
export function jarCount(state: BrezelbachState, now: number): number {
  if (!sourdoughActive(state)) return 0;
  const ripe = Math.floor(sourdoughProgress(state, now) / SOURDOUGH_RIPE_MS) - sourdoughHarvested(state);
  return Math.max(0, Math.min(jarSize(state), ripe));
}

/** Wie weit der laufende Ansatz ist (0..1); 1, wenn der Topf voll ist; 0 ohne Sauerteig. */
export function ripeShare(state: BrezelbachState, now: number): number {
  if (!sourdoughActive(state)) return 0;
  const jar = jarCount(state, now);
  if (jar >= jarSize(state)) return 1;
  const partial = sourdoughProgress(state, now) - (sourdoughHarvested(state) + jar) * SOURDOUGH_RIPE_MS;
  return Math.max(0, Math.min(1, partial / SOURDOUGH_RIPE_MS));
}

/** Bis der nächste Ansatz reif ist (ms); `null` ohne Sauerteig oder bei vollem Topf. */
export function nextRipeIn(state: BrezelbachState, now: number): number | null {
  if (!sourdoughActive(state) || jarCount(state, now) >= jarSize(state)) return null;
  return Math.max(0, Math.round((1 - ripeShare(state, now)) * SOURDOUGH_RIPE_MS));
}

/** Ansätze, die für Stufen bereitstehen (Großvater-Ansätze zählen doppelt). */
export function sourdoughBalance(state: BrezelbachState): number {
  return sourdoughUnits(sourdoughHarvested(state)) - sumSourdough(state, 'spent');
}

/** Erntet alle reifen Ansätze aus dem Topf; gibt den Stand und den Wert der Ernte zurück. */
export function harvestSourdough(state: BrezelbachState, deviceId: string, now: number): { state: BrezelbachState; units: number; count: number } {
  const count = jarCount(state, now);
  if (count <= 0) return { state, units: 0, count: 0 };
  const before = sourdoughHarvested(state);
  // War der Topf voll, hat die Zeit darüber hinaus nichts reifen lassen: sie zählt nicht weiter.
  const over = count >= jarSize(state) ? sourdoughProgress(state, now) - (before + jarSize(state)) * SOURDOUGH_RIPE_MS : 0;
  const { next, ledger } = withLedger(state, deviceId);
  const dough = { ...emptySourdough(), ...ledger.sourdough };
  dough.harvested += count;
  if (over > 0) dough.lostMs += over;
  ledger.sourdough = dough;
  return { state: next, units: sourdoughUnits(before + count) - sourdoughUnits(before), count };
}

/** Wurde an diesem Tag schon gefüttert (auf irgendeinem Gerät)? */
export function fedOn(state: BrezelbachState, day: string): boolean {
  return allLedgers(state).some((l) => l.sourdough?.fed?.includes(day));
}

/**
 * Füttert den Sauerteig (#928): einmal je Tag, bei der ersten gewerteten Partie oder Lernrunde. Ohne Sauerteig, bei vollem
 * Topf oder wenn heute schon gefüttert wurde, bleibt der Stand unverändert (das Füttern des Tages bleibt dann frei).
 */
export function feedSourdough(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  const day = dayKey(now);
  if (!sourdoughActive(state) || fedOn(state, day) || jarCount(state, now) >= jarSize(state)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  const dough = { ...emptySourdough(), ...ledger.sourdough };
  dough.fedMs += SOURDOUGH_FEED_MS * (foolRuleIs(now, 'sauerteig-eile') ? 2 : 1);
  dough.fed = [...(dough.fed ?? []), day].sort().slice(-FED_DAYS_KEPT);
  ledger.sourdough = dough;
  return next;
}

/** Stufe einer Gebäudeart (0 … `LEVEL_MAX`), Summe über alle Geräte. */
export function levelOf(state: BrezelbachState, id: BuildingId): number {
  return Math.min(LEVEL_MAX, allLedgers(state).reduce((sum, l) => sum + (l.levels?.[id] ?? 0), 0));
}

/** Kann die Gebäudeart jetzt eine Stufe aufsteigen? */
export function canLevelUp(state: BrezelbachState, id: BuildingId): boolean {
  const level = levelOf(state, id);
  return buildingById(id) !== undefined && level < LEVEL_MAX && sourdoughBalance(state) >= levelCost(level + 1);
}

/** Hebt eine Gebäudeart um eine Stufe (kostet `levelCost` Ansätze); ohne genug Ansätze bleibt der Stand gleich. */
export function levelUp(state: BrezelbachState, deviceId: string, id: BuildingId): BrezelbachState {
  if (!canLevelUp(state, id)) return state;
  const cost = levelCost(levelOf(state, id) + 1);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.sourdough = { ...emptySourdough(), ...ledger.sourdough, spent: (ledger.sourdough?.spent ?? 0) + cost };
  ledger.levels = { ...(ledger.levels ?? {}), [id]: (ledger.levels?.[id] ?? 0) + 1 };
  return next;
}

/* ---------- Angestellte halten die Öfen heiß (#943) ---------- */

/** Stufe der Angestellten (0 … 8), die höchste, die ein Gerät erreicht hat – gilt für alle Geräte und über Aufstiege. */
export function staffLevel(state: BrezelbachState): number {
  const hired = allLedgers(state).reduce((max, l) => Math.max(max, l.staff ?? 0), 0);
  // Die Kette „Holz für die Öfen“ (#941): `oven-1` … `oven-8` stellen die Angestellten der Stufe 1 … 8 ein.
  let discovered = 0;
  for (let n = 1; n <= 8; n += 1) if (hasPrivilege(state, `oven-${n}`)) discovered = n;
  return clampStaff(Math.max(hired, discovered));
}

/** Stellt Angestellte der Stufe `level` ein (nur aufwärts); die Bedingungen prüft der Entdeckungsbaum. */
export function hireStaff(state: BrezelbachState, deviceId: string, level: number): BrezelbachState {
  const target = clampStaff(level);
  if (target <= staffLevel(state)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.staff = target;
  return next;
}

/* ---------- Die Backstube benennen (#942) ---------- */

/** Der gewählte Name der Backstube (die jüngste Änderung über alle Geräte); `''`, wenn keiner (oder zurückgesetzt). */
export function bakeryNameOf(state: BrezelbachState): string {
  let best: BakeryName | undefined;
  for (const l of allLedgers(state)) if (l.bakery && (!best || l.bakery.at > best.at)) best = l.bakery;
  return best?.name ?? '';
}

/** Wurde die Backstube je benannt (auch wenn der Name inzwischen zurückgesetzt wurde)? */
export const everNamedBakery = (state: BrezelbachState): boolean => allLedgers(state).some((l) => (l.bakery?.name ?? '') !== '' || (l.namedEver ?? false));

/** Gibt der Backstube einen Namen; `''` setzt zurück. Ungültige Eingaben (`null` von `cleanBakeryName`) ändern nichts. */
export function renameBakery(state: BrezelbachState, deviceId: string, name: string | null, now: number): BrezelbachState {
  if (name === null) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.bakery = { name, at: Math.max(now, (ledger.bakery?.at ?? 0) + 1) };
  if (name !== '') ledger.namedEver = true;
  return next;
}

/* ---------- Stempelbuch (#939) ---------- */

/** Striche im Stempelbuch der Backstube: der höchste Wert, den ein Gerät eingetragen hat. */
export function bookStampCount(state: BrezelbachState): number {
  return allLedgers(state).reduce((max, l) => Math.max(max, l.bookStamps ?? 0), 0);
}

/** Trägt die Zahl der Striche ein (nur aufwärts, höchstens 100.000); sonst bleibt der Stand unverändert. */
export function recordBookStamps(state: BrezelbachState, deviceId: string, count: number): BrezelbachState {
  const value = Math.min(100_000, Math.floor(count));
  if (!(value > bookStampCount(state))) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.bookStamps = value;
  return next;
}

/** Kennungen der gekauften Verbesserungen im aktuellen Abschnitt. */
function boughtUpgradeIds(state: BrezelbachState): string[] {
  return UPGRADES.filter((u) => u.kind === 'hinze' && hasUpgrade(state, u.id)).map((u) => u.id);
}

/* ---------- Entdeckungsbaum und Wissen (#941) ---------- */

/** Wie viele Ansätze der Steinguttopf fasst (Entdeckung „Größerer Steinguttopf“). */
export const jarSize = (state: BrezelbachState): number => (hasPrivilege(state, 'sourdough-jar') ? 5 : SOURDOUGH_JAR);

/** Dauer eines Zunfttags: 30 Minuten, mit „Langer Zunfttag“ 45, mit „Zunftmeisterin“ +15, dazu je Stufe des Meisterbriefs 2 Minuten. */
export function guildDayLength(state: BrezelbachState): number {
  const base = hasPrivilege(state, 'long-guild-day') ? GUILD_DAY_LONG_MS : GUILD_DAY_MS;
  return base + (hasPrivilege(state, 'guild-day-plus') ? 15 * 60_000 : 0) + discoveryLevel(state, 'meister-guilds') * 2 * 60_000;
}

/** Stufe einer wiederholbaren Entdeckung (0 ohne), höchstens `REPEAT_MAX`. */
export function discoveryLevel(state: BrezelbachState, id: string): number {
  return Math.min(REPEAT_MAX, allLedgers(state).reduce((max, l) => Math.max(max, l.discoveryLevels?.[id] ?? 0), 0));
}

/** Ist eine Entdeckung gemacht (bei wiederholbaren: mindestens Stufe 1)? */
export function hasDiscovery(state: BrezelbachState, id: string): boolean {
  const d = discoveryById(id);
  return d?.repeatable ? discoveryLevel(state, id) >= 1 : hasPrivilege(state, id);
}

/** Wissen aus `seconds` erspielter Backzeit: eine Einheit je Minute, mit dem Meisterbrief des Dorfs 2 % mehr je Stufe. */
export function knowledgeForSeconds(state: BrezelbachState, seconds: number, now?: number): number {
  return (Math.max(0, seconds) / 60) * KNOWLEDGE_PER_MINUTE * (1 + discoveryLevel(state, 'meister-village') * 0.02) * (now !== undefined && foolRuleIs(now, 'wissens-tag') ? 2 : 1);
}

/** Wissen, das die Schreibstube je Sekunde forscht: eine Einheit je Stunde und Kloster, doppelt mit „Fleißige Schreibstube“. */
export function scriptoriumRate(state: BrezelbachState): number {
  return (Math.min(owned(state, 'monastery'), SCRIPTORIUM_MAX_MONASTERIES) * SCRIPTORIUM_PER_HOUR * (hasPrivilege(state, 'scriptorium-plus') ? 2 : 1)) / 3600;
}

/** Insgesamt erspieltes Wissen: Backzeit und Schreibstube über alle Geräte, dazu 50 je Siegel des Stadtrechts. */
export function knowledgeEarned(state: BrezelbachState): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.knowledge ?? 0), 0) + sealsEarned(state) * KNOWLEDGE_PER_SEAL;
}

/** Wissen, das die gemachten Entdeckungen gekostet haben (bei wiederholbaren alle Stufen). */
export function knowledgeSpent(state: BrezelbachState): number {
  let sum = 0;
  for (const d of DISCOVERIES) {
    if (d.repeatable) for (let level = 1; level <= discoveryLevel(state, d.id); level += 1) sum += discoveryCost(d, level);
    else if (hasPrivilege(state, d.id)) sum += discoveryCost(d);
  }
  return sum;
}

/** Wissen zum Ausgeben. */
export const knowledgeBalance = (state: BrezelbachState): number => knowledgeEarned(state) - knowledgeSpent(state);

/** Was einer Entdeckung noch fehlt; leer = sie lässt sich machen. */
export interface DiscoveryStatus {
  done: boolean;
  /** Stufe bei wiederholbaren, sonst 0 oder 1. */
  level: number;
  /** Preis der nächsten Stufe (bei einmaligen der Preis). */
  cost: number;
  /** Noch nicht entdeckte Voraussetzungen (Namen). */
  missingRequires: string[];
  /** Das Tor, falls noch nicht offen. */
  gate: string | null;
  /** Zu wenig Wissen. */
  short: boolean;
  /** Alles erfüllt – kaufbar. */
  ready: boolean;
}

export function discoveryStatus(state: BrezelbachState, id: string): DiscoveryStatus | null {
  const d = discoveryById(id);
  if (!d) return null;
  const level = d.repeatable ? discoveryLevel(state, id) : hasPrivilege(state, id) ? 1 : 0;
  const done = d.repeatable ? level >= REPEAT_MAX : level >= 1;
  const cost = discoveryCost(d, level + 1);
  const missingRequires = d.requires.filter((r) => !hasDiscovery(state, r)).map((r) => discoveryById(r)?.name ?? r);
  const gate = d.gate && !d.gate.met(state) ? d.gate.text : null;
  const short = knowledgeBalance(state) < cost;
  return { done, level, cost, missingRequires, gate, short, ready: !done && missingRequires.length === 0 && gate === null && !short };
}

export const canDiscover = (state: BrezelbachState, id: string): boolean => discoveryStatus(state, id)?.ready === true;

/** Macht eine Entdeckung (bei wiederholbaren die nächste Stufe) und bezahlt mit Wissen. */
export function discover(state: BrezelbachState, deviceId: string, id: string): BrezelbachState {
  if (!canDiscover(state, id)) return state;
  const d = discoveryById(id) as Discovery;
  const { next, ledger } = withLedger(state, deviceId);
  if (d.repeatable) ledger.discoveryLevels = { ...(ledger.discoveryLevels ?? {}), [id]: discoveryLevel(state, id) + 1 };
  else ledger.privileges = { ...(ledger.privileges ?? {}), [id]: 1 };
  return next;
}

/* ---------- Feste im Jahreslauf (#929 ff.) ---------- */

const GAME_ID = /^[a-z0-9-]{1,40}$/;

const festMask = (id: FestId): number => (1 << FESTIVALS[id].items.length) - 1;

/** Bitmaske der gefundenen Stücke eines Festes (alle Geräte, ODER). */
export function festBits(state: BrezelbachState, id: FestId): number {
  return allLedgers(state).reduce((bits, l) => bits | ((l.fest?.[id] ?? 0) & festMask(id)), 0);
}

export const hasFestItem = (state: BrezelbachState, id: FestId, index: number): boolean => (festBits(state, id) & (1 << index)) !== 0;

/** Wie viele Stücke eines Festes sind gefunden? */
export function festCount(state: BrezelbachState, id: FestId): number {
  const bits = festBits(state, id);
  return FESTIVALS[id].items.filter((_, i) => (bits & (1 << i)) !== 0).length;
}

/** Wie viele Stücke aus allen Festen sind gefunden? */
export const festTotal = (state: BrezelbachState): number => FEST_IDS.reduce((sum, id) => sum + festCount(state, id), 0);

/** Jedes gefundene Stück lässt alle Gebäude dauerhaft `FEST_PERCENT` % mehr backen. */
export const festFactor = (state: BrezelbachState): number => 1 + (FEST_PERCENT / 100) * festTotal(state);

/** Trägt ein Fundstück ein; schon Gefundenes oder ein ungültiger Platz ändert nichts. */
export function awardFestItem(state: BrezelbachState, deviceId: string, id: FestId, index: number, now?: number): BrezelbachState {
  if (!FESTIVALS[id] || index < 0 || index >= FESTIVALS[id].items.length || hasFestItem(state, id, index)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.fest = { ...(ledger.fest ?? {}), [id]: (ledger.fest?.[id] ?? 0) | (1 << index) };
  // Das Jahr merken, in dem aus diesem Fest etwas gefunden wurde (für den Stempel „Brezelbacher Jahr“, #955).
  if (now !== undefined) {
    const year = String(new Date(now).getFullYear());
    const years = { ...(ledger.festYears ?? {}), [year]: (ledger.festYears?.[year] ?? 0) | (1 << FEST_IDS.indexOf(id)) };
    const keep = Object.keys(years).sort().slice(-FEST_YEARS_KEPT);
    ledger.festYears = Object.fromEntries(keep.map((y) => [y, years[y]!]));
  }
  return next;
}

/** So viele Kalenderjahre hebt ein Kassenbuch für „Brezelbacher Jahr“ auf. */
export const FEST_YEARS_KEPT = 5;

/** Aus wie vielen verschiedenen Festen in einem Kalenderjahr etwas gefunden wurde (das beste Jahr, alle Geräte). */
export function bestFestYear(state: BrezelbachState): number {
  const merged: Record<string, number> = {};
  for (const l of allLedgers(state)) for (const [y, bits] of Object.entries(l.festYears ?? {})) merged[y] = (merged[y] ?? 0) | bits;
  return Math.max(0, ...Object.values(merged).map((bits) => FEST_IDS.filter((_, i) => (bits & (1 << i)) !== 0).length));
}

/** Fortschritt in einem Fest (Summe über alle Geräte). */
export function festCounter(state: BrezelbachState, key: string): number {
  return allLedgers(state).reduce((sum, l) => sum + (l.festCounts?.[key] ?? 0), 0);
}

/** So viele Zähler hebt ein Kassenbuch auf (die ältesten Jahre fallen heraus). */
export const FEST_COUNTS_KEPT = 40;

/** Zählt einen Fortschritt hoch (`key` = `fest:jahr:name`). */
export function bumpFestCounter(state: BrezelbachState, deviceId: string, key: string, by = 1): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const counts = { ...(ledger.festCounts ?? {}), [key]: (ledger.festCounts?.[key] ?? 0) + by };
  const keys = Object.keys(counts);
  if (keys.length > FEST_COUNTS_KEPT) {
    for (const old of keys.sort((a, b) => Number(a.split(':')[1]) - Number(b.split(':')[1])).slice(0, keys.length - FEST_COUNTS_KEPT)) delete counts[old];
  }
  ledger.festCounts = counts;
  return next;
}

export interface FestFind {
  fest: FestId;
  index: number;
}

/**
 * Eine gewertete Partie der Zunft `guild` am Zeitpunkt `now` (#929 ff.). Je nach laufendem Fest: Ostern gibt das Ei der Zunft,
 * der Maibaum zählt Partien für Schild (3) und vergoldetes Schild (9), im Fasching gibt es die Maske des Tages, der Martinstag
 * gibt das Laternenteil der Zunft, der Herbstwind frischt auf (Drachenteile), der Dorfgeburtstag erfüllt die Wünsche nach der
 * Zahl der Partien und Zünfte (die datenabhängigen Wünsche erfüllt `awardBirthdayWishes`; `gameId` merkt sich das gespielte Spiel).
 * Gibt den Stand und die neuen Funde zurück.
 */
export function festGame(state: BrezelbachState, deviceId: string, guild: string, now: number, gameId?: string): { state: BrezelbachState; found: FestFind[] } {
  const date = new Date(now);
  const slot = (FEST_GUILDS as readonly string[]).indexOf(guild);
  const found: FestFind[] = [];
  let next = state;
  const award = (fest: FestId, index: number) => {
    if (hasFestItem(next, fest, index)) return;
    next = awardFestItem(next, deviceId, fest, index, now);
    found.push({ fest, index });
  };
  const active = activeFests(date, bornOf(state));
  if (slot >= 0 && active.includes('ostern')) award('ostern', slot);
  if (slot >= 0 && active.includes('martin')) award('martin', slot);
  if (slot >= 0 && active.includes('mutscheltag')) {
    award('mutscheltag', slot);
    // Mit allen sechs Zacken gehört dir die ganze Mutschel (Fund 6).
    if (FEST_GUILDS.every((_, i) => hasFestItem(next, 'mutscheltag', i))) award('mutscheltag', FEST_GUILDS.length);
  }
  const maskDay = festDay('fasching', date);
  if (maskDay !== null) award('fasching', maskDay - 1);
  const mayYear = festYear('mai', date);
  if (slot >= 0 && mayYear !== null) {
    next = bumpFestCounter(next, deviceId, `mai:${mayYear}:${guild}`);
    const games = festCounter(next, `mai:${mayYear}:${guild}`);
    MAY_THRESHOLDS.forEach((need, tier) => {
      if (games >= need) award('mai', tier * FEST_GUILDS.length + slot);
    });
  }
  const summerYear = festYear('sommer', date);
  if (summerYear !== null && slot >= 0) next = bumpFestCounter(next, deviceId, `sommer:${summerYear}:g-${guild}`);
  const windYear = festYear('herbst', date);
  if (windYear !== null) {
    next = bumpFestCounter(next, deviceId, `herbst:${windYear}:wind`);
    const wind = festCounter(next, `herbst:${windYear}:wind`);
    DRAGON_THRESHOLDS.forEach((need, i) => {
      if (wind >= need) award('herbst', i);
    });
  }
  const birthYear = festYear('geburtstag', date, bornOf(state));
  if (birthYear !== null) {
    next = bumpFestCounter(next, deviceId, `geburtstag:${birthYear}:games`);
    if (slot >= 0) next = bumpFestCounter(next, deviceId, `geburtstag:${birthYear}:g-${guild}`);
    if (gameId && GAME_ID.test(gameId)) next = bumpFestCounter(next, deviceId, `geburtstag:${birthYear}:p-${gameId}`);
    const games = festCounter(next, `geburtstag:${birthYear}:games`);
    const zunfte = FEST_GUILDS.filter((g) => festCounter(next, `geburtstag:${birthYear}:g-${g}`) > 0).length;
    const fulfil = (i: number) => {
      next = fulfilWish(next, deviceId, birthYear, i, now);
      if (!hasFestItem(state, 'geburtstag', i) && hasFestItem(next, 'geburtstag', i) && !found.some((f) => f.fest === 'geburtstag' && f.index === i)) found.push({ fest: 'geburtstag', index: i });
    };
    if (games >= 1) fulfil(0);
    if (zunfte >= 6) fulfil(3);
    if (games >= 10) fulfil(4);
  }
  return { state: next, found };
}

/** Welche zwei Plätze im Dorfbild heute ein Osterei verstecken (leer außerhalb von Ostern). */
export function todaysEggSpots(now: number): number[] {
  const day = festDay('ostern', new Date(now));
  return day === null ? [] : huntSpots(day);
}

/** Ein Osterei im Dorfbild finden (`spot` 0 … 7); nur an den heutigen Plätzen. Gibt den Stand und ob es neu war zurück. */
export function findHuntEgg(state: BrezelbachState, deviceId: string, spot: number, now: number): { state: BrezelbachState; fresh: boolean } {
  if (!todaysEggSpots(now).includes(spot)) return { state, fresh: false };
  const index = FEST_GUILDS.length + spot;
  if (hasFestItem(state, 'ostern', index)) return { state, fresh: false };
  return { state: awardFestItem(state, deviceId, 'ostern', index, now), fresh: true };
}

/** Das Erntejahr, wenn Erntedank läuft; sonst `null`. */
const harvestYear = (now: number): number | null => festYear('erntedank', new Date(now));

/** Wie oft die Gabe `item` in diesem Fest schon eingebracht wurde. */
export function harvestBrought(state: BrezelbachState, item: string, now: number): number {
  const year = harvestYear(now);
  return year === null ? 0 : festCounter(state, `erntedank:${year}:gabe-${item}`);
}

/** Wie viele Gaben der Art `item` schon in der Krone oder auf dem Erntetisch liegen. */
function harvestUsed(state: BrezelbachState, item: string, now: number): number {
  const year = harvestYear(now);
  return year === null ? 0 : festCounter(state, `erntedank:${year}:use-${item}`);
}

/** Wie viele Gaben der Art `item` dir gerade zur Verfügung stehen (eingebracht, noch nicht verwendet). */
export const harvestStock = (state: BrezelbachState, item: string, now: number): number => Math.max(0, harvestBrought(state, item, now) - harvestUsed(state, item, now));

/** Wie viele weitere Gaben der Art `item` deine Gebäude jetzt noch hergeben (je `count` Gebäude eine, im ganzen Fest). */
export function harvestRoom(state: BrezelbachState, item: string, now: number): number {
  const need = HARVEST_NEEDS.find((n) => n.item === item);
  if (!need || harvestYear(now) === null) return 0;
  return Math.max(0, Math.floor(owned(state, need.building as BuildingId) / need.count) - harvestBrought(state, item, now));
}

/** Kann eine Erntegabe `item` jetzt eingebracht werden (Fest läuft, die Gebäude geben noch eine her)? */
export function canBringHarvest(state: BrezelbachState, item: string, now: number): boolean {
  return FESTIVALS.erntedank.items.some((i) => i.id === item) && HARVEST_NEEDS.some((n) => n.item === item) && harvestRoom(state, item, now) > 0;
}

/** Bringt eine Erntegabe ein; die erste jeder Art ist auch das Fundstück. */
export function bringHarvest(state: BrezelbachState, deviceId: string, item: string, now: number): BrezelbachState {
  if (!canBringHarvest(state, item, now)) return state;
  const year = harvestYear(now)!;
  const next = bumpFestCounter(state, deviceId, `erntedank:${year}:gabe-${item}`);
  return awardFestItem(next, deviceId, 'erntedank', FESTIVALS.erntedank.items.findIndex((i) => i.id === item), now);
}

/**
 * Bringt eine Erntegabe ein, die aus dem Hof kommt (H-Anbindung): Sie braucht keine Gebäude, die sie hergeben (die Seite verbraucht
 * dafür eine Ernte im Hof). Nur im Erntedank und nur für die fünf Gaben; die erste jeder Art ist auch das Fundstück.
 */
export function bringHarvestFromHof(state: BrezelbachState, deviceId: string, item: string, now: number): BrezelbachState {
  const year = harvestYear(now);
  if (year === null || !HARVEST_NEEDS.some((n) => n.item === item) || !FESTIVALS.erntedank.items.some((i) => i.id === item)) return state;
  const next = bumpFestCounter(state, deviceId, `erntedank:${year}:gabe-${item}`);
  return awardFestItem(next, deviceId, 'erntedank', FESTIVALS.erntedank.items.findIndex((i) => i.id === item), now);
}

/** Kann das Band `id` der Erntekrone jetzt gebunden werden (Fest läuft, noch nicht gebunden, alle Gaben des Rezepts da)? */
export function canBindBand(state: BrezelbachState, id: string, now: number): boolean {
  const band = CROWN_BANDS.find((b) => b.id === id);
  if (!band || harvestYear(now) === null || hasFestItem(state, 'erntedank', 5 + CROWN_BANDS.indexOf(band))) return false;
  return Object.entries(band.recipe).every(([item, n]) => harvestStock(state, item, now) >= n);
}

/** Bindet ein Band der Erntekrone: Die Gaben des Rezepts werden verbraucht, das Band bleibt für immer. */
export function bindBand(state: BrezelbachState, deviceId: string, id: string, now: number): BrezelbachState {
  if (!canBindBand(state, id, now)) return state;
  const band = CROWN_BANDS.find((b) => b.id === id)!;
  const year = harvestYear(now)!;
  let next = state;
  for (const [item, n] of Object.entries(band.recipe)) next = bumpFestCounter(next, deviceId, `erntedank:${year}:use-${item}`, n);
  return awardFestItem(next, deviceId, 'erntedank', 5 + CROWN_BANDS.indexOf(band), now);
}

/** Wie viele Bänder der Erntekrone sind für die Zunft `guild` gebunden? */
export const crownBands = (state: BrezelbachState, guild: string): number => CROWN_BANDS.filter((b, i) => b.guild === guild && hasFestItem(state, 'erntedank', 5 + i)).length;

/** Jedes Band lässt die Gebäude seiner Zunft dauerhaft `CROWN_PERCENT` % mehr backen. */
export const crownFactor = (state: BrezelbachState, guild: string): number => 1 + (CROWN_PERCENT / 100) * crownBands(state, guild);

/** Kann eine Gabe `item` jetzt im Erntetisch des Klosters geteilt werden? */
export const canShareHarvest = (state: BrezelbachState, item: string, now: number): boolean => harvestYear(now) !== null && harvestStock(state, item, now) >= 1;

/** Legt eine Gabe in den Erntetisch: kein Ertrag, nur der Stempel „Teilen macht reich“ nach `SHARE_NEEDED` Gaben im Fest. */
export function shareHarvest(state: BrezelbachState, deviceId: string, item: string, now: number): BrezelbachState {
  if (!canShareHarvest(state, item, now)) return state;
  const year = harvestYear(now)!;
  let next = bumpFestCounter(state, deviceId, `erntedank:${year}:use-${item}`);
  next = bumpFestCounter(next, deviceId, `erntedank:${year}:geteilt`);
  if (festCounter(next, `erntedank:${year}:geteilt`) >= SHARE_NEEDED) next = awardFestItem(next, deviceId, 'erntedank', 10, now);
  return next;
}

/* ---------- Maibaum (#956) ---------- */

/** Ist der Maibaum fertig (alle sechs Zunftschilder gefunden)? */
export const maibaumDone = (state: BrezelbachState): boolean => FEST_GUILDS.every((_, i) => hasFestItem(state, 'mai', i));

/** Der fertige Maibaum lässt alle Gebäude dauerhaft `MAIBAUM_PERCENT` % mehr backen. */
export const maibaumFactor = (state: BrezelbachState): number => (maibaumDone(state) ? 1 + (MAIBAUM_PERCENT + garlandPercent(state)) / 100 : 1);

/* ---------- Girlanden vom Hof ---------- */

/** Die drei Hof-Gaben, aus denen eine Girlande für den Maibaum gebunden wird. */
export const GARLANDS = [
  { id: 'weizen', name: 'Ähren-Girlande', emoji: '🌾' },
  { id: 'aepfel', name: 'Apfelblüten-Girlande', emoji: '🌸' },
  { id: 'honig', name: 'Honig-Girlande', emoji: '🍯' },
] as const;

/** Je gehängter Girlande (jede Art einmal je Jahr) backt der fertige Maibaum 1 % mehr; höchstens 6 % insgesamt. */
export const GARLAND_PERCENT = 1;
export const GARLAND_PERCENT_CAP = 6;

/** Wie viele Girlanden hat das Dorf in allen Jahren gehängt? */
export function garlandCount(state: BrezelbachState): number {
  let total = 0;
  for (const ledger of allLedgers(state)) {
    for (const [key, n] of Object.entries(ledger.festCounts ?? {})) if (/^mai:\d+:girlande-/.test(key) && n > 0) total += 1;
  }
  return total;
}

export const garlandPercent = (state: BrezelbachState): number => Math.min(GARLAND_PERCENT_CAP, garlandCount(state) * GARLAND_PERCENT);

/** Hängt die Girlande `id` in diesem Jahr schon (auf irgendeinem Gerät)? */
export function garlandHung(state: BrezelbachState, id: string, now: number): boolean {
  const year = festYear('mai', new Date(now));
  return year !== null && festCounter(state, `mai:${year}:girlande-${id}`) > 0;
}

/** Kann die Girlande `id` jetzt gehängt werden (Maibaum-Zeit, Baum fertig, in diesem Jahr noch nicht)? */
export function canHangGarland(state: BrezelbachState, id: string, now: number): boolean {
  return festYear('mai', new Date(now)) !== null && maibaumDone(state) && GARLANDS.some((g) => g.id === id) && !garlandHung(state, id, now);
}

/** Hängt eine Girlande an den Maibaum; die Seite verbraucht dafür eine Ernte im Hof. */
export function hangGarland(state: BrezelbachState, deviceId: string, id: string, now: number): BrezelbachState {
  if (!canHangGarland(state, id, now)) return state;
  return bumpFestCounter(state, deviceId, `mai:${festYear('mai', new Date(now))!}:girlande-${id}`);
}

/** Hängen alle sechs vergoldeten Schilder? Dann trägt der Maibaum einen Kranz. */
export const maibaumWreath = (state: BrezelbachState): boolean => FEST_GUILDS.every((_, i) => hasFestItem(state, 'mai', FEST_GUILDS.length + i));

/** Kann die versteckte Spitze heute gefunden werden (30. April, noch nicht in diesem Jahr)? */
export function canFindSpitze(state: BrezelbachState, now: number): boolean {
  const year = festYear('mai', new Date(now));
  return year !== null && festDay('mai', new Date(now)) === MAIBAUM_SPITZE_DAY && festCounter(state, `mai:${year}:spitze`) === 0;
}

/** Findet die Spitze des Maibaums: Festbrezeln (5 Minuten Produktion, mindestens 100), einmal im Jahr. Gibt den Stand und die Brezeln zurück. */
export function findSpitze(state: BrezelbachState, deviceId: string, now: number): { state: BrezelbachState; pretzels: number } {
  if (!canFindSpitze(state, now)) return { state, pretzels: 0 };
  const year = festYear('mai', new Date(now))!;
  const pretzels = Math.max(100, Math.round(production(state, now) * 300));
  const next = bumpFestCounter(state, deviceId, `mai:${year}:spitze`);
  const { next: booked, ledger } = withLedger(next, deviceId);
  ledger.earned += pretzels;
  return { state: booked, pretzels };
}

/** Wann die erste Brezel in diesem Dorf geschlungen wurde (das früheste Gerät, ms); 0, solange unbekannt. */
export function bornOf(state: BrezelbachState): number {
  return allLedgers(state).reduce((min, l) => {
    const t = l.born ?? 0;
    return t > 0 && (min === 0 || t < min) ? t : min;
  }, 0);
}

/** Die Narrenregel des Tages im Fasching (#936); `null` außerhalb. */
export function foolRule(now: number): (typeof FOOL_RULES)[number] | null {
  const day = festDay('fasching', new Date(now));
  return day === null ? null : (FOOL_RULES[day - 1] ?? null);
}

/** Gilt heute die Narrenregel `id`? */
export const foolRuleIs = (now: number, id: string): boolean => foolRule(now)?.id === id;

/** Ausgaben von Brezeln für Feste (Bestellungen, Festzelt): zählt als „ausgegeben“. Zu wenig Vorrat: `null`. */
/**
 * Kakao beim Wirt des Märchenstammtischs (#1069, F3): kostet fünf Minuten der eigenen Produktion, mindestens 50 Brezeln.
 */
export const cocoaCost = (state: BrezelbachState): number => Math.max(50, Math.round(production(state) * 300));

/** Bezahlt den Kakao; `null`, wenn die Brezeln nicht reichen. */
export function buyCocoa(state: BrezelbachState, deviceId: string): BrezelbachState | null {
  return spendPretzels(state, deviceId, cocoaCost(state));
}

function spendPretzels(state: BrezelbachState, deviceId: string, amount: number): BrezelbachState | null {
  if (balance(state) < amount) return null;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += amount;
  return next;
}

/* ---------- Brezelsonntag: Bestellzettel (#931) ---------- */

export interface Order {
  /** Platz am Brett des Tages, 0 … 2. */
  slot: number;
  requester: (typeof ORDERERS)[number];
  /** Preis in Brezeln: Minuten der eigenen Produktion, mindestens `ORDER_MIN_COST`. */
  cost: number;
  delivered: boolean;
}

/** Die drei Bestellungen von heute (leer außerhalb der Brezelwoche); sie folgen allein aus dem Datum. */
export function ordersFor(state: BrezelbachState, now: number): Order[] {
  const date = new Date(now);
  const year = festYear('brezelsonntag', date);
  const day = festDay('brezelsonntag', date);
  if (year === null || day === null) return [];
  return ORDER_MINUTES.map((minutes, slot) => ({
    slot,
    requester: ORDERERS[(day * 3 + slot) % ORDERERS.length]!,
    cost: Math.max(ORDER_MIN_COST, Math.round(production(state) * minutes * 60)),
    delivered: festCounter(state, `brezelsonntag:${year}:d${day}o${slot}`) > 0,
  }));
}

/** Liefert eine Bestellung: Die Brezeln gehen aus dem Vorrat, die Zunft des Bestellenden feiert einen Zunfttag. */
export function deliverOrder(state: BrezelbachState, deviceId: string, slot: number, now: number): BrezelbachState {
  const order = ordersFor(state, now)[slot];
  if (!order || order.delivered) return state;
  const paid = spendPretzels(state, deviceId, order.cost);
  if (!paid) return state;
  const date = new Date(now);
  const year = festYear('brezelsonntag', date)!;
  const day = festDay('brezelsonntag', date)!;
  let next = startGuildDay(paid, deviceId, order.requester.guild, now);
  next = bumpFestCounter(next, deviceId, `brezelsonntag:${year}:d${day}o${slot}`);
  next = bumpFestCounter(next, deviceId, `brezelsonntag:${year}:orders`);
  const total = festCounter(next, `brezelsonntag:${year}:orders`);
  ORDER_THRESHOLDS_ALL.forEach((need, i) => {
    if (total >= need) next = awardFestItem(next, deviceId, 'brezelsonntag', i, now);
  });
  return next;
}

/** Wie viele Bestellungen sind in diesem Fest geliefert? */
export function ordersDelivered(state: BrezelbachState, now: number): number {
  const year = festYear('brezelsonntag', new Date(now));
  return year === null ? 0 : festCounter(state, `brezelsonntag:${year}:orders`);
}

/* ---------- Sommer-Brezelfest: Festzelt und Wettschlingen (#933) ---------- */

/** Der Preis des Gerichts von heute im Festzelt: 10 Minuten der eigenen Produktion, mindestens 100 Brezeln. */
export const dishCost = (state: BrezelbachState): number => Math.max(100, Math.round(production(state) * 600));

/** Kann das Gericht von heute aufgetischt werden? */
export function canServeDish(state: BrezelbachState, now: number): boolean {
  const day = festDay('sommer', new Date(now));
  return day !== null && !hasFestItem(state, 'sommer', day - 1) && balance(state) >= dishCost(state);
}

/** Tischt das Gericht von heute im Festzelt auf (kostet Brezeln, gibt das Fundstück des Tages). */
export function serveDish(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  if (!canServeDish(state, now)) return state;
  const paid = spendPretzels(state, deviceId, dishCost(state));
  if (!paid) return state;
  return awardFestItem(paid, deviceId, 'sommer', festDay('sommer', new Date(now))! - 1, now);
}

/** Wettschlingen (30 Sekunden): Medaillen für 60, 100 und 140 Brezeln; nur in der Festwoche. Gibt Stand und Medaillen zurück. */
export function winRace(state: BrezelbachState, deviceId: string, clicks: number, now: number, mode: 'fast' | 'rhythm' = 'fast'): { state: BrezelbachState; medals: number[] } {
  if (festDay('sommer', new Date(now)) === null) return { state, medals: [] };
  const medals: number[] = [];
  let next = state;
  (mode === 'rhythm' ? RHYTHM_MEDALS : RACE_MEDALS).forEach((need, i) => {
    const index = 7 + i;
    if (clicks >= need && !hasFestItem(next, 'sommer', index)) {
      next = awardFestItem(next, deviceId, 'sommer', index, now);
      medals.push(index);
    }
  });
  return { state: next, medals };
}

/* ---------- Martinstag: die Martinsbrezel teilen (#935) ---------- */

/** Kann die Martinsbrezel jetzt geteilt werden (10. oder 11. November, noch nicht geteilt)? */
export function canShareMartin(state: BrezelbachState, now: number): boolean {
  const day = festDay('martin', new Date(now));
  return day !== null && day >= 10 && !hasFestItem(state, 'martin', 6);
}

/** Teilt die Martinsbrezel mit dem Abt: Das Kloster feiert einen Zunfttag. */
export function shareMartin(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  if (!canShareMartin(state, now)) return state;
  return startGuildDay(awardFestItem(state, deviceId, 'martin', 6, now), deviceId, 'monastery', now);
}

/* ---------- Warteschlange des Entdeckungsbaums (#954) ---------- */

/** So viele Entdeckungen passen in die Warteschlange. */
export const QUEUE_MAX = 8;

/** Die Warteschlange (die jüngste über alle Geräte), ohne Fertiges, Doppeltes und Unbekanntes. */
export function researchQueue(state: BrezelbachState): string[] {
  let best: { ids: string[]; at: number } | undefined;
  for (const l of allLedgers(state)) if (l.queue && (!best || l.queue.at > best.at)) best = l.queue;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of best?.ids ?? []) {
    const d = discoveryById(id);
    if (!d || seen.has(id) || discoveryStatus(state, id)?.done) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= QUEUE_MAX) break;
  }
  return out;
}

/** Setzt die Warteschlange (nur gültige, eindeutige Kennungen, höchstens `QUEUE_MAX`). */
export function setResearchQueue(state: BrezelbachState, deviceId: string, ids: readonly string[], now: number): BrezelbachState {
  const clean = [...new Set(ids)].filter((id) => discoveryById(id)).slice(0, QUEUE_MAX);
  const { next, ledger } = withLedger(state, deviceId);
  const at = Math.max(now, ...allLedgers(state).map((l) => (l.queue?.at ?? 0) + 1));
  ledger.queue = { ids: clean, at };
  return next;
}

/** Hängt eine Entdeckung hinten an (oder nimmt sie wieder heraus, wenn sie schon vorgemerkt ist). */
export function toggleQueued(state: BrezelbachState, deviceId: string, id: string, now: number): BrezelbachState {
  const queue = researchQueue(state);
  if (!discoveryById(id) || discoveryStatus(state, id)?.done) return state;
  return setResearchQueue(state, deviceId, queue.includes(id) ? queue.filter((q) => q !== id) : [...queue, id], now);
}

/**
 * Arbeitet die Warteschlange ab: Von vorn wird jede Entdeckung gemacht, deren Voraussetzungen, Tor und Wissen stimmen.
 * Fehlt nur das Wissen, wartet die Schlange an dieser Stelle (der Balken füllt sich); fehlt eine Voraussetzung oder ein Tor,
 * bleibt der Eintrag stehen und die nächste kommt an die Reihe. Nichts verfällt, das Wissen bleibt im Vorrat.
 */
export function processResearch(state: BrezelbachState, deviceId: string, now: number): BrezelbachState {
  let next = state;
  let queue = researchQueue(next);
  for (let guard = 0; guard < QUEUE_MAX * 2 && queue.length > 0; guard += 1) {
    const front = queue.find((id) => {
      const st = discoveryStatus(next, id)!;
      return st.missingRequires.length === 0 && st.gate === null;
    });
    if (front === undefined) break;
    const st = discoveryStatus(next, front)!;
    if (st.short) break;
    next = discover(next, deviceId, front);
    // Wiederholbare bleiben nicht in der Schlange: eine Stufe je Eintrag.
    queue = queue.filter((id) => id !== front);
    next = setResearchQueue(next, deviceId, queue, now);
    queue = researchQueue(next);
  }
  return next;
}

/** Wie weit der Balken der vordersten abarbeitbaren Entdeckung ist (0..1), samt ihrer Kennung; `null` bei leerer Schlange. */
export function queueProgress(state: BrezelbachState): { id: string; share: number } | null {
  for (const id of researchQueue(state)) {
    const st = discoveryStatus(state, id)!;
    if (st.missingRequires.length === 0 && st.gate === null) return { id, share: Math.max(0, Math.min(1, knowledgeBalance(state) / st.cost)) };
  }
  return null;
}

/* ---------- Umzüge im Dorfbild (#957) ---------- */

export interface Parade {
  /** Welches Fest. */
  fest: FestId;
  /** Die Figuren des Umzugs von vorn nach hinten (Emoji-Platzhalter). */
  figures: string[];
  /** Ein Satz für Vorlesegeräte. */
  label: string;
}

/** Wie viele verschiedene Zünfte in der Festwoche des Sommers gespielt wurden. */
export function summerGuilds(state: BrezelbachState, now: number): number {
  const year = festYear('sommer', new Date(now));
  return year === null ? 0 : FEST_GUILDS.filter((g) => festCounter(state, `sommer:${year}:g-${g}`) > 0).length;
}

/**
 * Die Umzüge, die heute durchs Dorfbild ziehen (reiner Schmuck): der Festumzug der Zünfte in der Sommerwoche (ab vier
 * verschiedenen Zünften), der Narrensprung am Aschermittwoch (je Maske eine Figur) und der Umzug des Brezelsonntags, der mit
 * den gelieferten Bestellungen wächst.
 */
export function paradesFor(state: BrezelbachState, now: number): Parade[] {
  const date = new Date(now);
  const out: Parade[] = [];
  const guilds = summerGuilds(state, now);
  if (guilds >= 4) out.push({ fest: 'sommer', figures: ['🎺', '🥁', ...FEST_GUILDS.slice(0, guilds).map(() => '🛒'), '🎪'], label: `Festumzug der Zünfte mit ${guilds} Wagen` });
  if (festDay('fasching', date) === 7) {
    const masks = festCount(state, 'fasching');
    if (masks > 0) out.push({ fest: 'fasching', figures: ['🥁', ...Array.from({ length: masks }, () => '🎭')], label: `Narrensprung mit ${masks} Masken` });
  }
  if (festYear('brezelsonntag', date) !== null) {
    const stages = FESTIVALS.brezelsonntag.items.filter((_, i) => hasFestItem(state, 'brezelsonntag', i)).length;
    if (stages > 0) out.push({ fest: 'brezelsonntag', figures: ['🚩', '⛪', '🌾', '🎺', '👑'].slice(0, stages), label: `Umzug des Mutschelsonntags mit ${stages} von 5 Teilen` });
  }
  return out;
}

/* ---------- Dorfgeburtstag: Wünsche aus dem Rückblick und Kranz (#958) ---------- */

/** Was die Seite aus Partiebuch und Backbuch über die Geburtstagswoche weiß; die Wünsche 2 und 3 hängen daran. */
export interface BirthdayContext {
  /** Das Spiel, das vor der Woche am längsten ruhte (Spiel-id); fehlt, wenn noch zu wenige gespielt wurden. */
  oldestGame?: string;
  /** Eine Zunft, die vor der Woche noch nie besucht war; fehlt, wenn alle schon besucht sind. */
  newGuild?: string;
}

/** Erfüllt Wunsch `index` im Jahr `year`: zählt einmal je Jahr (für den Kranz) und gibt beim ersten Mal die Kerze (+1 %). */
function fulfilWish(state: BrezelbachState, deviceId: string, year: number, index: number, now: number): BrezelbachState {
  let next = state;
  if (festCounter(next, `geburtstag:${year}:erfuellt-${index}`) === 0) next = bumpFestCounter(next, deviceId, `geburtstag:${year}:erfuellt-${index}`);
  return awardFestItem(next, deviceId, 'geburtstag', index, now);
}

export interface BirthdayWish {
  index: number;
  name: string;
  done: boolean;
  /** Für die Wünsche nach dem ältesten Spiel und der neuen Zunft: was der Ausrufer nennt (Spiel-id bzw. Zunft-id). */
  target?: string;
}

/** Die fünf Wünsche der Geburtstagswoche mit ihrem Stand; leer außerhalb der Woche. */
export function birthdayWishes(state: BrezelbachState, now: number, ctx: BirthdayContext = {}): BirthdayWish[] {
  const year = festYear('geburtstag', new Date(now), bornOf(state));
  if (year === null) return [];
  const doneNow = (i: number) => festCounter(state, `geburtstag:${year}:erfuellt-${i}`) > 0;
  const oldest = ctx.oldestGame;
  const guild = ctx.newGuild;
  return FESTIVALS.geburtstag.items.map((_, index) => {
    const base = { index, name: BIRTHDAY_WISHES[index]!.name };
    if (index === 1) return { ...base, done: doneNow(1) || (oldest !== undefined && festCounter(state, `geburtstag:${year}:p-${oldest}`) > 0), ...(oldest ? { target: oldest } : {}) };
    if (index === 2) return { ...base, done: doneNow(2) || (guild !== undefined && festCounter(state, `geburtstag:${year}:g-${guild}`) > 0), ...(guild ? { target: guild } : {}) };
    return { ...base, done: doneNow(index) };
  });
}

/**
 * Trägt die erfüllten datenabhängigen Wünsche ein (2: das älteste Spiel gespielt, 3: eine neue Zunft besucht); ohne
 * Kontext (zu wenige Spiele gespielt, alle Zünfte besucht) gilt Wunsch 2 als drei Partien und Wunsch 3 als drei Zünfte.
 */
export function awardBirthdayWishes(state: BrezelbachState, deviceId: string, now: number, ctx: BirthdayContext = {}): BrezelbachState {
  const year = festYear('geburtstag', new Date(now), bornOf(state));
  if (year === null) return state;
  let next = state;
  const games = festCounter(next, `geburtstag:${year}:games`);
  const zunfte = FEST_GUILDS.filter((g) => festCounter(next, `geburtstag:${year}:g-${g}`) > 0).length;
  const oldestDone = ctx.oldestGame ? festCounter(next, `geburtstag:${year}:p-${ctx.oldestGame}`) > 0 : games >= 3;
  const guildDone = ctx.newGuild ? festCounter(next, `geburtstag:${year}:g-${ctx.newGuild}`) > 0 : zunfte >= 3;
  if (oldestDone) next = fulfilWish(next, deviceId, year, 1, now);
  if (guildDone) next = fulfilWish(next, deviceId, year, 2, now);
  return next;
}

/** Jahre, in denen alle fünf Wünsche erfüllt waren (der Geburtstagskranz), neueste zuerst. */
export function birthdayWreathYears(state: BrezelbachState): number[] {
  const byYear = new Map<number, Set<number>>();
  for (const l of allLedgers(state)) {
    for (const key of Object.keys(l.festCounts ?? {})) {
      const m = /^geburtstag:(\d{4}):erfuellt-(\d)$/.exec(key);
      if (m && (l.festCounts![key] ?? 0) > 0) byYear.set(Number(m[1]), (byYear.get(Number(m[1])) ?? new Set()).add(Number(m[2])));
    }
  }
  return [...byYear].filter(([, set]) => set.size >= FESTIVALS.geburtstag.items.length).map(([year]) => year).sort((a, b) => b - a);
}
