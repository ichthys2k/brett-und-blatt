import { SITZ_HOEHE } from './sitzen';
import type { WeltTeil } from './spec';

/*
 * Sitze rund um einen Spieltisch (Zuschauen am Tisch, #2161), ohne three, React und DOM. Die ersten vier Plätze sind die
 * beiden Bänke (aus den Bank-Teilen der gerade gültigen Welt, damit der Welt-Editor sie verschieben darf), weitere sind
 * Hocker an den Stirnseiten. Platz `i` von `n` liegt möglichst beim Winkel `i · 2π/n` ab der +x-Bank: so sitzen die Figuren
 * dort, wo die 3D-Tischdarstellung ihre Hand oder ihre Brettseite zeigt.
 */

/** Höhe der Tischplatte über dem Boden und ihre Kantenlänge (Meter), siehe `tisch()` in `orte.ts`. */
export const TISCH_HOEHE = 0.98;
export const TISCH_KANTE = 2;
/** Winkel (Bogenmaß, 0 = +z), in den der erste Platz schaut und in den die Darstellung gedreht wird. */
export const TISCH_DREHUNG = Math.PI / 2;
export { SITZ_HOEHE };

export interface Tischsitz {
  x: number;
  z: number;
  /** Blick zur Tischmitte (Bogenmaß, 0 = +z). */
  yaw: number;
  /** Kein Platz auf einer Bank: die Bühne zeichnet einen Hocker darunter. */
  hocker: boolean;
}

const BANK_UMKREIS = 2.4;
const PLATZ_JE_BANK = 0.46;
const HOCKER_ABSTAND = 1.6;

const winkel = (x: number, z: number): number => Math.atan2(x, z);
const abstandWinkel = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function tischSitze(mitte: { x: number; z: number }, teile: readonly WeltTeil[], anzahl: number): Tischsitz[] {
  const baenke = teile.filter((t) => t.model === 'stall-bench' && Math.hypot(t.pos[0] - mitte.x, t.pos[2] - mitte.z) <= BANK_UMKREIS);
  const frei: { x: number; z: number; hocker: boolean }[] = [];
  for (const b of baenke) {
    const r = ((b.rotY ?? 0) * Math.PI) / 180;
    // Zu zweit sitzt man in der Bankmitte, sonst zu zweit je Bank.
    for (const s of anzahl <= 2 ? [0] : [-1, 1]) {
      frei.push({ x: b.pos[0] + Math.sin(r) * s * PLATZ_JE_BANK, z: b.pos[2] + Math.cos(r) * s * PLATZ_JE_BANK, hocker: false });
    }
  }
  const fehlt = anzahl - frei.length;
  if (fehlt > 0 || baenke.length === 0) {
    const d = Math.SQRT1_2;
    // Erst die Stirnseiten, dann die Ecken (nur für die größten Runden).
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [d, d], [-d, -d], [d, -d], [-d, d]] as const) {
      if (frei.length >= anzahl) break;
      if (frei.some((p) => abstandWinkel(winkel(p.x - mitte.x, p.z - mitte.z), winkel(dx, dz)) < 0.4)) continue;
      frei.push({ x: mitte.x + dx * HOCKER_ABSTAND, z: mitte.z + dz * HOCKER_ABSTAND, hocker: true });
    }
  }
  const sitze: Tischsitz[] = [];
  for (let i = 0; i < anzahl && frei.length > 0; i++) {
    const ziel = TISCH_DREHUNG + (i * 2 * Math.PI) / anzahl;
    let best = 0;
    for (let k = 1; k < frei.length; k++) {
      const a = frei[k]!;
      const b = frei[best]!;
      if (abstandWinkel(winkel(a.x - mitte.x, a.z - mitte.z), ziel) < abstandWinkel(winkel(b.x - mitte.x, b.z - mitte.z), ziel)) best = k;
    }
    const [p] = frei.splice(best, 1);
    sitze.push({ ...p!, yaw: winkel(mitte.x - p!.x, mitte.z - p!.z) });
  }
  return sitze;
}
