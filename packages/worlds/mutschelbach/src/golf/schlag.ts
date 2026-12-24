/*
 * Ein Schlag im Minigolf-Park (#2112) als kleine ganze Zahlen: Bahn, Ausgangslage, Richtung, Kraft und Takt. Daraus
 * rechnet jedes Gerät denselben Weg (`rollRun`), im Netz geht nie eine Bahnkurve über die Leitung.
 */
import { rollRun, turnCos, turnSin, type RollRun, type RollRunOptions, type RollVec } from '@brett-und-blatt/physik3d/roll';
import { bahn } from './bahnen';
import { rollBahn } from './netz';

/** Richtungen je voller Drehung (0 = Süden (+z), ein Viertel = Osten (+x)). */
export const RICHTUNGEN = 4096;
export const KRAFT_MAX = 100;
/** Lagen auf Tausendstel genau (1/1024 m, als Bruch exakt darstellbar). */
export const RASTER = 1024;
/** Der Takt bewegter Teile wiederholt sich nach so vielen Schritten (alle Rundenzeiten teilen ihn). */
export const TAKT_MAX = 240 * 45;

export interface Schlag {
  bahn: number;
  /** Ausgangslage in 1/1024 m vom Abschlag der Bahn aus. */
  von: readonly [number, number, number];
  richtung: number;
  kraft: number;
  takt: number;
}

/** Anfangstempo in m/s: unten fein, oben kräftig. */
export function tempo(kraft: number): number {
  const p = kraft / KRAFT_MAX;
  return 0.4 + 4.6 * p + 7 * p * p;
}

export function rastern(p: RollVec): [number, number, number] {
  return [Math.round(p[0] * RASTER), Math.round(p[1] * RASTER), Math.round(p[2] * RASTER)];
}

export function entrastern(p: readonly [number, number, number]): RollVec {
  return [p[0] / RASTER, p[1] / RASTER, p[2] / RASTER];
}

export function richtungVon(dx: number, dz: number): number {
  return ((Math.round((Math.atan2(dx, dz) / (2 * Math.PI)) * RICHTUNGEN) % RICHTUNGEN) + RICHTUNGEN) % RICHTUNGEN;
}

/** Rechnet den Schlag durch; `null` bei unbekannter Bahn. */
export function rechneSchlag(s: Schlag, options: Omit<RollRunOptions, 'tick'> = {}): RollRun | null {
  const welt = rollBahn(s.bahn);
  if (!welt) return null;
  const v = tempo(s.kraft);
  const turn = s.richtung / RICHTUNGEN;
  return rollRun(welt, entrastern(s.von), [turnSin(turn) * v, 0, turnCos(turn) * v], { ...options, tick: s.takt });
}

const ganz = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Prüft einen Schlag aus dem Netz: nur ganze Zahlen in ihren Grenzen, Ausgangslage im Grundriss der Bahn. */
export function istSchlag(x: unknown): x is Schlag {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  if (!ganz(s.bahn, 1, 99) || !ganz(s.richtung, 0, RICHTUNGEN - 1) || !ganz(s.kraft, 1, KRAFT_MAX) || !ganz(s.takt, 0, TAKT_MAX - 1)) return false;
  const b = bahn(s.bahn);
  if (!b || !Array.isArray(s.von) || s.von.length !== 3) return false;
  const [x0, z0, x1, z1] = b.box;
  return ganz(s.von[0], x0 * RASTER, x1 * RASTER) && ganz(s.von[1], 0, 6 * RASTER) && ganz(s.von[2], z0 * RASTER, z1 * RASTER);
}
