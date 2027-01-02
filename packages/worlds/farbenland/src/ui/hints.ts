import { BUILDINGS, SUPPLY_MAX } from '../data';
import type { AlertTone } from '@brett-und-blatt/hud/light';
import type { BuildingKind } from '../types';

/*
 * Engpasshinweise in Worten (Strategie-UI S6 #2132): was fehlt und was man tun kann. Rein und nur aus der Sicht des
 * eigenen Teams; nichts über das andere Team.
 */

export interface TeamStand {
  color: number;
  wood: number;
  used: number;
  supply: number;
  /** Bauern ohne Auftrag. */
  idle: number;
  /** Bauern, die gerade Farbe bzw. Holz tragen. */
  carryColor: number;
  carryWood: number;
  /** Eine Hütte ist im Bau. */
  hutComing: boolean;
  /** Eigenes Gebäude, das gerade stark umgefärbt ist. */
  faded: BuildingKind | null;
}

export interface Hint {
  kind: 'plaetze' | 'ausbessern' | 'frei' | 'holz' | 'farbe';
  text: string;
  tone: AlertTone;
}

export const HINT_LOW = { color: 20, wood: 20, idle: 2 } as const;
/** Erst nach dieser Spielzeit (s), wenn die ersten Bauern unterwegs sind. */
export const HINT_START = 30;
/** Ein Engpass muss so lange (s) bestehen, bevor er gemeldet wird. */
export const HINT_HOLD = 6;
/** Mindestabstand zwischen zwei Hinweisen und bis derselbe wiederkommt (s). */
export const HINT_GAP = 20;
export const HINT_AGAIN = 60;

/** Alle Engpässe, wichtigster zuerst. */
export function bottlenecks(s: TeamStand): Hint[] {
  const out: Hint[] = [];
  if (s.faded) out.push({ kind: 'ausbessern', tone: 'warn', text: `${BUILDINGS[s.faded].name} wird umgefärbt. Schickt Bauern zum Ausbessern.` });
  if (s.supply > 0 && s.supply < SUPPLY_MAX && s.used >= s.supply && !s.hutComing) out.push({ kind: 'plaetze', tone: 'warn', text: 'Alle Plätze sind belegt. Baut eine Hütte.' });
  if (s.idle >= HINT_LOW.idle) out.push({ kind: 'frei', tone: 'info', text: `${s.idle} Bauern haben nichts zu tun. Schickt sie sammeln oder bauen.` });
  if (s.wood < HINT_LOW.wood && s.carryWood === 0) out.push({ kind: 'holz', tone: 'info', text: 'Euch fehlt Holz. Schickt Bauern zu den Bäumen.' });
  if (s.color < HINT_LOW.color && s.carryColor === 0) out.push({ kind: 'farbe', tone: 'info', text: 'Euch fehlt Farbe. Schickt Bauern zu den Farbblumen.' });
  return out;
}

/** Bremst die Hinweise: erst wenn ein Engpass anhält, höchstens einer je `HINT_GAP`, derselbe erst nach `HINT_AGAIN`. */
export class Hinter {
  private since = new Map<string, number>();
  private shown = new Map<string, number>();
  private last = -Infinity;

  /** `t` = Spielzeit in Sekunden. */
  next(stand: TeamStand, t: number): Hint | null {
    const now = bottlenecks(stand);
    const kinds = new Set<string>(now.map((h) => h.kind));
    for (const k of [...this.since.keys()]) if (!kinds.has(k)) this.since.delete(k);
    for (const h of now) if (!this.since.has(h.kind)) this.since.set(h.kind, t);
    if (t < HINT_START || t - this.last < HINT_GAP) return null;
    const hint = now.find((h) => t - this.since.get(h.kind)! >= HINT_HOLD && t - (this.shown.get(h.kind) ?? -Infinity) >= HINT_AGAIN);
    if (!hint) return null;
    this.last = t;
    this.shown.set(hint.kind, t);
    return hint;
  }
}

/** Abstand der Messpunkte der Flächenkurve (s) und ihre Höchstzahl. */
export const AREA_STEP = 5;
export const AREA_POINTS = 72;

/** Hängt den Flächenanteil (Prozent) an die Kurve, höchstens alle `AREA_STEP` Sekunden. */
export function pushArea(history: { t: number; values: number[] }, t: number, percent: number): void {
  if (history.values.length > 0 && t - history.t < AREA_STEP) return;
  history.t = t;
  history.values = [...history.values, percent].slice(-AREA_POINTS);
}
