/*
 * Karte der Strategie-Spiele: ein quadratisches Raster aus Feldern (Kantenlänge `cell` Meter), Mitte im Ursprung.
 * x nach rechts, z nach vorn (zum Betrachter). Rein und ohne three, React und DOM.
 */

/** 0 = kein Team (neutral), 1 = Brett, 2 = Blatt. */
export type TeamId = 0 | 1 | 2;
export const TEAMS: readonly (1 | 2)[] = [1, 2];
export const otherTeam = (t: TeamId): TeamId => (t === 1 ? 2 : t === 2 ? 1 : 0);

export interface TeamInfo {
  id: 1 | 2;
  name: string;
  /** Kräftige Farbe (Figuren, Fahnen, Karte). Blau und Orange bleiben bei Farbfehlsichtigkeit unterscheidbar. */
  color: string;
  /** Farbe des eingefärbten Bodens. */
  paint: string;
  /** Zeichen neben der Farbe, damit Farbe nie allein steht. */
  mark: 'karo' | 'blatt';
}

export const TEAM_INFO: Readonly<Record<1 | 2, TeamInfo>> = {
  1: { id: 1, name: 'Team Brett', color: '#2f66c4', paint: '#5f93e6', mark: 'karo' },
  2: { id: 2, name: 'Team Blatt', color: '#d9681d', paint: '#f29a4b', mark: 'blatt' },
};

export interface StratMap {
  /** Felder je Kante. */
  size: number;
  /** Kantenlänge eines Felds in Metern. */
  cell: number;
  /** 1 = nicht begehbar. */
  blocked: Uint8Array;
  /** Wächst bei jeder Änderung an `blocked` (Flussfelder veralten dann). */
  version: number;
}

export function createStratMap(size: number, cell = 1): StratMap {
  return { size, cell, blocked: new Uint8Array(size * size), version: 0 };
}

export const halfOf = (m: Pick<StratMap, 'size' | 'cell'>): number => (m.size * m.cell) / 2;
export const cellAxis = (m: Pick<StratMap, 'size' | 'cell'>, v: number): number =>
  Math.max(0, Math.min(m.size - 1, Math.floor((v + halfOf(m)) / m.cell)));
export const cellIndex = (m: Pick<StratMap, 'size' | 'cell'>, x: number, z: number): number => cellAxis(m, z) * m.size + cellAxis(m, x);
export const axisWorld = (m: Pick<StratMap, 'size' | 'cell'>, c: number): number => (c + 0.5) * m.cell - halfOf(m);
export const insideCell = (m: Pick<StratMap, 'size'>, cx: number, cz: number): boolean => cx >= 0 && cz >= 0 && cx < m.size && cz < m.size;

export function isBlockedAt(m: StratMap, x: number, z: number): boolean {
  const h = halfOf(m);
  if (x < -h || z < -h || x > h || z > h) return true;
  return m.blocked[cellIndex(m, x, z)] === 1;
}

export function setBlocked(m: StratMap, cx: number, cz: number, on: boolean): void {
  if (!insideCell(m, cx, cz)) return;
  const i = cz * m.size + cx;
  const v = on ? 1 : 0;
  if (m.blocked[i] === v) return;
  m.blocked[i] = v;
  m.version += 1;
}

/** Hält einen Punkt im Spielfeld (mit Rand). */
export function clampToMap(m: StratMap, x: number, z: number, margin = 0.5): [number, number] {
  const h = halfOf(m) - margin;
  return [Math.max(-h, Math.min(h, x)), Math.max(-h, Math.min(h, z))];
}

/** Nächstes freies Feld (Ringsuche) um einen Punkt, als Weltpunkt; `null`, wenn im Umkreis alles belegt ist. */
export function nearestFree(m: StratMap, x: number, z: number, maxRing = 12): [number, number] | null {
  if (!isBlockedAt(m, x, z)) return [x, z];
  const cx = cellAxis(m, x);
  const cz = cellAxis(m, z);
  for (let r = 1; r <= maxRing; r += 1) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (!insideCell(m, nx, nz) || m.blocked[nz * m.size + nx]) continue;
        const wx = axisWorld(m, nx);
        const wz = axisWorld(m, nz);
        const d = (wx - x) ** 2 + (wz - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = [wx, wz];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Freie gerade Linie zwischen zwei Punkten (Abtastung alle 0,35 Felder, mit halber Figurenbreite). */
export function lineFree(m: StratMap, ax: number, az: number, bx: number, bz: number, radius = 0.35): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return !isBlockedAt(m, bx, bz);
  const nx = (-dz / len) * radius;
  const nz = (dx / len) * radius;
  const steps = Math.max(1, Math.ceil(len / (m.cell * 0.35)));
  for (let i = 0; i <= steps; i += 1) {
    const x = ax + (dx * i) / steps;
    const z = az + (dz * i) / steps;
    if (isBlockedAt(m, x + nx, z + nz) || isBlockedAt(m, x - nx, z - nz)) return false;
  }
  return true;
}
