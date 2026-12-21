import { THROW_DT, type ThrowSphere, type ThrowTarget } from '@brett-und-blatt/welt3d/light';

/*
 * Schneeballwiese `#/schneeball` (#2107, A2): gewaltfreies Wurfspiel. Zehn Schneebälle auf Schneemänner, wandernde
 * Zielscheiben und einen goldenen Schneemann; ein Treffer lässt das Ziel wackeln und zählt Punkte, mehr nicht. Es
 * gibt keine Waffen, keinen Schaden und keine Ziele aus Menschen; gezählt wird nur gegen den eigenen Bestwert (keine
 * Rangliste). Reine Logik ohne React und three.js; die Flugbahn rechnet der Baustein `throwable` aus `welt3d/light`.
 */

export const SNOW_BALLS = 10;
/** Abwurfpunkt (Hand auf Augenhöhe eines Kindes) und Standplatz. */
export const SNOW_ORIGIN: readonly [number, number, number] = [0, 1.4, 0];

export type SnowKind = 'schneemann' | 'scheibe' | 'gold';

export interface SnowTargetDef {
  id: string;
  kind: SnowKind;
  x: number;
  z: number;
  /** Punkte beim ersten Treffer. */
  points: number;
  /** Seitliche Fahrt: Ausschlag (m), Dauer eines Hin und Her (s), Phase (s). */
  move?: { amp: number; period: number; phase: number };
}

export const SNOW_TARGETS: readonly SnowTargetDef[] = [
  { id: 'mann-links', kind: 'schneemann', x: -3, z: -8, points: 1 },
  { id: 'mann-rechts', kind: 'schneemann', x: 3, z: -10, points: 1 },
  { id: 'mann-mitte', kind: 'schneemann', x: 0, z: -13, points: 1 },
  { id: 'scheibe-nah', kind: 'scheibe', x: 0, z: -9, points: 3, move: { amp: 4.5, period: 5, phase: 0 } },
  { id: 'scheibe-mitte', kind: 'scheibe', x: 0, z: -12, points: 3, move: { amp: 3.5, period: 4.2, phase: 1.3 } },
  { id: 'scheibe-fern', kind: 'scheibe', x: 0, z: -15, points: 3, move: { amp: 3, period: 5.6, phase: 2.4 } },
  { id: 'gold', kind: 'gold', x: 0, z: -17, points: 5, move: { amp: 2.4, period: 6, phase: 0.7 } },
];

export const SNOW_MAX_POINTS = SNOW_TARGETS.reduce((n, t) => n + t.points, 0);
/** Punkte für ein, zwei und drei Sterne. */
export const SNOW_STAR_POINTS = [5, 10, 15] as const;

/** Mittelpunkt eines Ziels zur Zeit `seconds` (Fahrt als Sinus, damit alles Funktion der Zeit ist). */
export function snowTargetX(def: SnowTargetDef, seconds: number): number {
  if (!def.move) return def.x;
  return def.x + def.move.amp * Math.sin(((seconds + def.move.phase) / def.move.period) * Math.PI * 2);
}

function spheresOf(def: SnowTargetDef, x: number): ThrowSphere[] {
  switch (def.kind) {
    case 'schneemann':
      return [
        { x, y: 0.55, z: def.z, r: 0.55 },
        { x, y: 1.4, z: def.z, r: 0.34 },
      ];
    case 'scheibe':
      return [{ x, y: 1.3, z: def.z, r: 0.5 }];
    case 'gold':
      return [
        { x, y: 0.6, z: def.z, r: 0.6 },
        { x, y: 1.5, z: def.z, r: 0.4 },
      ];
  }
}

/** Lage aller Ziele zum Schritt `steps` der Spieluhr (`THROW_DT` je Schritt). */
export function snowTargetsAt(steps: number): ThrowTarget[] {
  const seconds = steps * THROW_DT;
  return SNOW_TARGETS.map((def) => ({ id: def.id, spheres: spheresOf(def, snowTargetX(def, seconds)) }));
}

export interface SnowState {
  ballsLeft: number;
  points: number;
  /** Getroffene Ziele (Punkte gibt es je Ziel nur einmal). */
  hit: readonly string[];
}

export function newSnowState(): SnowState {
  return { ballsLeft: SNOW_BALLS, points: 0, hit: [] };
}

/** Ein geworfener Ball (mit oder ohne Treffer) und seine Punkte. Bei leerem Beutel passiert nichts. */
export function snowThrown(state: SnowState, hitId: string | null): { state: SnowState; gained: number; fresh: boolean } {
  if (state.ballsLeft <= 0) return { state, gained: 0, fresh: false };
  const def = hitId ? SNOW_TARGETS.find((t) => t.id === hitId) : undefined;
  const fresh = Boolean(def && !state.hit.includes(def.id));
  const gained = fresh && def ? def.points : 0;
  return {
    state: { ballsLeft: state.ballsLeft - 1, points: state.points + gained, hit: fresh && def ? [...state.hit, def.id] : state.hit },
    gained,
    fresh,
  };
}

export function snowStars(points: number): number {
  return SNOW_STAR_POINTS.filter((p) => points >= p).length;
}

export function snowWord(points: number): string {
  if (points >= SNOW_MAX_POINTS) return 'Alles getroffen!';
  const s = snowStars(points);
  if (s === 3) return 'Meisterwurf!';
  if (s === 2) return 'Sehr gut!';
  if (s === 1) return 'Gut gezielt';
  return 'Weiter üben';
}

export const SNOW_BEST_KEY = 'brett-und-blatt:schneeball-best';

export function loadSnowBest(store: Pick<Storage, 'getItem'> = localStorage): number | null {
  try {
    const v = Number(store.getItem(SNOW_BEST_KEY));
    return Number.isFinite(v) && v > 0 ? Math.min(v, SNOW_MAX_POINTS) : null;
  } catch {
    return null;
  }
}

export function saveSnowBest(points: number, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): number {
  const prev = loadSnowBest(store);
  const best = prev === null ? points : Math.max(prev, points);
  try {
    store.setItem(SNOW_BEST_KEY, String(best));
  } catch {
    /* Speicher voll oder gesperrt: der Bestwert bleibt eben nur für diese Sitzung. */
  }
  return best;
}
