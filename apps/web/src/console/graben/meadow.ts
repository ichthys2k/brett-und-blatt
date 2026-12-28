/**
 * Kleine Probewelt fürs Graben: eine Wiese mit Hügel, vier Kacheln davon (128 × 128 m) sind das Grabungsgebiet. Alles reine Rechnung.
 * Bis das echte Gelände fertig ist, steht hier, was später die offene Welt liefert: Grundhöhe, Gestein und das Laufen.
 */
import { CELL_M, MATERIALS, TILE_M, freezeGround, heightAt, toCm, type FirmBand, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { createWorksite, openPit, type Worksite } from '@brett-und-blatt/werkort';

/** Eigene Kennung in der Ablage: Die Probe berührt nie den Werkort eines Passes. */
export const PROBE_ID = 'graben-probe';
export const PROBE_WORLD = { ground: 1, strata: 1 } as const;
const REGION: Region = { id: 'huegel', layer: 'group', owner: PROBE_ID, tx: -1, tz: -1, tw: 2, th: 2 };
/** Gezeichnete Kacheln je Richtung um den Ursprung. */
export const TILES_OUT = 3;
/** So weit darf man laufen (Meter ab der Mitte). */
const WALK_LIMIT = (TILES_OUT - 0.5) * TILE_M;

const idOf = (key: string): number => MATERIALS.find((m) => m.key === key)!.id;
const SOIL = idOf('soil');
const CLAY = idOf('clay');
const SAND = idOf('river-sand');
const LIMESTONE = idOf('limestone');

/** Ein Hügel hinter der Startstelle, sonst fast eben; am Rand ringsum leichte Kuppen. */
export function meadowHeight(x: number, z: number): number {
  const hill = 14 * Math.exp(-((x * x) / 900 + ((z + 24) * (z + 24)) / 500));
  return 4 + hill + 0.5 * Math.sin(x / 17) * Math.cos(z / 21);
}

export const meadow: HeightField = { cm: (i, j) => toCm(meadowHeight(i * CELL_M, j * CELL_M)), surface: () => null, revision: () => 0 };

/** Im Westen Sand unter der Erde, sonst Lehm, darunter Kalkstein. */
export const meadowStrata: Strata = {
  version: PROBE_WORLD.strata,
  bands: (i, _j, ground): FirmBand[] => [
    { material: SOIL, bottom: ground - 40 },
    { material: i < -6 ? SAND : CLAY, bottom: ground - 220 },
    { material: LIMESTONE, bottom: -5000 },
  ],
};

export const newProbe = (): Worksite => ({ ...createWorksite(PROBE_ID), pits: [openPit(REGION, freezeGround(REGION, meadowHeight), PROBE_WORLD)] });

export const MEADOW = { id: PROBE_ID, world: PROBE_WORLD, place: { base: meadow, strata: meadowStrata }, fresh: newProbe } as const;

export interface Walker {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
}

export const START: Walker = { x: 0, y: meadowHeight(0, 14), z: 14, vy: 0, grounded: true };

const GRAVITY = 20;
const JUMP = 7;
/** Steiler als so (Meter je Meter) geht es nur im Sprung hinauf. Lockeres liegt immer flacher. */
const CLIMB = 1.2;
/** Bergab bleibt die Figur bis zu dieser Stufe am Boden. */
const SNAP_M = 0.35;

/** Ein Schritt zu Fuß; `vx`, `vz` in Metern je Sekunde. Steigt der Boden (Schütten, Rutschen), steigt die Figur mit. */
export function walk(
  w: Walker, ground: Pick<HeightField, 'cm'>, vx: number, vz: number, jump: boolean, dt: number,
  /** Zaun auf diesem 1-m-Feld? Er hält auch im Sprung. */
  fenced: (x: number, z: number) => boolean = () => false,
): Walker {
  const clamp = (v: number) => Math.max(-WALK_LIMIT, Math.min(WALK_LIMIT, v));
  const start = Math.max(w.y, heightAt(ground, w.x, w.z));
  const [ox, oz] = [Math.floor(w.x), Math.floor(w.z)];
  const shut = (x: number, z: number): boolean => {
    const [nx, nz] = [Math.floor(x), Math.floor(z)];
    if (nx === ox && nz === oz) return false;
    // Schräg zwischen zwei Pfosten hindurch geht es so wenig wie für die Tiere.
    return fenced(nx, nz) || (nx !== ox && nz !== oz && fenced(nx, oz) && fenced(ox, nz));
  };
  const free = (x: number, z: number): boolean => !shut(x, z) && heightAt(ground, x, z) - start <= Math.hypot(x - w.x, z - w.z) * CLIMB + 1e-6;
  let x = clamp(w.x + vx * dt);
  let z = clamp(w.z + vz * dt);
  // An einer Wand entlanggleiten statt hängen bleiben.
  if (!free(x, z)) {
    if (free(x, w.z)) z = w.z;
    else if (free(w.x, z)) x = w.x;
    else {
      x = w.x;
      z = w.z;
    }
  }
  const floor = heightAt(ground, x, z);
  if (w.grounded && !jump && start - floor <= SNAP_M) return { x, y: floor, z, vy: 0, grounded: true };
  const vy = (w.grounded && jump ? JUMP : w.vy) - GRAVITY * dt;
  const y = start + vy * dt;
  return y <= floor ? { x, y: floor, z, vy: 0, grounded: true } : { x, y, z, vy, grounded: false };
}
