/*
 * Jahreszeiten-Events (Plan `docs/spiele/brezelbach-weihnacht.md`, #886): Brezelbach feiert Feste nach dem Kalender, wie
 * die Events des Cookie Clickers. Heute gibt es eines: die **Weihnachtsbäckerei** vom 1. Advent bis Dreikönig (6. Januar).
 * Alles rein und getestet, nach dem Datum des Geräts (Ortszeit), ohne Server. Als Rahmen für weitere Events gedacht
 * (Ostern, Erntedank, Fasching); gebaut wird nur Weihnachten.
 */

export type SeasonEvent = 'weihnacht';

export const SEASON_EVENTS: readonly SeasonEvent[] = ['weihnacht'];

const DAY_MS = 24 * 3600 * 1000;

/** Mitternacht (Ortszeit) des Tages von `date`. */
const dayStart = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Der 1. Advent eines Jahres: der vierte Sonntag vor dem 25. Dezember, also der Sonntag am oder vor dem 24. Dezember minus drei Wochen. */
export function adventStart(year: number): Date {
  const christmasEve = new Date(year, 11, 24);
  const fourthAdvent = new Date(year, 11, 24 - christmasEve.getDay());
  return new Date(fourthAdvent.getFullYear(), fourthAdvent.getMonth(), fourthAdvent.getDate() - 21);
}

/** Letzter Tag der Weihnachtssaison, die im Jahr `year` beginnt: Dreikönig im Folgejahr. */
export const seasonEnd = (year: number): Date => new Date(year + 1, 0, 6);

/** Läuft an diesem Datum eine Saison? Dezember und Januar gehören zur Saison, die im Dezember begann. */
export function eventFor(date: Date): SeasonEvent | null {
  const day = dayStart(date);
  const startYear = day.getMonth() === 0 ? day.getFullYear() - 1 : day.getFullYear();
  const start = adventStart(startYear);
  const end = seasonEnd(startYear);
  return day >= start && day <= end ? 'weihnacht' : null;
}

/** Jahr, in dem die Weihnachtssaison beginnt, zu der `date` gehört (für die Sammlung je Jahr); `null` außerhalb. */
export function eventYear(date: Date): number | null {
  if (eventFor(date) === null) return null;
  return date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
}

/** Tag der Saison, 1 am 1. Advent; `null` außerhalb. */
export function eventDay(date: Date): number | null {
  const year = eventYear(date);
  if (year === null) return null;
  return Math.round((dayStart(date).getTime() - adventStart(year).getTime()) / DAY_MS) + 1;
}

/** Wie viele Türchen des Adventskalenders sind offen (1. bis 24. Dezember)? 0 vor dem 1. Dezember, höchstens 24. */
export function doorsOpen(date: Date): number {
  if (eventFor(date) === null) return 0;
  if (date.getMonth() === 0) return 24;
  return date.getMonth() === 11 ? Math.min(24, date.getDate()) : 0;
}

/** Wie viele Tage dauert die Saison, die im Jahr `year` beginnt? */
export function seasonLength(year: number): number {
  return Math.round((seasonEnd(year).getTime() - adventStart(year).getTime()) / DAY_MS) + 1;
}

/**
 * Wie dick die Schneehaube auf den Kanten der Oberfläche liegt (W9, #894): 0 außerhalb der Saison, sonst 1 bis 4.
 * Am 1. Advent kaum (1), bis Weihnachten dick (4), nach Neujahr wieder weniger, zu Dreikönig dünn (2).
 */
export function snowLevel(date: Date): number {
  if (eventFor(date) === null) return 0;
  const year = eventYear(date)!;
  const day = Math.round((dayStart(date).getTime() - adventStart(year).getTime()) / DAY_MS);
  const eve = Math.round((new Date(year, 11, 24).getTime() - adventStart(year).getTime()) / DAY_MS);
  const newYear = Math.round((new Date(year + 1, 0, 1).getTime() - adventStart(year).getTime()) / DAY_MS);
  if (day >= newYear + 3) return 2;
  if (day >= eve - 5) return 4;
  if (day >= Math.round(eve / 2)) return 3;
  if (day >= 7) return 2;
  return 1;
}
