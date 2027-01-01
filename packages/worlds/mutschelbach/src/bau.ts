import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import type { Blocker, WeltTeil } from './spec';

/** Sammelt Teile und Blocker; jede feste Platzierung ergibt automatisch einen Blocker aus ihrer Box. */
export class Bau {
  readonly teile: WeltTeil[] = [];
  readonly blocker: Blocker[] = [];
  from = '';
  /** Steinfarbenes der nächsten Teile wird als Kalksteinmauerwerk gezeichnet. */
  stoff?: 'kalk';

  put(kit: string, model: string, pos: KenneyVec3, rotY: KenneyRotY = 0, scale: number | KenneyVec3 = 1, solid = false): WeltTeil {
    const round = (v: number) => Math.round(v * 1000) / 1000;
    const teil: WeltTeil = { kit, model, pos: [round(pos[0]), round(pos[1]), round(pos[2])], rotY, scale, from: this.from, solid, ...(this.stoff ? { stoff: this.stoff } : {}) };
    this.teile.push(teil);
    if (solid) {
      const b = placementBox(teil);
      this.blocker.push({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2], from: this.from, y0: b.min[1], y1: b.max[1] });
    }
    return teil;
  }

  /** Reiner Blocker ohne Darstellung (z. B. Unterbau, der schon als Teil gezeichnet ist). */
  block(x0: number, z0: number, x1: number, z1: number): void {
    this.blocker.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), from: this.from });
  }
}

/**
 * Satteldach aus zwei Dachflächen (`roof-high`) über dem Grundriss `[x0, z0, x1, z1]` mit dem First entlang der
 * längeren Seite; gleiche Aufstellung wie im Dorf (`packages/worlds/dorf/src/kenney.ts`).
 */
export function satteldach(b: Bau, kit: string, model: string, x0: number, z0: number, x1: number, z1: number, y: number, hoehe: number): void {
  const w = x1 - x0;
  const d = z1 - z0;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  if (w >= d) {
    const half = d / 2 + 0.3;
    b.put(kit, model, [mx, y, mz - half / 2 + 0.15], 270, [half, hoehe, w + 0.4]);
    b.put(kit, model, [mx, y, mz + half / 2 - 0.15], 90, [half, hoehe, w + 0.4]);
  } else {
    const half = w / 2 + 0.3;
    b.put(kit, model, [mx - half / 2 + 0.15, y, mz], 0, [half, hoehe, d + 0.4]);
    b.put(kit, model, [mx + half / 2 - 0.15, y, mz], 180, [half, hoehe, d + 0.4]);
  }
}

/** Turm aus Castle-Kit-Teilen: Sockel, `mitte` Schäfte und Dach, alles gleich breit (`s` Meter je Kenney-Einheit). */
export function turm(b: Bau, x: number, z: number, s: number, mitte: number, solid = true, y = 0): number {
  b.put('castle-kit', 'tower-square-base', [x, y, z], 0, s, solid);
  let top = y + 1.01 * s;
  for (let i = 0; i < mitte; i += 1) {
    b.put('castle-kit', 'tower-square-mid', [x, top, z], 0, s);
    top += 1.01 * s;
  }
  b.put('castle-kit', 'tower-square-top-roof-high', [x, top, z], 0, s);
  return top + 1.35 * s;
}

export type Seite = 'n' | 's' | 'o' | 'w';
const OUTWARD_ROT: Record<Seite, KenneyRotY> = { o: 0, n: 90, w: 180, s: 270 };
/** Richtung (x, z), in die eine Seite von einer Wand weg zeigt. */
const NACH: Record<Seite, readonly [number, number]> = { o: [1, 0], n: [0, -1], w: [-1, 0], s: [0, 1] };

/**
 * Wo `banner-red`/`banner-green` stehen muss, damit seine Stange an der Fläche bei `(x, z)` (Wand oder Mast) anliegt und
 * das Tuch nach `seite` hängt. Im Modell sitzt das Tuch 0,4 Einheiten neben dem Ursprung; wer `pos` einfach auf den Mast
 * setzt, lässt die Fahne in der Luft hängen.
 */
export function bannerLage(x: number, z: number, seite: Seite, scale: number): { x: number; z: number; rotY: KenneyRotY } {
  const [nx, nz] = NACH[seite];
  const zurueck = 0.375 * scale - 0.01;
  return { x: x - nx * zurueck, z: z - nz * zurueck, rotY: OUTWARD_ROT[seite] };
}

/** Dicke der Wandplatten: Modell 0,1 tief, gestreckt auf 0,24 m (wie im Dorf). */
const PLATTE = 2.4;

/**
 * Wandplatte (Fantasy Town Kit) knapp außen vor einer Wand: `edge` ist die Außenkante der Wand (x bei o/w, z bei n/s),
 * `mid` die Mitte entlang der Wand, `len` die Breite, `y`/`h` Höhe über dem Boden und Plattenhöhe. Dient für Türen und
 * Fenster auf den glatten Blöcken der Häuser.
 */
export function platte(b: Bau, model: string, seite: Seite, edge: number, mid: number, len: number, y: number, h: number): void {
  const off = PLATTE * 0.5;
  const t = 0.24;
  const rot = OUTWARD_ROT[seite];
  const scale: KenneyVec3 = [PLATTE, h, len];
  if (seite === 'o') b.put('fantasy-town-kit', model, [edge + t - off, y, mid], rot, scale);
  else if (seite === 'w') b.put('fantasy-town-kit', model, [edge - t + off, y, mid], rot, scale);
  else if (seite === 'n') b.put('fantasy-town-kit', model, [mid, y, edge - t + off], rot, scale);
  else b.put('fantasy-town-kit', model, [mid, y, edge + t - off], rot, scale);
}
