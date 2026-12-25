import type { Vec3 } from './types';

/** Fester Kasten: Mitte (`x`, `z`), Unterkante `y`, Breite `w`, Höhe `h`, Tiefe `d` (Meter). */
export interface FzBox {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export interface FzSpot {
  pos: Vec3;
  radius: number;
}

/** Tür oder Tor, das geschlossen die Sicht versperrt. Ohne `plate` und `timer` bleibt es zu. */
export interface FzDoor {
  id: string;
  box: FzBox;
  /** Offen, solange eine lebende Figur auf der Platte steht. */
  plate?: FzSpot;
  /** Geht im Takt auf und zu, gerechnet ab Serverzeit 0. */
  timer?: { openMs: number; closedMs: number };
}

export interface FzMap {
  id: string;
  name: string;
  bounds: { min: Vec3; max: Vec3 };
  /** Boden, Wände, Podeste: versperren die Sicht; der Client nutzt sie auch als Kollision. */
  solids: readonly FzBox[];
  spawns: readonly Vec3[];
  seals: readonly { id: string; pos: Vec3 }[];
  exit: FzSpot & { gate: FzBox };
  /** Kletterbereiche (nur für den Client). */
  ladders?: readonly FzBox[];
  doors?: readonly FzDoor[];
}
