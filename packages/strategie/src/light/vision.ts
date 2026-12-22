import { cellAxis, cellIndex, type StratMap } from './map';

/*
 * Sicht je Team: 0 unbekannt, 1 schon gesehen, 2 gerade sichtbar. Der Host schickt einem Team nur, was es sieht
 * (wie `playerView` bei den Brettspielen); die Bühne und die Karte zeichnen daraus den Nebel.
 */
export const FOG_UNKNOWN = 0;
export const FOG_SEEN = 1;
export const FOG_VISIBLE = 2;

export interface Seer {
  x: number;
  z: number;
  /** Sichtweite in Metern. */
  sight: number;
}

export function createVision(m: Pick<StratMap, 'size'>): Uint8Array {
  return new Uint8Array(m.size * m.size);
}

/** Rechnet die Sicht neu: Sichtbares fällt auf „gesehen“ zurück, dann stempelt jeder Sehende seinen Kreis. */
export function updateVision(m: StratMap, vision: Uint8Array, seers: Iterable<Seer>): void {
  for (let i = 0; i < vision.length; i += 1) if (vision[i] === FOG_VISIBLE) vision[i] = FOG_SEEN;
  for (const s of seers) {
    const r = s.sight / m.cell;
    const cx = cellAxis(m, s.x);
    const cz = cellAxis(m, s.z);
    const z0 = Math.max(0, Math.ceil(cz - r));
    const z1 = Math.min(m.size - 1, Math.floor(cz + r));
    for (let z = z0; z <= z1; z += 1) {
      const w = Math.floor(Math.sqrt(Math.max(0, r * r - (z - cz) ** 2)));
      const x0 = Math.max(0, cx - w);
      const x1 = Math.min(m.size - 1, cx + w);
      vision.fill(FOG_VISIBLE, z * m.size + x0, z * m.size + x1 + 1);
    }
  }
}

export const canSee = (m: StratMap, vision: Uint8Array, x: number, z: number): boolean => vision[cellIndex(m, x, z)] === FOG_VISIBLE;
