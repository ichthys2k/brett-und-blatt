/*
 * Eine laufende Kahnfahrt: entweder fährt der Stocherer die Runde (man sitzt), oder man stochert selbst (man steht am
 * Heck). Die Stange lässt sich jederzeit übernehmen und wieder abgeben. Nichts wird gespeichert.
 */
import { imKahnOrt, PLATZ_Z, SITZ_Y, STAND_Y, STAND_Z } from './masse';
import { neuerKahn, stocherSchritt, winkel, type Kahn, type Lenken, type Wasser } from './stochern';
import { fortschritt, LIEGEPLATZ, punktAuf, SEHENSWERT, stocherer, stroemung, TOUREN, type Tour } from './strecke';

export interface Kahnfahrt {
  kahn: Kahn;
  /** `null`: Man stochert selbst. */
  tour: Tour | null;
  /** Die Runde, die der Stocherer wieder aufnimmt, wenn man die Stange abgibt. */
  runde: Tour;
  /** Fortschritt auf dem Weg der Rundfahrt in Metern. */
  s: number;
  /** Sehenswürdigkeiten, die schon erzählt sind. */
  gesehen: Set<string>;
}

export function neueFahrt(tour: Tour | null): Kahnfahrt {
  return { kahn: neuerKahn(LIEGEPLATZ.x, LIEGEPLATZ.z, LIEGEPLATZ.yaw), tour, runde: tour ?? 'gross', s: 0, gesehen: new Set() };
}

export interface FahrtErgebnis {
  /** Die Rundfahrt liegt wieder am Steg. */
  fertig: boolean;
  /** Ein Satz zu dem, woran man gerade vorbeikommt. */
  satz: string | null;
}

export function fahrtSchritt(f: Kahnfahrt, eingabe: Lenken, dt: number, wasser: Wasser): FahrtErgebnis {
  const k = f.kahn;
  const weg = f.tour ? TOUREN[f.tour] : null;
  // In kleinen Schritten, damit ein Ruckler nichts durch das Ufer schiebt.
  for (let rest = Math.min(dt, 0.2); rest > 1e-6; rest -= 0.05) {
    if (weg) f.s = fortschritt(weg, f.s, k.x, k.z);
    const l = weg ? stocherer(k, weg, f.s) : eingabe;
    stocherSchritt(k, l, Math.min(0.05, rest), wasser, stroemung(k.x, k.z));
  }
  const neu = SEHENSWERT.find((o) => !f.gesehen.has(o.id) && Math.hypot(o.x - k.x, o.z - k.z) <= o.r);
  if (neu) f.gesehen.add(neu.id);
  return { fertig: weg !== null && f.s >= weg.laenge - 1.5, satz: neu?.satz ?? null };
}

/** Stange übernehmen: ab jetzt stochert man selbst. */
export function uebernehmen(f: Kahnfahrt): void {
  f.tour = null;
}

/** Stange abgeben: Der Stocherer macht an der nächsten Stelle seiner Runde weiter. */
export function abgeben(f: Kahnfahrt): void {
  const w = TOUREN[f.runde];
  let best = 0;
  let abstand = Infinity;
  for (let t = 0; t <= w.laenge; t += 1) {
    const [x, z] = punktAuf(w, t);
    // Bei gleich nahen Stellen (Hin- und Rückweg) die, in deren Richtung der Bug zeigt.
    const [nx, nz] = punktAuf(w, t + 3);
    const d = Math.hypot(x - f.kahn.x, z - f.kahn.z) + Math.abs(winkel(Math.atan2(nx - x, nz - z) - f.kahn.yaw)) * 3;
    if (d < abstand) [best, abstand] = [t, d];
  }
  f.tour = f.runde;
  f.s = best;
}

/** Selbst gestochert und langsam am Liegeplatz: Hier kann man festmachen. */
export function kannAnlegen(f: Kahnfahrt): boolean {
  return f.tour === null && f.kahn.stoesse > 1 && Math.abs(f.kahn.v) < 0.8 && Math.hypot(f.kahn.x - LIEGEPLATZ.x, f.kahn.z - LIEGEPLATZ.z) < 7;
}

/** Wo die eigene Figur gerade ist. */
export function figurLage(f: Kahnfahrt): { pos: [number, number, number]; sitzt: boolean } {
  const k = f.kahn;
  const sitzt = f.tour !== null;
  const [x, z] = imKahnOrt(k.x, k.z, k.yaw, 0, sitzt ? PLATZ_Z : STAND_Z);
  return { pos: [x, sitzt ? SITZ_Y : STAND_Y, z], sitzt };
}

/** Sitzt oder steht eine fremde Figur in einem Stocherkahn? Dann die Lage ihres Kahns. */
export function fremderKahn(pos: readonly [number, number, number], yaw: number): { x: number; z: number; yaw: number; sitzt: boolean } | null {
  const sitzt = Math.abs(pos[1] - SITZ_Y) < 0.015;
  if (!sitzt && Math.abs(pos[1] - STAND_Y) > 0.015) return null;
  if (pos[0] < -1460 || pos[0] > -1100 || pos[2] < -1150 || pos[2] > -800) return null;
  const [x, z] = imKahnOrt(pos[0], pos[2], yaw, 0, sitzt ? -PLATZ_Z : -STAND_Z);
  return { x, z, yaw, sitzt };
}
