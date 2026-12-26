/**
 * Fahrplan für die offene Welt. Diese Datei importiert bewusst nichts: Die Welt liest den Auszug
 * aus dem Spielstand und lässt die Wagen danach fahren, ohne den Kern zu laden.
 */
export interface TimetableEntry {
  from: number;
  to: number;
  ware: string;
  capacity: number;
  /** Einfache Fahrt in Takten. */
  travel: number;
  /** Geschätzte Dauer eines Umlaufs samt Laden und Entladen. */
  round: number;
  /** `out` fährt hin, `unload` entlädt, `back` fährt zurück, `dock` lädt. */
  phase: 'out' | 'unload' | 'back' | 'dock';
  /** Beginn der Phase. */
  since: number;
  load: number;
}

export interface Timetable {
  format: 1;
  ticksPerSecond: number;
  /** Takt, zu dem der Auszug entstand. */
  tick: number;
  entries: TimetableEntry[];
}

export interface WagonPosition {
  phase: TimetableEntry['phase'];
  /** Anteil der Strecke vom Startort zum Ziel, 0 bis 1. Nur fürs Bild. */
  along: number;
  loaded: boolean;
}

/** Wo der Wagen zum Takt `tick` ist. Nach der gespeicherten Phase pendelt er im bekannten Umlauf weiter. */
export function wagonAt(entry: TimetableEntry, tick: number): WagonPosition {
  const { travel, phase, since } = entry;
  const elapsed = Math.max(0, tick - since);
  // Ein stehender Wagen bleibt stehen, bis der Kern wieder rechnet: Ob er voll wird, weiß nur der.
  if (phase === 'dock') return { phase, along: 0, loaded: false };
  if (phase === 'unload') return { phase, along: 1, loaded: true };
  if (phase === 'back' && elapsed < travel) return { phase, along: 1 - elapsed / travel, loaded: false };
  const round = Math.max(entry.round, 2 * travel);
  const wait = round - 2 * travel;
  const offset = phase === 'out' ? elapsed : elapsed - travel - wait;
  if (offset < 0) return { phase: 'dock', along: 0, loaded: false };
  const at = offset % round;
  if (at < travel) return { phase: 'out', along: at / travel, loaded: true };
  if (at < 2 * travel) return { phase: 'back', along: 2 - at / travel, loaded: false };
  return { phase: 'dock', along: 0, loaded: false };
}

/** Liest den gespeicherten Auszug, `null` bei fremdem oder beschädigtem Inhalt. */
export function readTimetable(text: string): Timetable | null {
  try {
    const value = JSON.parse(text) as Timetable;
    return value?.format === 1 && Array.isArray(value.entries) ? value : null;
  } catch {
    return null;
  }
}
