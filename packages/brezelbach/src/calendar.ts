/*
 * Das Jahr in Brezelbach (#929): Feste nach dem Kalender, neben der Weihnachtsbäckerei (`events.ts`). Alles rein und nach dem
 * Datum des Geräts (Ortszeit), ohne Server. Bewegliche Feste hängen am Ostersonntag (gaußsche Osterformel). Mehrere Feste
 * können sich überschneiden. Weihnachten bleibt in `events.ts`; hier stehen die übrigen.
 */

export type FestId = 'ostern' | 'mai' | 'erntedank';

export const FEST_IDS: readonly FestId[] = ['ostern', 'mai', 'erntedank'];

const DAY_MS = 24 * 3600 * 1000;

const dayStart = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Ostersonntag im Gregorianischen Kalender (Ortszeit, Mitternacht). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const dayOfMonth = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, dayOfMonth);
}

/** Erster Sonntag im Oktober (Erntedank). */
export function erntedankSunday(year: number): Date {
  const first = new Date(year, 9, 1);
  return new Date(year, 9, 1 + ((7 - first.getDay()) % 7));
}

export interface FestWindow {
  start: Date;
  end: Date;
}

/** Zeitraum eines Festes im Jahr `year` (erster bis letzter Tag, jeweils einschließlich). */
export function festWindow(id: FestId, year: number): FestWindow {
  switch (id) {
    case 'ostern': {
      const easter = easterSunday(year);
      return { start: addDays(easter, -7), end: addDays(easter, 1) }; // Palmsonntag bis Ostermontag
    }
    case 'mai':
      return { start: new Date(year, 3, 25), end: new Date(year, 4, 15) };
    case 'erntedank': {
      const sunday = erntedankSunday(year);
      return { start: addDays(sunday, -7), end: addDays(sunday, 7) };
    }
  }
}

/** Das Jahr, in dem das Fest an diesem Datum läuft; `null` außerhalb. */
export function festYear(id: FestId, date: Date): number | null {
  const day = dayStart(date);
  const year = day.getFullYear();
  const w = festWindow(id, year);
  return day >= w.start && day <= w.end ? year : null;
}

/** Welche Feste laufen an diesem Datum? */
export function activeFests(date: Date): FestId[] {
  return FEST_IDS.filter((id) => festYear(id, date) !== null);
}

/** Tag des Festes (1 am ersten Tag); `null` außerhalb. */
export function festDay(id: FestId, date: Date): number | null {
  const year = festYear(id, date);
  if (year === null) return null;
  return Math.round((dayStart(date).getTime() - festWindow(id, year).start.getTime()) / DAY_MS) + 1;
}

/** Wie viele Tage dauert das Fest im Jahr `year`? */
export function festLength(id: FestId, year: number): number {
  const w = festWindow(id, year);
  return Math.round((w.end.getTime() - w.start.getTime()) / DAY_MS) + 1;
}

export interface FestStatus {
  id: FestId;
  year: number;
  start: Date;
  end: Date;
  state: 'running' | 'upcoming' | 'past';
  /** Tage bis zum Beginn (bei laufenden 0, bei vergangenen negativ). */
  daysUntil: number;
}

/** Das nächste (oder laufende) Fest `id` ab `date`: dieses Jahr, sonst im nächsten. */
export function festStatus(id: FestId, date: Date): FestStatus {
  const day = dayStart(date);
  let year = day.getFullYear();
  let w = festWindow(id, year);
  if (day > w.end) {
    year += 1;
    w = festWindow(id, year);
  }
  const daysUntil = Math.round((w.start.getTime() - day.getTime()) / DAY_MS);
  const state = day >= w.start && day <= w.end ? 'running' : 'upcoming';
  return { id, year, start: w.start, end: w.end, state, daysUntil: state === 'running' ? 0 : daysUntil };
}

/** Alle Feste, laufende zuerst, dann nach Beginn – für die Übersicht „Das Jahr in Brezelbach“. */
export function yearOverview(date: Date): FestStatus[] {
  return FEST_IDS.map((id) => festStatus(id, date)).sort((a, b) => (a.state === b.state ? a.start.getTime() - b.start.getTime() : a.state === 'running' ? -1 : 1));
}
