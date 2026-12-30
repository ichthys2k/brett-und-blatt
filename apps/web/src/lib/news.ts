/*
 * „Was ist neu?“ (`#/neuigkeiten`): Einträge aus `content/neuigkeiten/` lesen und nach Alter bündeln. Heute einzeln, gestern und die
 * laufende Woche je Tag, alles Ältere je Kalenderwoche. Reine Logik ohne Dateizugriff; Format: `content/neuigkeiten/README.md`.
 */

export interface NewsEntry {
  /** JJJJ-MM-TT */
  date: string;
  id: string;
  title: string;
  text: string;
  important: boolean;
  link?: string;
  task?: string;
  tech?: string;
  needs?: string;
  /** `erst: datum`: vor dem eigenen Datum unsichtbar (Ankündigung, die früher veröffentlicht wird). */
  held?: boolean;
}

export interface NewsWeek {
  /** JJJJ-KWnn */
  week: string;
  title: string;
  points: string[];
  link?: string;
  task?: string;
}

export interface NewsDay {
  date: string;
  entries: NewsEntry[];
  /** Wie viele Einträge nicht einzeln gezeigt werden. */
  more: number;
}

export interface NewsPlan {
  today: NewsDay | null;
  days: NewsDay[];
  weeks: { week: string; from: string; to: string; summary?: NewsWeek; entries: NewsEntry[]; more: number }[];
}

export const TODAY_LIMIT = 20;
export const DAY_LIMIT = 5;
export const DAY_TASKS = 2;

/** Kopfzeilen `schlüssel: wert`, dann `---`, dann der Text. */
export function parseNewsFile(source: string): { head: Record<string, string>; body: string } {
  const lines = source.replace(/\r/g, '').split('\n');
  const cut = lines.indexOf('---');
  const head: Record<string, string> = {};
  for (const line of lines.slice(0, cut < 0 ? 0 : cut)) {
    const match = /^([a-z]+):\s*(.*)$/.exec(line);
    if (match) head[match[1]!] = match[2]!.trim();
  }
  return { head, body: lines.slice(cut + 1).join('\n').trim() };
}

/** Nur Ziele innerhalb der App. */
const inApp = (link: string | undefined) => (link?.startsWith('#/') ? link : undefined);

const ENTRY_PATH = /(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)\.md$/;
const WEEK_PATH = /(\d{4}-KW\d{2})\.md$/;

export function readNews(files: Readonly<Record<string, string>>): { entries: NewsEntry[]; weeks: NewsWeek[] } {
  const entries: NewsEntry[] = [];
  const weeks: NewsWeek[] = [];
  for (const [path, source] of Object.entries(files)) {
    const entry = ENTRY_PATH.exec(path);
    const week = WEEK_PATH.exec(path);
    if (!entry && !week) continue;
    const { head, body } = parseNewsFile(source);
    const shared = { title: head.titel ?? '', ...(inApp(head.link) ? { link: head.link } : {}), ...(head.auftrag ? { task: head.auftrag } : {}) };
    if (week) {
      weeks.push({ ...shared, week: week[1]!, points: body.split('\n').flatMap((l) => (l.startsWith('- ') ? [l.slice(2).trim()] : [])) });
    } else {
      entries.push({
        ...shared,
        date: entry![1]!,
        id: `${entry![1]}-${entry![2]}`,
        text: body,
        important: head.wichtig === 'ja',
        ...(head.technik ? { tech: head.technik } : {}),
        ...(head.brauchst ? { needs: head.brauchst } : {}),
        ...(head.erst === 'datum' ? { held: true } : {}),
      });
    }
  }
  return { entries, weeks };
}

/** Ohne die Einträge, deren Tag noch nicht gekommen ist (`erst: datum`). */
export const released = (entries: readonly NewsEntry[], todayDate: string): NewsEntry[] => entries.filter((e) => !e.held || e.date <= todayDate);

const DAY_MS = 86_400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Ortsdatum des Geräts als JJJJ-MM-TT. */
export function localDate(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Montag der Woche eines Datums. */
function monday(date: string): number {
  return utc(date) - ((new Date(utc(date)).getUTCDay() + 6) % 7) * DAY_MS;
}

/** Kalenderwoche nach ISO 8601, z. B. `2026-KW52`. */
export function isoWeek(date: string): string {
  const thursday = new Date(monday(date) + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY_MS)) + 1;
  return `${year}-KW${String(week).padStart(2, '0')}`;
}

/** Montag und Sonntag einer Kalenderwoche. */
export function weekRange(week: string): { from: string; to: string } {
  const [year, number] = week.split('-KW').map(Number) as [number, number];
  const from = monday(`${year}-01-04`) + (number - 1) * 7 * DAY_MS;
  return { from: iso(from), to: iso(from + 6 * DAY_MS) };
}

/** Wichtiges zuerst, sonst nach Kennung (feste Reihenfolge). */
const ranked = (entries: NewsEntry[]) => [...entries].sort((a, b) => Number(b.important) - Number(a.important) || a.id.localeCompare(b.id));

const day = (date: string, entries: NewsEntry[], limit: number): NewsDay => ({ date, entries: ranked(entries).slice(0, limit), more: Math.max(0, entries.length - limit) });

export function planNews(news: { entries: NewsEntry[]; weeks: NewsWeek[] }, todayDate: string): NewsPlan {
  const yesterday = iso(utc(todayDate) - DAY_MS);
  const thisWeek = isoWeek(todayDate);
  const byDay = new Map<string, NewsEntry[]>();
  const byWeek = new Map<string, NewsEntry[]>();
  const current: NewsEntry[] = [];
  const push = (map: Map<string, NewsEntry[]>, key: string, entry: NewsEntry) => map.set(key, [...(map.get(key) ?? []), entry]);
  for (const entry of news.entries) {
    // Ein Datum in der Zukunft (falsche Geräteuhr, spätes Datum) zählt als heute.
    if (entry.date >= todayDate) current.push(entry);
    else if (entry.date === yesterday || isoWeek(entry.date) === thisWeek) push(byDay, entry.date, entry);
    else push(byWeek, isoWeek(entry.date), entry);
  }
  const summaries = new Map(news.weeks.filter((w) => w.week < thisWeek).map((w) => [w.week, w]));
  const weeks = [...new Set([...byWeek.keys(), ...summaries.keys()])].sort().reverse();
  return {
    today: current.length > 0 ? day(todayDate, current, TODAY_LIMIT) : null,
    days: [...byDay.keys()].sort().reverse().map((date) => day(date, byDay.get(date)!, DAY_LIMIT)),
    weeks: weeks.map((week) => {
      const all = byWeek.get(week) ?? [];
      const summary = summaries.get(week);
      return { week, ...weekRange(week), ...(summary ? { summary } : {}), entries: ranked(all).slice(0, DAY_LIMIT), more: Math.max(0, all.length - DAY_LIMIT) };
    }),
  };
}

/** Kennzeichen des Stands für den Punkt „Neu“: jüngstes Datum und Anzahl. */
export function newsStamp(entries: readonly NewsEntry[]): string {
  return `${entries.reduce((max, e) => (e.date > max ? e.date : max), '')}:${entries.length}`;
}
