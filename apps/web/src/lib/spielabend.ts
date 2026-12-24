/*
 * Spielabend (Spieler schneller zusammenbringen, Stufe 4): ein fester Termin in der Woche, an dem sich alle treffen
 * können. Reine Logik ohne Speicher, Server und Meldungen. Der Plan steht in deutscher Zeit (Sommer- und Winterzeit
 * rechnet `Intl`), angezeigt wird in der Ortszeit des Geräts.
 */

export const SPIELABEND = {
  /** 0 = Sonntag … 6 = Samstag. */
  weekday: 0,
  hour: 16,
  minute: 0,
  durationMinutes: 60,
  timeZone: 'Europe/Berlin',
} as const;

const DAY_MS = 86_400_000;

export interface Spielabend {
  /** Beginn und Ende als Zeitstempel (ms). */
  start: number;
  end: number;
  running: boolean;
}

const planClock = new Intl.DateTimeFormat('en-US', {
  timeZone: SPIELABEND.timeZone,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

/** Die Wanduhr in der Zeitzone des Plans, als Zeitstempel so gerechnet, als wäre sie UTC. */
function wallTime(time: number): number {
  const part: Record<string, number> = {};
  for (const { type, value } of planClock.formatToParts(time)) part[type] = Number(value);
  return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!);
}

/** Zeitstempel zu einer Wanduhrzeit des Plans; zweimal korrigiert, damit auch Tage mit Zeitumstellung stimmen. */
function fromWallTime(wall: number): number {
  let time = wall;
  for (let i = 0; i < 2; i++) time += wall - wallTime(time);
  return time;
}

/** Der laufende Spielabend, sonst der nächste. */
export function spielabendAt(now: number): Spielabend {
  const today = Math.floor(wallTime(now) / DAY_MS);
  for (let day = today - 1; ; day++) {
    if (new Date(day * DAY_MS).getUTCDay() !== SPIELABEND.weekday) continue;
    const start = fromWallTime(day * DAY_MS + (SPIELABEND.hour * 60 + SPIELABEND.minute) * 60_000);
    const end = start + SPIELABEND.durationMinutes * 60_000;
    if (end > now) return { start, end, running: now >= start };
  }
}

/** „Sonntag, 27. Dezember · 16:00–17:00 Uhr“ in der Ortszeit des Geräts (`timeZone` nur für Tests). */
export function spielabendDateText(abend: Spielabend, timeZone?: string): string {
  const day = new Intl.DateTimeFormat('de-DE', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(abend.start);
  const clock = new Intl.DateTimeFormat('de-DE', { timeZone, hour: '2-digit', minute: '2-digit' });
  return `${day} · ${clock.format(abend.start)}–${clock.format(abend.end)} Uhr`;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Ruhiger Countdown auf Minuten genau: „in 2 Tagen und 3 Stunden“, „in 5 Minuten“, „läuft gerade“. */
export function countdownText(abend: Spielabend, now: number): string {
  if (now >= abend.start) return 'läuft gerade';
  const minutes = Math.ceil((abend.start - now) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  const parts = days
    ? [count(days, 'Tag', 'Tagen'), hours ? count(hours, 'Stunde', 'Stunden') : '']
    : [hours ? count(hours, 'Stunde', 'Stunden') : '', rest ? count(rest, 'Minute', 'Minuten') : ''];
  return `in ${parts.filter(Boolean).join(' und ')}`;
}
