import type { NewsEntry } from './news';

/*
 * Der Ausrufer verkündet Neuigkeiten als Tagesquests: höchstens drei Änderungen, die man besuchen kann, aus
 * `content/neuigkeiten/`. Zuerst das Neue seit dem letzten Besuch (jüngstes vorn), aufgefüllt mit den größten
 * (`wichtig: ja`) der letzten Woche; gibt es beides nicht, bleibt nur der normale Tagesauftrag. Abgehakt wird beim
 * Hingehen. Es gibt nichts zu gewinnen und nichts zu verlieren; der Stand liegt nur auf diesem Gerät.
 */

export const HERALD_NEWS_LIMIT = 3;
const WEEK_DAYS = 7;

export interface HeraldNewsState {
  /** Tag, für den die Auswahl gilt (JJJJ-MM-TT). */
  day: string;
  picks: string[];
  /** Schon besuchte Einträge. */
  done: string[];
  /** Jüngster beim letzten Besuch bekannte Tag und die Einträge dieses Tags: alles darüber hinaus ist neu. */
  markDate: string;
  markIds: string[];
  /** Seit dem letzten Besuch ist wirklich etwas dazugekommen (dann darf sich der Ausrufer mit dem Fenster melden). */
  announce: boolean;
}

/** Nur, was man antippen und ausprobieren kann: mit Ziel in der App und ohne besondere Voraussetzung. */
export function visitable(entry: NewsEntry): boolean {
  return !!entry.link && entry.link !== '#/neuigkeiten' && !entry.needs;
}

const newestFirst = (a: NewsEntry, b: NewsEntry) => b.date.localeCompare(a.date) || Number(b.important) - Number(a.important) || a.id.localeCompare(b.id);
const biggestFirst = (a: NewsEntry, b: NewsEntry) => Number(b.important) - Number(a.important) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

/** Wohin der Knopf führt: die Seite, in Mutschelbach zusätzlich die Stelle (`ziel`). */
const place = (link: string) => link.split('?')[0]! + (/[?&]ziel=[^&]*/.exec(link)?.[0].slice(1) ?? '');

function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

/** Auswahl des Tages. Am selben Tag bleibt sie stehen, damit die Haken nicht verrutschen. */
export function pickHeraldNews(state: HeraldNewsState | null, entries: readonly NewsEntry[], today: string): HeraldNewsState {
  if (state?.day === today) return state;
  const all = entries.filter(visitable);
  const done = new Set(state?.done);
  const open = all.filter((e) => !done.has(e.id));
  const fresh = state ? open.filter((e) => e.date > state.markDate || (e.date === state.markDate && !state.markIds.includes(e.id))).sort(newestFirst) : [];
  const since = daysBefore(today, WEEK_DAYS - 1);
  const week = open.filter((e) => e.date >= since && !fresh.includes(e)).sort(biggestFirst);
  const markDate = all.reduce((max, e) => (e.date > max ? e.date : max), '');
  const present = new Set(all.map((e) => e.id));
  // Drei verschiedene Ziele, nicht dreimal derselbe Ort.
  const places = new Map<string, string>();
  for (const e of [...fresh, ...week]) if (!places.has(place(e.link!))) places.set(place(e.link!), e.id);
  return {
    day: today,
    picks: [...places.values()].slice(0, HERALD_NEWS_LIMIT),
    done: [...done].filter((id) => present.has(id)),
    markDate,
    markIds: all.filter((e) => e.date === markDate).map((e) => e.id),
    announce: fresh.length > 0,
  };
}

export const HERALD_NEWS_KEY = 'brett-und-blatt:ausrufer-neu';

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === 'string');

export function loadHeraldNews(): HeraldNewsState | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(HERALD_NEWS_KEY) ?? 'null') as Partial<HeraldNewsState> | null;
    if (!raw || typeof raw.day !== 'string' || typeof raw.markDate !== 'string' || !strings(raw.picks) || !strings(raw.done) || !strings(raw.markIds)) return null;
    return { day: raw.day, picks: raw.picks, done: raw.done, markDate: raw.markDate, markIds: raw.markIds, announce: raw.announce === true };
  } catch {
    return null;
  }
}

export function saveHeraldNews(state: HeraldNewsState): void {
  try {
    window.localStorage.setItem(HERALD_NEWS_KEY, JSON.stringify(state));
  } catch {
    // Ohne Speicher wird die Auswahl beim nächsten Start neu getroffen.
  }
}
