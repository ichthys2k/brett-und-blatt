/*
 * Protokoll einer gemeinsamen Stadt (#2577): wer wann was geändert hat, und wie die Leitung es zurücknimmt, ohne spätere Arbeit
 * anderer zu verlieren. Kennt weder Boden noch Häuser: Jede Änderung nennt einen Schlüssel mit dem Wert davor und danach, `null` heißt
 * „war nicht da“. Was in einem Wert hinter `#` steht, hilft nur beim Zurückholen und zählt beim Vergleichen nicht. Gerechnet wird überall gleich, ohne Uhr und Zufall. Regeln in docs/spiele/stadtwelt.md.
 */
export type Value = string | null;
export type Change = readonly [key: string, before: Value, after: Value];

export interface JournalEntry {
  who: string;
  /** Uhrzeit der gemeinsamen Reihe in Millisekunden: erste und letzte Tat darin. */
  from: number;
  to: number;
  /** Feld der Übersicht (`plotOf`), damit die Leitung nach Gebiet suchen kann. */
  plot: string;
  changes: readonly Change[];
}

/** So lange lässt sich etwas zurücknehmen, wie an der Baustelle der Stadt. */
export const JOURNAL_DAYS = 30;
export const JOURNAL_MAX = 20_000;
/** Taten einer Person an derselben Stelle in dieser Zeit werden ein Eintrag; sonst füllte jeder Spatenstich eine Zeile. */
const JOIN_MS = 60_000;
const PLOT_CM = 3200;

export const plotOf = (x: number, z: number): string => `${Math.floor(x / PLOT_CM)},${Math.floor(z / PLOT_CM)}`;
/** Mitte eines Felds in Metern. */
export const plotCentre = (plot: string): [x: number, z: number] => plot.split(',').map((n) => ((Number(n) + 0.5) * PLOT_CM) / 100) as [number, number];

/** Eine Zeile zum Ablegen; dieselbe Nummer ersetzt die frühere Fassung, ohne Änderungen fällt sie weg. */
export interface JournalRow extends JournalEntry {
  id: number;
}

interface Open {
  id: number;
  who: string;
  from: number;
  to: number;
  plot: string;
  changes: Map<string, Change>;
  dirty: boolean;
}

/**
 * Schreibt mit und hält nur die letzte Minute im Speicher; alles Ältere liegt beim Server. Taten einer Person im selben Feld
 * werden ein Eintrag, auch wenn andere anderswo dazwischenkommen, aber nie über jemanden hinweg, der dieselbe Stelle geändert hat.
 */
export class Journal {
  private readonly recent = new Map<number, Open>();
  private readonly mine = new Map<string, Open>();
  /** Schlüssel → Nummer des jüngsten Eintrags, der ihn geändert hat. */
  private readonly touched = new Map<string, number>();

  constructor(private nextId = 1) {}

  note(who: string, ms: number, plot: string, changes: readonly Change[]): void {
    const real = changes.filter(([, before, after]) => before !== after);
    if (real.length === 0) return;
    const place = `${who}|${plot}`;
    let entry = this.mine.get(place);
    if (!entry || ms - entry.from >= JOIN_MS || real.some(([key]) => (this.touched.get(key) ?? 0) > entry!.id)) {
      entry = { id: this.nextId++, who, from: ms, to: ms, plot, changes: new Map(), dirty: true };
      this.recent.set(entry.id, entry);
      this.mine.set(place, entry);
    }
    entry.to = ms;
    entry.dirty = true;
    for (const [key, before, after] of real) {
      const known = entry.changes.get(key);
      // `null` ist ein gültiger Wert davor.
      const first = known ? known[1] : before;
      if (first === after) entry.changes.delete(key);
      else entry.changes.set(key, [key, first, after]);
      this.touched.set(key, entry.id);
    }
  }

  /** Was seit dem letzten Aufruf dazukam, nach Nummer geordnet. Abgelegt wird es zusammen mit dem Stand. */
  take(ms: number): JournalRow[] {
    const rows: JournalRow[] = [];
    for (const entry of this.recent.values()) {
      if (entry.dirty) rows.push({ id: entry.id, who: entry.who, from: entry.from, to: entry.to, plot: entry.plot, changes: [...entry.changes.values()] });
      entry.dirty = false;
      if (ms - entry.from < JOIN_MS) continue;
      this.recent.delete(entry.id);
      if (this.mine.get(`${entry.who}|${entry.plot}`) === entry) this.mine.delete(`${entry.who}|${entry.plot}`);
    }
    for (const [key, id] of this.touched) if (!this.recent.has(id)) this.touched.delete(key);
    return rows;
  }
}

