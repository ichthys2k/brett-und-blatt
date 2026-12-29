import { BENCH_BODY_MAX, BENCH_KEEP, BENCH_KEEP_DAYS, parseBenchReport, type BenchReport } from '@brett-und-blatt/online';

/*
 * `POST /benchmark` und `GET /benchmark` (docs/benchmark.md): Läufe von `#/benchmark`. Gespeichert wird nur, was
 * `parseBenchReport` durchlässt, dazu der Zeitpunkt; kein Absender. Höchstens `BENCH_KEEP` Läufe, `BENCH_KEEP_DAYS` Tage.
 */

const PREFIX = 'bench:';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface BenchStorage {
  put<T>(key: string, value: T): Promise<void>;
  delete(keys: string[]): Promise<number>;
  list<T>(options: { prefix: string }): Promise<Map<string, T>>;
}

export interface BenchEntry extends BenchReport {
  /** Zeitpunkt des Eingangs (UTC, ISO). */
  at: string;
}

/** Alle Läufe, neueste zuerst; Abgelaufenes und Überzähliges wird dabei gelöscht. */
export async function benchRuns(storage: BenchStorage, now: number): Promise<BenchEntry[]> {
  const all = [...(await storage.list<BenchEntry>({ prefix: PREFIX }))].sort(([a], [b]) => (a < b ? 1 : -1));
  const oldest = new Date(now - BENCH_KEEP_DAYS * DAY_MS).toISOString();
  const keep = all.filter(([, run], i) => i < BENCH_KEEP && run.at >= oldest);
  const gone = all.filter((entry) => !keep.includes(entry)).map(([key]) => key);
  for (let i = 0; i < gone.length; i += 128) await storage.delete(gone.slice(i, i + 128));
  return keep.map(([, run]) => run);
}

export async function recordBench(storage: BenchStorage, report: BenchReport, now: number): Promise<void> {
  const at = new Date(now).toISOString();
  await storage.put<BenchEntry>(`${PREFIX}${at}:${report.run}`, { ...report, at });
  await benchRuns(storage, now);
}

export interface BenchDeps {
  /** Wartezeit der Bremse in Sekunden (0: frei). */
  brake: () => Promise<number>;
  record: (report: BenchReport) => Promise<void>;
}

export async function handleBenchReport(bodyText: string, deps: BenchDeps): Promise<{ status: 204 | 400 | 413 | 429; retryAfter?: number }> {
  if (bodyText.length > BENCH_BODY_MAX) return { status: 413 };
  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return { status: 400 };
  }
  const report = parseBenchReport(body);
  if (!report) return { status: 400 };
  const seconds = await deps.brake();
  if (seconds) return { status: 429, retryAfter: seconds };
  await deps.record(report);
  return { status: 204 };
}
