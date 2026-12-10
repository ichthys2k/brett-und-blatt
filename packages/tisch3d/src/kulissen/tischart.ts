/**
 * Tischart und Grundfläche (#1498): reine Rechnung aus der Tischbeschreibung, ohne three.js.
 * Die erste Tischbeschreibung einer Partie entscheidet; spätere Vorräte (z. B. geschlagene Steine)
 * verschieben die Kulisse nicht mehr.
 */
import type { TableSpec, Zone } from '@brett-und-blatt/engine';
import { RACK_Z, ROW_STEP } from '../layout';
import type { Footprint, TableKind } from './types';

const CARD_ZONES = new Set<Zone['kind']>(['hand', 'seat-hand', 'pile', 'stock', 'row', 'trick', 'chips', 'bell']);

const hasPlate = (z: Zone): boolean => (z.kind === 'grid' || z.kind === 'points') && z.plate[0] > 0;

/**
 * Tischart aus den Zonen (Reihenfolge der Regeln zählt):
 * Kampftisch → Karten → Würfel → Gestell → Legebank → Felder je Platz → Sternbrett → Brett → ohne.
 */
export function tableKindOf(spec: TableSpec): TableKind {
  const kinds = new Set(spec.zones.map((z) => z.kind));
  if (kinds.has('arena') || kinds.has('hero')) return 'kampf';
  if (spec.zones.some((z) => CARD_ZONES.has(z.kind))) return 'karten';
  if (kinds.has('cup') || kinds.has('dice')) return 'wuerfel';
  if (kinds.has('rack')) return 'gestell';
  if (kinds.has('bench')) return 'lege';
  // Eigene Raster an den Plätzen (Schiffe versenken, Tiefflug): mindestens zwei aus der Mitte gerückte Raster.
  const placed = spec.zones.filter((z) => z.kind === 'grid' && z.at !== undefined && (z.at[0] !== 0 || z.at[1] !== 0));
  if (placed.length >= 2) return 'plaetze';
  if (spec.zones.some((z) => z.kind === 'points' && z.shape === 'hex' && z.plate[0] > 0)) return 'stern';
  if (spec.zones.some(hasPlate)) return 'brett';
  // Karten ohne Kartenzone (z. B. Symbole auf Punkten ohne Platte) gehören an den Kartentisch.
  if (spec.objects.some((o) => o.kind === 'card')) return 'karten';
  return 'ohne';
}

/** Rand um Dinge neben dem Brett (Schale, Becher …), damit die Kulisse nicht hineinragt. */
const BOWL_R = 0.055;
const CUP_R = 0.06;
const DICE_R = 0.08;
const ROW_R = 0.025;

/** Grundfläche aus Platten, Gestell, Vorräten, Bechern und Würfeln. Ohne Brett: Kreis von 0,25 m. */
export function tableFootprint(spec: TableSpec): Footprint {
  let halfWidth = 0;
  let halfDepth = 0;
  let radius = 0;
  let shape: Footprint['shape'] = 'rect';
  let mainArea = 0;
  const reach = (x: number, z: number, r = 0) => {
    radius = Math.max(radius, Math.hypot(x, z) + r);
  };
  for (const z of spec.zones) {
    switch (z.kind) {
      case 'grid':
      case 'points': {
        if (z.plate[0] <= 0) {
          // Ohne Platte zählen die Punkte bzw. Felder selbst.
          if (z.kind === 'points') for (const [x, pz] of z.points) reach(x, pz, 0.03);
          continue;
        }
        const round = z.kind === 'points' && (z.shape === 'round' || z.shape === 'hex');
        const [ox, oz] = z.kind === 'grid' ? (z.at ?? [0, 0]) : [0, 0];
        const hw = z.plate[0] / 2;
        const hd = round ? hw : z.plate[1] / 2;
        halfWidth = Math.max(halfWidth, Math.abs(ox) + hw);
        halfDepth = Math.max(halfDepth, Math.abs(oz) + hd);
        if (round) reach(ox, oz, hw);
        else for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) reach(ox + sx * hw, oz + sz * hd);
        const area = z.plate[0] * (round ? z.plate[0] : z.plate[1]);
        if (area > mainArea) {
          mainArea = area;
          shape = round ? 'round' : 'rect';
        }
        break;
      }
      case 'rack': {
        const hw = (z.cols * z.cell) / 2;
        halfWidth = Math.max(halfWidth, hw);
        reach(hw, RACK_Z, 0.03);
        break;
      }
      case 'supply': {
        if (z.style === 'row') {
          const n = Math.max(1, spec.objects.filter((o) => o.spot.zone === z.id).length);
          reach(z.at[0], z.at[1], ROW_R);
          reach(z.at[0], z.at[1] + (n - 1) * ROW_STEP, ROW_R);
        } else if (z.style !== 'single') reach(z.at[0], z.at[1], BOWL_R);
        break;
      }
      case 'cup':
        reach(z.at[0], z.at[1], CUP_R);
        break;
      case 'dice':
        reach(z.at[0], z.at[1], DICE_R);
        break;
      default:
        break;
    }
  }
  if (halfWidth === 0 && halfDepth === 0) {
    const r = Math.max(radius, 0.25);
    return { halfWidth: r, halfDepth: r, radius: r, shape: 'round' };
  }
  return { halfWidth, halfDepth, radius: Math.max(radius, halfWidth, halfDepth), shape };
}

/** Grundfläche eines quadratischen Bretts (z. B. das 3D-Schach ohne Tischbeschreibung). */
export function squareFootprint(plate: number): Footprint {
  const h = plate / 2;
  return { halfWidth: h, halfDepth: h, radius: Math.hypot(h, h), shape: 'rect' };
}