/** Wirft Abgelaufenes und zu viel Altes weg. */
export const pruned = (journal: readonly JournalEntry[], now: number): JournalEntry[] =>
  journal.filter(({ to }) => now - to <= JOURNAL_DAYS * 86_400_000).slice(-JOURNAL_MAX);

export interface RevertFilter {
  /** Ohne Angabe: alle. */
  who?: string;
  from: number;
  to: number;
  /** Nur diese Felder. */
  plots?: readonly string[] | ((plot: string) => boolean);
}

export interface RevertPlan {
  /** Was jetzt dort stehen soll. */
  changes: Change[];
  /** Stellen, die bleiben, weil danach jemand anders daran gebaut hat. */
  kept: number;
}

export const matches = (e: JournalEntry, { who, from, to, plots }: RevertFilter): boolean =>
  (who === undefined || e.who === who) && e.to >= from && e.from <= to && (plots === undefined || (typeof plots === 'function' ? plots(e.plot) : plots.includes(e.plot)));

const bare = (value: Value): Value => value && value.split('#', 1)[0]!;

/** Plant die Rücknahme gegen den jetzigen Stand. Zurückgenommen wird nur, was noch so dasteht, wie die Person es hinterlassen hat. */
export function planRevert(journal: readonly JournalEntry[], now: (key: string) => Value, filter: RevertFilter): RevertPlan {
  const planned = new Map<string, Value>();
  const kept = new Set<string>();
  // Von hinten nach vorn: Mehrere eigene Änderungen an derselben Stelle fallen eine nach der anderen.
  for (const entry of [...journal].reverse()) {
    if (!matches(entry, filter)) continue;
    for (const [key, before, after] of entry.changes) {
      const value = planned.has(key) ? planned.get(key)! : now(key);
      if (bare(value) === bare(after)) planned.set(key, before);
      else kept.add(key);
    }
  }
  const changes = [...planned].map(([key, value]): Change => [key, now(key), value]).filter(([, before, after]) => bare(before) !== bare(after));
  return { changes: changes.sort(([a], [b]) => (a < b ? -1 : 1)), kept: kept.size };
}

/** `plot`: das Feld, in dem die Person am meisten geändert hat. */
export interface PersonSummary {
  who: string;
  places: number;
  last: number;
  plot: string;
}

/** Je verändertem Feld, wie viele Stellen. */
export function changedPlots(journal: readonly JournalEntry[], filter: Pick<RevertFilter, 'from' | 'to'>): { plot: string; places: number }[] {
  const plots = new Map<string, Set<string>>();
  for (const e of journal) {
    if (!matches(e, filter)) continue;
    const keys = plots.get(e.plot) ?? new Set<string>();
    for (const [key] of e.changes) keys.add(key);
    plots.set(e.plot, keys);
  }
  return [...plots].map(([plot, keys]) => ({ plot, places: keys.size }));
}

/** Übersicht für die Leitung: je Person, wie viele Stellen sie in der Zeit geändert hat, wann zuletzt und wo vor allem. */
export function summary(journal: readonly JournalEntry[], filter: Omit<RevertFilter, 'who'>): PersonSummary[] {
  const people = new Map<string, { keys: Map<string, string>; last: number }>();
  for (const e of journal) {
    if (!matches(e, filter)) continue;
    const p = people.get(e.who) ?? { keys: new Map(), last: 0 };
    for (const [key] of e.changes) p.keys.set(key, e.plot);
    people.set(e.who, { keys: p.keys, last: Math.max(p.last, e.to) });
  }
  const busiest = (plots: Iterable<string>): string => {
    const counts = new Map<string, number>();
    for (const plot of plots) counts.set(plot, (counts.get(plot) ?? 0) + 1);
    return [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))[0]?.[0] ?? '';
  };
  return [...people].map(([who, { keys, last }]) => ({ who, places: keys.size, last, plot: busiest(keys.values()) })).sort((a, b) => b.last - a.last || (a.who < b.who ? -1 : 1));
}
