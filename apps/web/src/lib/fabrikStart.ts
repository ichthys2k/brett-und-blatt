import { localDate } from './news';

/** Ab diesem Tag steht „Meine Fabrik“ für alle da (#2577, Cornelius 30.12.2026); vorher führt nur `?fabrik=1` hin. */
export const FABRIK_START = '2027-01-03';

/** Gilt nach dem Ortsdatum des Geräts. */
export const fabrikOffen = (now: Date = new Date()): boolean => localDate(now) >= FABRIK_START;
