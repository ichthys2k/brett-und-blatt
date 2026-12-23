/*
 * Gemeinsamer Startwert-Dienst (#2369): Tagesaufgabe, „Gleiches Blatt noch einmal“, geteilte Startwerte und eigene Bestwerte.
 * Reine Logik ohne Browser und Speicher – alles bleibt auf dem Gerät, der Server erfährt nichts davon.
 *
 * Ein Spiel meldet seine Eignung im Steckbrief (`GameInfo.daily`) und liefert seinen Wert über `GameModule.dailyScore`.
 *
 * Regeln für Bestwerte („sauber“): Es zählt nur eine zu Ende gespielte Partie mit genau einem Menschen, ohne Aufgeben, ohne
 * Tipp und ohne Zurücknehmen (`SessionConfig.assisted`), bei der jeder Zug dieses Platzes selbst gemacht wurde (kein
 * Computer-Zug nach Zeitablauf, kein Vorspielen) und ohne eigenen Stoff (verborgene Optionen). Ein neuer Versuch desselben
 * Blatts zählt wieder. Es gibt keine Serien und keine Ranglisten.
 */
import { canonicalJson } from './canonical';
import { resolveOptions } from './module-helpers';
import { hashSeed } from './random';
import type { LogEntry, SessionConfig } from './session';
import type { AnyGameModule, Options, Result } from './types';

/** Zeitzone, nach der die Tagesaufgabe wechselt – auf allen Geräten dieselbe. */
const DAILY_ZONE = 'Europe/Berlin';

/** Erlaubte Startwerte aus Links (Zufalls-Startwerte und Tagesaufgaben). */
export const SHEET_SEED_PATTERN = /^[a-z0-9-]{1,80}$/;

/** Datum `JJJJ-MM-TT` in Europe/Berlin. */
export function dailyDate(now: number = Date.now()): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: DAILY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * Die Optionen, die das Blatt bestimmen: aufgelöst, nur sichtbare und gerade wirksame (`when`), ohne reine Darstellung
 * (`GameDaily.ignore`) und ohne verborgene Werte.
 */
export function sheetOptions(module: AnyGameModule, options: Options = {}): Options {
  const resolved = resolveOptions(module, options);
  const ignore = new Set(module.info.daily?.ignore ?? []);
  const out: Options = {};
  for (const spec of module.options) {
    if (spec.hidden || ignore.has(spec.id)) continue;
    if (spec.when && !Object.entries(spec.when).every(([id, values]) => values.includes(resolved[id] ?? ''))) continue;
    out[spec.id] = resolved[spec.id]!;
  }
  return out;
}

/** Steckt in den Optionen eigener Stoff (verborgene Option mit eigenem Wert)? Dann lässt sich das Blatt nicht teilen. */
export function hasOwnContent(module: AnyGameModule, options: Options): boolean {
  return module.options.some((spec) => spec.hidden && options[spec.id] !== undefined && options[spec.id] !== spec.default);
}

/** Optionen der Tagesaufgabe: die gewählten, ergänzt um die festen Vorgaben des Spiels (`GameDaily.force`). */
export function dailyOptions(module: AnyGameModule, options: Options = {}): Options {
  return sheetOptions(module, { ...options, ...module.info.daily?.force });
}

/** Startwert der Tagesaufgabe aus Datum, Spiel und Optionen. */
export function dailySeed(date: string, module: AnyGameModule, options: Options = {}): string {
  const [a, b] = hashSeed(`${date}/${module.info.id}/${canonicalJson(sheetOptions(module, options))}`);
  return `tag-${date}-${a.toString(36)}${b.toString(36)}`;
}

/** Ist der Startwert die Tagesaufgabe zu diesen Optionen? Dann ihr Datum, sonst null. */
export function dailyDateOf(seed: string, module: AnyGameModule, options: Options): string | null {
  const date = /^tag-(\d{4}-\d{2}-\d{2})-/.exec(seed)?.[1];
  return date && dailySeed(date, module, options) === seed ? date : null;
}

