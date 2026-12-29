/** Aufträge der Leute, soweit sie sich nicht aus dem Gelände lesen lassen: gebrachte Waren und was abgeschlossen ist. */
import { WARES } from '@brett-und-blatt/fabrik';
import { tally, type Tally } from './bag';

export interface JobRecord {
  /** Kennung aus `packages/anliegen`. */
  readonly id: string;
  /** Abgeschlossen; das bleibt so, was auch immer danach mit dem Boden geschieht. */
  readonly done: boolean;
  /** Schon gebracht und verbaut, nach Nummer der Ware. */
  readonly brought: Tally;
}

const ID = /^[a-z0-9-]{1,40}$/;

export const jobRows = (jobs: readonly JobRecord[]): unknown[] => jobs.map(({ id, done, brought }) => [id, done ? 1 : 0, brought]);

/** Liest die gesicherten Zeilen. Ob es den Auftrag gibt, weiß nur, wer spielt: Fremde Kennungen bleiben erhalten. */
export function readJobs(v: unknown): JobRecord[] | 'unknown' | 'broken' {
  if (!Array.isArray(v)) return 'broken';
  const out: JobRecord[] = [];
  for (const row of v as unknown[]) {
    if (!Array.isArray(row) || row.length !== 3) return 'broken';
    const [id, done, brought] = row as unknown[];
    if (typeof id !== 'string' || !ID.test(id) || out.some((job) => job.id === id) || (done !== 0 && done !== 1) || !tally(brought)) return 'broken';
    if (!brought.every(([ware]) => WARES[ware])) return 'unknown';
    out.push({ id, done: done === 1, brought });
  }
  return out;
}
