/*
 * Das Jahr in Brezelbach (#929): Feste nach dem Kalender, neben der Weihnachtsbäckerei (`events.ts`). Alles rein und nach dem
 * Datum des Geräts (Ortszeit), ohne Server. Bewegliche Feste hängen am Ostersonntag (gaußsche Osterformel). Mehrere Feste
 * können sich überschneiden. Weihnachten bleibt in `events.ts`; hier stehen die übrigen.
 */

export type FestId = 'fasching' | 'brezelsonntag' | 'ostern' | 'mai' | 'sommer' | 'erntedank' | 'herbst' | 'martin' | 'geburtstag' | 'mutscheltag';

/** Feste mit festem Kalenderplatz, in der Reihenfolge des Jahres; der Dorfgeburtstag (`geburtstag`) ist persönlich und steht hier nicht. */
export const CALENDAR_FEST_IDS: readonly FestId[] = ['fasching', 'brezelsonntag', 'ostern', 'mai', 'sommer', 'erntedank', 'herbst', 'martin'];

/**
 * Alle Feste einschließlich des persönlichen Dorfgeburtstags. Die Reihenfolge steckt in gespeicherten Bitmasken (`festYears`):
 * nie umsortieren, neue Feste nur hinten anhängen (der Mutscheltag, #2081, steht deshalb nach dem Geburtstag).
 */
export const FEST_IDS: readonly FestId[] = [...CALENDAR_FEST_IDS, 'geburtstag', 'mutscheltag'];

/** Tage um den Jahrestag der ersten Brezel, an denen das Dorf Geburtstag feiert (je Seite). */
export const BIRTHDAY_DAYS_AROUND = 3;
/** Der erste Geburtstag kommt frühestens so viele Tage nach der ersten Brezel (kein Geburtstag in der ersten Woche). */
export const BIRTHDAY_MIN_AGE_DAYS = 300;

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
export function festWindow(id: FestId, year: number, born?: number): FestWindow {
  switch (id) {
    case 'fasching': {
      const easter = easterSunday(year);
      return { start: addDays(easter, -52), end: addDays(easter, -46) }; // Schmotziger Donnerstag bis Aschermittwoch
    }
    case 'brezelsonntag': {
      const easter = easterSunday(year);
      return { start: addDays(easter, -27), end: addDays(easter, -21) }; // Montag vor bis Sonntag Laetare
    }
    case 'sommer':
      return { start: new Date(year, 6, 11), end: new Date(year, 6, 17) };
    case 'herbst':
      return { start: new Date(year, 9, 14), end: new Date(year, 9, 30) };
    case 'martin':
      return { start: new Date(year, 10, 1), end: new Date(year, 10, 11) };
    case 'mutscheltag': {
      // Der erste Donnerstag nach Dreikönig (7. bis 13. Januar) und das Wochenende danach.
      const thursday = [7, 8, 9, 10, 11, 12, 13].find((d) => new Date(year, 0, d).getDay() === 4) ?? 7;
      return { start: new Date(year, 0, thursday), end: new Date(year, 0, thursday + 3) };
    }
    case 'geburtstag': {
      // Persönlich: um den Jahrestag der ersten Brezel; ohne Datum nie.
      if (born === undefined || born <= 0) return { start: new Date(year, 0, 1), end: new Date(year, 0, 0) };
      const first = new Date(born);
      const day = new Date(year, first.getMonth(), first.getDate());
      return { start: addDays(day, -BIRTHDAY_DAYS_AROUND), end: addDays(day, BIRTHDAY_DAYS_AROUND) };
    }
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

/**
 * Feste, die dieses Gerät abgeschaltet hat (#955: Schalter je Fest, Klassenschalter). Ein abgeschaltetes Fest läuft nie:
 * `festYear`, `festDay`, `activeFests` und alles, was daran hängt, tun dann nichts. Schon Gefundenes bleibt. Die Seite setzt
 * das beim Start und bei jeder Änderung; in Tests bleibt es leer.
 */
let disabled: ReadonlySet<FestId> = new Set();

export function setDisabledFests(ids: readonly FestId[]): void {
  disabled = new Set(ids);
}

export const disabledFests = (): readonly FestId[] => [...disabled];

/** Das Jahr, in dem das Fest an diesem Datum läuft; `null` außerhalb. */
export function festYear(id: FestId, date: Date, born?: number): number | null {
  if (disabled.has(id)) return null;
  const day = dayStart(date);
  const year = day.getFullYear();
  if (id === 'geburtstag' && !birthdayAllowed(date, born)) return null;
  const w = festWindow(id, year, born);
  return day >= w.start && day <= w.end ? year : null;
}

/** Hat das Dorf schon lange genug bestanden, damit ein Geburtstag gefeiert wird? */
export function birthdayAllowed(date: Date, born?: number): boolean {
  return born !== undefined && born > 0 && date.getTime() - born >= BIRTHDAY_MIN_AGE_DAYS * DAY_MS;
}

/** Welche Feste laufen an diesem Datum? */
export function activeFests(date: Date, born?: number): FestId[] {
  return FEST_IDS.filter((id) => festYear(id, date, born) !== null);
}

/** Tag des Festes (1 am ersten Tag); `null` außerhalb. */
export function festDay(id: FestId, date: Date, born?: number): number | null {
  const year = festYear(id, date, born);
  if (year === null) return null;
  return Math.round((dayStart(date).getTime() - festWindow(id, year, born).start.getTime()) / DAY_MS) + 1;
}

/** Wie viele Tage dauert das Fest im Jahr `year`? */
export function festLength(id: FestId, year: number, born?: number): number {
  const w = festWindow(id, year, born);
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
export function festStatus(id: FestId, date: Date, born?: number): FestStatus {
  const day = dayStart(date);
  let year = day.getFullYear();
  let w = festWindow(id, year, born);
  if (day > w.end) {
    year += 1;
    w = festWindow(id, year, born);
  }
  // Der erste Geburtstag kommt erst, wenn das Dorf alt genug ist.
  if (id === 'geburtstag' && born !== undefined && born > 0) {
    while (w.end.getTime() - born < BIRTHDAY_MIN_AGE_DAYS * DAY_MS) {
      year += 1;
      w = festWindow(id, year, born);
    }
  }
  const daysUntil = Math.round((w.start.getTime() - day.getTime()) / DAY_MS);
  const state = day >= w.start && day <= w.end ? 'running' : 'upcoming';
  return { id, year, start: w.start, end: w.end, state, daysUntil: state === 'running' ? 0 : daysUntil };
}

/** Alle Feste, laufende zuerst, dann nach Beginn – für die Übersicht „Das Jahr in Brezelbach“. */
export function yearOverview(date: Date, born?: number): FestStatus[] {
  const ids = born !== undefined && born > 0 ? FEST_IDS : CALENDAR_FEST_IDS;
  return ids.map((id) => festStatus(id, date, born)).sort((a, b) => (a.state === b.state ? a.start.getTime() - b.start.getTime() : a.state === 'running' ? -1 : 1));
}
