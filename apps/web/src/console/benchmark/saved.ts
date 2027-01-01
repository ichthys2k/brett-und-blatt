/*
 * Der letzte Lauf bleibt auf dem Gerät. Lädt die Seite mitten im Lauf neu (Safari bei knappem Speicher, ein Update), steht
 * beim nächsten Öffnen da, wie weit er kam und an welcher Station er abbrach.
 */
import type { BenchReport, BenchStation } from '@brett-und-blatt/online';
import { emptyResult } from './report';

export const SAVED_KEY = 'brett-und-blatt:benchmark';
const KEEP_MS = 24 * 60 * 60 * 1000;

export interface SavedRun {
  at: number;
  report: BenchReport;
  /** Station, die gerade lief; `null`, wenn der Lauf zu Ende ist. */
  current: BenchStation | null;
  uploaded: boolean;
  /** Alle Stationen dieses Laufs in ihrer Reihenfolge. */
  queue?: BenchStation[];
  /** Station, bei der die Seite schon einmal neu geladen hat. */
  retried?: BenchStation;
}

/** So lange nach der letzten Station läuft ein Lauf nach dem Neuladen von selbst weiter. */
const RESUME_MS = 5 * 60 * 1000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const deviceStore = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function saveRun(run: SavedRun, store: Store | null = deviceStore()): void {
  try {
    store?.setItem(SAVED_KEY, JSON.stringify(run));
  } catch {
    // Voller oder gesperrter Speicher: dann eben ohne Merken.
  }
}

export function forgetRun(store: Store | null = deviceStore()): void {
  try {
    store?.removeItem(SAVED_KEY);
  } catch {
    // nichts zu tun
  }
}

export function loadRun(now = Date.now(), store: Store | null = deviceStore()): SavedRun | null {
  try {
    const run = JSON.parse(store?.getItem(SAVED_KEY) ?? 'null') as SavedRun | null;
    return run && now - run.at < KEEP_MS && Array.isArray(run.report?.stations) ? run : null;
  } catch {
    return null;
  }
}

/** Ein abgebrochener Lauf wird abgeschlossen; die Station, bei der er abbrach, zählt als nicht gestartet. */
export function closeRun(run: SavedRun): SavedRun {
  if (!run.current) return run;
  return { ...run, current: null, uploaded: false, report: { ...run.report, stations: [...run.report.stations, emptyResult(run.current)] } };
}

export interface Restored {
  run: SavedRun;
  /** Geht der Lauf von selbst weiter? */
  resume: boolean;
  /** Station, bei der er endgültig abbrach. */
  brokeAt: BenchStation | null;
}

/**
 * Was nach dem Neuladen mit dem gemerkten Lauf geschieht: Ein frischer Lauf mit offenen Stationen geht weiter. Lud die Seite
 * mitten in einer Station neu, bekommt diese einen zweiten Versuch; danach zählt sie als nicht gestartet.
 */
export function restoreRun(saved: SavedRun, now = Date.now()): Restored {
  const open = (run: SavedRun) => !!run.queue && run.report.stations.length < run.queue.length;
  if (now - saved.at > RESUME_MS || !open(saved)) return { run: closeRun(saved), resume: false, brokeAt: saved.current };
  if (!saved.current) return { run: saved, resume: true, brokeAt: null };
  if (saved.retried !== saved.current) return { run: { ...saved, current: null, retried: saved.current }, resume: true, brokeAt: null };
  const closed = closeRun(saved);
  return { run: closed, resume: open(closed), brokeAt: open(closed) ? null : saved.current };
}