/**
 * Unter welchem Schlüssel Bestwerte zählen: Spiel, Regelstand, Optionen des Blatts, Zeit und Besetzung. null, wenn die
 * Partie nicht vergleichbar ist (nicht geeignet, nicht genau ein Mensch, eigener Stoff).
 */
export function sheetKey(module: AnyGameModule, config: SessionConfig): string | null {
  const { info } = module;
  if (!info.daily || config.seats.filter((seat) => seat.kind === 'human').length !== 1 || hasOwnContent(module, config.options)) return null;
  const seats = config.seats.map((seat) => (seat.kind === 'human' ? 'mensch' : `${seat.botId ?? 'bot'}:${seat.level ?? 'medium'}`));
  return canonicalJson([info.id, info.ruleVersion, sheetOptions(module, config.options), config.time.kind === 'none' ? null : config.time, seats]);
}

/** Was eine beendete Partie zum Zählen braucht. */
export interface SheetRun {
  config: SessionConfig;
  log: readonly LogEntry[];
  result: Result | null;
  forfeit: unknown;
  state: unknown;
}

/** Wurde die Partie ohne Hilfe von außen gespielt? */
export function isCleanRun(run: Pick<SheetRun, 'config' | 'log'>): boolean {
  if (run.config.assisted) return false;
  return run.log.every((entry) => entry.actor === 'system' || run.config.seats[entry.actor]?.kind !== 'human' || entry.cause === 'player');
}

/** Der Wert, mit dem diese Partie als Bestwert zählen darf, sonst null. */
export function sheetScore(module: AnyGameModule, run: SheetRun): number | null {
  if (!run.result || run.forfeit || sheetKey(module, run.config) === null || !isCleanRun(run)) return null;
  const seat = run.config.seats.findIndex((s) => s.kind === 'human');
  const score = module.dailyScore?.(run.state, seat) ?? null;
  return score !== null && Number.isFinite(score) ? score : null;
}

/** Eigene Bestwerte: je Schlüssel der beste Wert überhaupt und der beste der jüngsten Tagesaufgabe. */
export interface SheetBest {
  best: number;
  day?: { date: string; best: number };
}
export type SheetBook = Record<string, SheetBest>;

/** So viele Einstellungen behält das Buch (die ältesten fallen zuerst). */
export const SHEET_BOOK_MAX = 200;

/** Macht aus gespeicherten Daten ein gültiges Buch. */
export function sanitizeSheetBook(value: unknown): SheetBook {
  const out: SheetBook = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>).slice(-SHEET_BOOK_MAX)) {
    if (!key.startsWith('[') || !raw || typeof raw !== 'object') continue;
    const { best, day } = raw as { best?: unknown; day?: { date?: unknown; best?: unknown } };
    if (typeof best !== 'number' || !Number.isFinite(best)) continue;
    out[key] = { best, ...(day && typeof day.date === 'string' && typeof day.best === 'number' && Number.isFinite(day.best) ? { day: { date: day.date, best: day.best } } : {}) };
  }
  return out;
}

export interface SheetRecord {
  book: SheetBook;
  entry: SheetBest;
  /** Neuer Bestwert (auch der erste). */
  isBest: boolean;
}

/** Trägt einen Wert ein. `date`: Datum, wenn die Partie eine Tagesaufgabe war; ältere Tage überschreiben keinen jüngeren. */
export function recordSheet(book: SheetBook, key: string, score: number, better: 'higher' | 'lower', date: string | null): SheetRecord {
  const beats = (value: number, old: number) => (better === 'higher' ? value > old : value < old);
  const old = book[key];
  const isBest = !old || beats(score, old.best);
  const entry: SheetBest = { best: isBest ? score : old.best };
  let day = old?.day;
  if (date && (!day || date > day.date || (date === day.date && beats(score, day.best)))) day = { date, best: score };
  if (day) entry.day = day;
  const next: SheetBook = { ...book };
  delete next[key];
  next[key] = entry;
  for (const stale of Object.keys(next).slice(0, -SHEET_BOOK_MAX)) delete next[stale];
  return { book: next, entry, isBest };
}
