import { GUILDS } from './buildings';
import { DAILY_CAP_SECONDS, MIN_PRETZELS_PER_MINUTE } from './reward';
import { bookXmas, dayKey, production, secondsOn, startGuildDay, xmasOf, type BrezelbachState } from './state';
import { doorsOpen, eventFor, eventYear } from './events';

/*
 * Adventskalender und Feste der Weihnachtsbäckerei (W3, #888, Plan `docs/spiele/brezelbach-weihnacht.md` 4.2):
 * 24 Türchen (1.–24. Dezember), Nikolaustag (6./7. Dezember) und Neujahrsbrezel (31. Dezember bis 2. Januar).
 * Verpasste Türchen lassen sich bis zum Saisonende nachholen, ohne Druck. Alles nur wachsend (Bitmasken je Jahr).
 */

export type XmasFeast = 'nikolaus' | 'neujahr';

export const XMAS_FEASTS: readonly { id: XmasFeast; name: string; emoji: string; bit: number; text: string }[] = [
  { id: 'nikolaus', name: 'Nikolaustag', emoji: '🎅', bit: 1, text: 'Der Nikolaus war da: Der Stiefel vor der Tür ist voll Festmutscheln, und alle Zünfte feiern.' },
  { id: 'neujahr', name: 'Neujahrsmutschel', emoji: '🥨', bit: 2, text: 'Die Neujahrsmutschel ist gebacken – auf ein gutes neues Jahr! Alle Zünfte feiern.' },
];

/** Backzeit, die ein gewöhnliches Türchen als Festbrezeln bringt. */
export const DOOR_SECONDS = 5 * 60;
/** Heiligabend und die Feste bringen mehr. */
export const DOOR_EVE_SECONDS = 20 * 60;
export const FEAST_SECONDS = 15 * 60;
/** Ein Türchen öffnet sich nur, wenn die Tagesration noch mindestens so viel frei hat. */
export const DOOR_MIN_FREE_SECONDS = 60;

export interface XmasReward {
  kind: 'door' | 'nikolaus' | 'neujahr';
  /** Nummer des Türchens (nur bei `door`). */
  door?: number;
  seconds: number;
  pretzels: number;
  /** Feiern alle Zünfte einen Zunfttag? */
  guilds: boolean;
}

const doorBit = (door: number): number => 2 ** (door - 1);

/** Saisonjahr zu `now`; `null` außerhalb der Weihnachtsbäckerei. */
const yearAt = (now: number): number | null => eventYear(new Date(now));

/** Welche Feste sind an diesem Datum zu feiern? */
export function feastsOpen(date: Date): XmasFeast[] {
  if (eventFor(date) === null) return [];
  const m = date.getMonth();
  const d = date.getDate();
  const out: XmasFeast[] = [];
  if (m === 11 && (d === 6 || d === 7)) out.push('nikolaus');
  if ((m === 11 && d === 31) || (m === 0 && (d === 1 || d === 2))) out.push('neujahr');
  return out;
}

/** Ist das Türchen schon geöffnet? */
export function doorIsOpen(state: BrezelbachState, year: number, door: number): boolean {
  return (xmasOf(state, year).doors & doorBit(door)) !== 0;
}

/** Zahl der geöffneten Türchen eines Jahres. */
export function doorsTaken(state: BrezelbachState, year: number): number {
  const bits = xmasOf(state, year).doors;
  let n = 0;
  for (let door = 1; door <= 24; door += 1) if (bits & doorBit(door)) n += 1;
  return n;
}

export function feastIsDone(state: BrezelbachState, year: number, feast: XmasFeast): boolean {
  const bit = XMAS_FEASTS.find((f) => f.id === feast)!.bit;
  return (xmasOf(state, year).feasts & bit) !== 0;
}

const freeSeconds = (state: BrezelbachState, day: string): number => Math.max(0, DAILY_CAP_SECONDS - secondsOn(state, day));

const pretzelsFor = (state: BrezelbachState, now: number, seconds: number): number => (seconds > 0 ? Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60) : 0);

/** Kann das Türchen jetzt geöffnet werden (Saison, Tag erreicht, noch zu, Tagesration nicht aufgebraucht)? */
export function canOpenDoor(state: BrezelbachState, now: number, door: number): boolean {
  const year = yearAt(now);
  if (year === null || !Number.isInteger(door) || door < 1 || door > 24) return false;
  if (door > doorsOpen(new Date(now)) || doorIsOpen(state, year, door)) return false;
  return door === 24 || freeSeconds(state, dayKey(now)) >= DOOR_MIN_FREE_SECONDS;
}

/** Öffnet ein Türchen: Festbrezeln (innerhalb der Tagesration), am Heiligabend feiern alle Zünfte. */
export function openDoor(state: BrezelbachState, deviceId: string, now: number, door: number): { state: BrezelbachState; reward: XmasReward | null } {
  if (!canOpenDoor(state, now, door)) return { state, reward: null };
  const year = yearAt(now)!;
  const day = dayKey(now);
  const seconds = Math.min(door === 24 ? DOOR_EVE_SECONDS : DOOR_SECONDS, freeSeconds(state, day));
  const pretzels = pretzelsFor(state, now, seconds);
  let next = bookXmas(state, deviceId, year, { doors: doorBit(door) }, day, seconds, pretzels);
  if (door === 24) for (const g of GUILDS) next = startGuildDay(next, deviceId, g.id, now);
  return { state: next, reward: { kind: 'door', door, seconds, pretzels, guilds: door === 24 } };
}

/** Kann das Fest jetzt gefeiert werden? */
export function canCelebrate(state: BrezelbachState, now: number, feast: XmasFeast): boolean {
  const year = yearAt(now);
  return year !== null && feastsOpen(new Date(now)).includes(feast) && !feastIsDone(state, year, feast);
}

/** Feiert Nikolaustag bzw. Neujahrsbrezel: einmal je Jahr, alle Zünfte feiern einen Zunfttag. */
export function celebrate(state: BrezelbachState, deviceId: string, now: number, feast: XmasFeast): { state: BrezelbachState; reward: XmasReward | null } {
  if (!canCelebrate(state, now, feast)) return { state, reward: null };
  const year = yearAt(now)!;
  const day = dayKey(now);
  const seconds = Math.min(FEAST_SECONDS, freeSeconds(state, day));
  const pretzels = pretzelsFor(state, now, seconds);
  let next = bookXmas(state, deviceId, year, { feasts: XMAS_FEASTS.find((f) => f.id === feast)!.bit }, day, seconds, pretzels);
  for (const g of GUILDS) next = startGuildDay(next, deviceId, g.id, now);
  return { state: next, reward: { kind: feast, seconds, pretzels, guilds: true } };
}
