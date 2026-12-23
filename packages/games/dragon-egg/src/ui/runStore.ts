/**
 * Der gespeicherte Lauf allein (#2184): liegt je Pass unter einem eigenen Schlüssel und reist als Pass-Block
 * `drachenei` mit. Ein beendeter Lauf hinterlässt nur seinen Zeitpunkt, damit kein Gerät ihn zurückbringt.
 * Gespeichert wird aus der Sicht: Lage, Decks und Angebote stimmen, die Ziehfolge wird beim Fortsetzen neu gemischt.
 */
import { sampleRunHidden, type RunState, type RunView } from '@brett-und-blatt/abenteuer';
import { Rng } from '@brett-und-blatt/engine';
import { registerPassBlock, requestPassSync } from '@brett-und-blatt/ui/sync';
import { MAX_SAVE_LENGTH, resumedRun } from '../rules';

export const RUN_KEY = 'brett-und-blatt:dragon-egg:lauf';

export interface RunSlot {
  at: number;
  /** Auch ein Lauf einer anderen Regelfassung bleibt liegen; fortsetzen lässt er sich nicht. */
  run: RunState | null;
}

export function sanitizeRunSlot(value: unknown): RunSlot {
  const slot = value as { at?: unknown; run?: unknown } | null;
  const at = typeof slot?.at === 'number' && Number.isFinite(slot.at) ? slot.at : 0;
  const run = slot?.run as RunState | null | undefined;
  const keep = typeof run === 'object' && run !== null && typeof run.version === 'number' && JSON.stringify(run).length <= MAX_SAVE_LENGTH;
  return { at, run: keep ? run : null };
}

export const mergeRunSlots = (a: RunSlot, b: RunSlot): RunSlot => (b.at > a.at ? b : a);

export function readRunSlot(): RunSlot {
  try {
    return sanitizeRunSlot(JSON.parse(window.localStorage.getItem(RUN_KEY) ?? 'null'));
  } catch {
    return { at: 0, run: null };
  }
}

function write(slot: RunSlot): void {
  try {
    window.localStorage.setItem(RUN_KEY, JSON.stringify(slot));
  } catch {
    // Ohne Speicher bleibt der Lauf nur in der laufenden Partie.
  }
}

/** Der Lauf, der sich fortsetzen lässt; `outdated`: Es liegt einer da, der nicht mehr zu den Regeln passt. */
export function savedRun(): { run: RunState | null; outdated: boolean } {
  const { run } = readRunSlot();
  const resumable = run ? resumedRun(JSON.stringify(run), 1) : null;
  return { run: resumable, outdated: run !== null && resumable === null };
}

/** Merkt sich den Stand eines Laufs allein bzw. räumt ihn weg, wenn er zu Ende ist. */
export function keepRun(view: RunView): void {
  if (view.players.length !== 1) return;
  const stored = readRunSlot().run;
  if (view.outcome) {
    // Nur den eigenen Lauf wegräumen, nicht einen anderen gespeicherten.
    if (stored && JSON.stringify(stored.map) === JSON.stringify(view.map)) {
      write({ at: Date.now(), run: null });
      requestPassSync();
    }
    return;
  }
  // Vor dem ersten Schritt gibt es nichts zu bewahren; ein alter Lauf bleibt so lange liegen.
  if (view.position === null) return;
  // Aufgaben und Antworten gehören nicht in den gespeicherten Lauf; der Stoff wird beim Fortsetzen neu gewählt.
  const { charge: _charge, ...plain } = view as RunView & { charge?: unknown };
  const run = sampleRunHidden(plain, Rng.fromSeed(JSON.stringify([view.position, view.players, view.phase])));
  const text = JSON.stringify(run);
  if (text.length > MAX_SAVE_LENGTH || text === JSON.stringify(stored)) return;
  write({ at: Date.now(), run });
  if (stored?.position !== run.position || stored.phase.kind !== run.phase.kind) requestPassSync();
}

registerPassBlock<RunSlot>({
  name: 'drachenei',
  read: readRunSlot,
  write,
  sanitize: sanitizeRunSlot,
  merge: mergeRunSlots,
  same: (a, b) => JSON.stringify(sanitizeRunSlot(a)) === JSON.stringify(sanitizeRunSlot(b)),
});
