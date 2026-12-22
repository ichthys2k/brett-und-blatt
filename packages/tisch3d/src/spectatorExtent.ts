/**
 * Platzbedarf eines ganzen Tisches samt Händen, Ablagen und Schildern (reine Rechnung): Danach verkleinert bzw.
 * vergrößert der Zuschauermodus den Tisch auf eine vorgegebene Kantenlänge.
 */
import type { TableSpec } from '@brett-und-blatt/engine';
import { arenaSlot, heroSpot, manaSpot } from './arena';
import { CARD_H, HAND_RADIUS, aroundTable, chipsSpot, rowSlot, seatAngle } from './cards';
import { RACK_Z, ROW_STEP, type Vec3 } from './layout';
import { benchSlot } from './tiles';

export interface Extent {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Halbe Breite des breitesten Handfächers eines anderen Platzes: So ändert sich der Maßstab nicht mit jeder Karte. */
const HAND_HALF = 0.19;

export function spectatorExtent(spec: TableSpec): Extent {
  const e: Extent = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const add = (x: number, z: number, rx = 0, rz = rx) => {
    e.minX = Math.min(e.minX, x - rx);
    e.maxX = Math.max(e.maxX, x + rx);
    e.minZ = Math.min(e.minZ, z - rz);
    e.maxZ = Math.max(e.maxZ, z + rz);
  };
  const point = (p: Vec3, r: number) => add(p[0], p[2], r);
  const count = (zone: string) => spec.objects.filter((o) => o.spot.zone === zone).length;
  for (const z of spec.zones) {
    switch (z.kind) {
      case 'grid': {
        const [x, pz] = z.at ?? [0, 0];
        add(x, pz, Math.max(z.plate[0], z.cols * z.cell) / 2, Math.max(z.plate[1], z.rows * z.cell) / 2);
        break;
      }
      case 'points':
        if (z.plate[0] > 0) add(0, 0, z.plate[0] / 2, (z.shape === 'round' || z.shape === 'hex' ? z.plate[0] : z.plate[1]) / 2);
        for (const [x, pz] of z.points) add(x, pz, 0.03);
        break;
      case 'rack':
        // Das Gestell steht aufrecht: seine Höhe zählt mit, damit es höchstens 0,6 × Kantenlänge hoch wird.
        add(0, RACK_Z, (z.cols * z.cell) / 2, (z.rows * z.cell) / 1.2);
        break;
      case 'supply':
        if (z.style === 'single') break;
        if (z.style === 'row') {
          add(z.at[0], z.at[1], 0.025);
          add(z.at[0], z.at[1] + Math.max(0, count(z.id) - 1) * ROW_STEP, 0.025);
        } else add(z.at[0], z.at[1], 0.055);
        break;
      case 'pile':
      case 'stock':
        add(z.at[0], z.at[1], CARD_H / 2);
        break;
      case 'row':
        for (let i = 0; i < Math.max(1, count(z.id)); i++) point(rowSlot(z.at, i), CARD_H / 2);
        break;
      case 'seat-hand': {
        const angle = seatAngle(z.seat, spec.seating?.me ?? null, spec.seating?.count ?? 1);
        for (const x of [-HAND_HALF, HAND_HALF]) point(aroundTable([x, 0, HAND_RADIUS], angle), 0.04);
        break;
      }
      case 'trick':
        add(0, 0, 0.18);
        break;
      case 'chips':
        point(chipsSpot(z.seat, spec), 0.02);
        break;
      case 'bench':
        for (let i = 0; i < z.count; i++) point(benchSlot(i, z.count).position, 0.045);
        break;
      case 'dice':
        add(z.at[0], z.at[1], (z.values.length * (z.size ?? 0.05) * 1.6) / 2, (z.size ?? 0.05) * 1.3);
        break;
      case 'cup':
      case 'bell':
        add(z.at[0], z.at[1], 0.06);
        break;
      case 'sign': {
        const width = Math.min(0.9, 0.3 + Math.max(...z.lines.map((l) => [...l].length), 8) * 0.014);
        add(z.at?.[0] ?? 0, z.at?.[1] ?? -0.3, width / 2, 0.03);
        break;
      }
      case 'arena':
        for (let i = 0; i < z.slots; i++) point(arenaSlot(z, i, spec), 0.05);
        break;
      case 'hero':
        point(heroSpot(z, spec), 0.06);
        break;
      case 'mana':
        point(manaSpot(z, spec), 0.06);
        break;
      case 'meter':
        add(z.at[0], z.at[1], (z.width ?? 0.4) / 2 + 0.005, 0.02);
        break;
      default:
        break;
    }
  }
  return Number.isFinite(e.minX) ? e : { minX: -0.25, maxX: 0.25, minZ: -0.25, maxZ: 0.25 };
}

export const unionExtent = (a: Extent, b: Extent): Extent => ({ minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX), minZ: Math.min(a.minZ, b.minZ), maxZ: Math.max(a.maxZ, b.maxZ) });

/** Maßstab und Verschiebung, damit die Fläche mittig in ein Quadrat der Kantenlänge `size` passt. */
export function fitExtent(e: Extent, size: number): { scale: number; x: number; z: number } {
  // Kleine Tische (ein einzelner Becher) nicht ins Riesenhafte vergrößern.
  const scale = size / Math.max(0.3, e.maxX - e.minX, e.maxZ - e.minZ);
  return { scale, x: (-(e.minX + e.maxX) / 2) * scale, z: (-(e.minZ + e.maxZ) / 2) * scale };
}
