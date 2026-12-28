/*
 * Die Schlittenbahn vom Mutschelhorn zur Talstation: Mittellinie, Höhenprofil, Kurvenwände und Schanzen. Rein, ohne three
 * und DOM. Lage auf der Bahn: `s` Meter ab dem Start, `d` Meter quer zur Fahrtrichtung (rechts positiv).
 */
import { SCHANZE_LANG, type Bahn, type BahnPunkt } from '../geo/schlittenbahn';
import { SCHRITT } from './linie';

/* Stützpunkte, Höhenprofil und das Eingraben in den Berg stehen in `geo/schlittenbahn.ts`. */
export { SCHANZE_LANG, STUETZEN, baueBahn, bettHoehe, graber, type Bahn, type BahnPunkt } from '../geo/schlittenbahn';

/** Halbe Breite der ebenen Fahrbahn; dahinter beginnt die Wand. */
export const BREITE = 6;
/** Für diese Geschwindigkeit (m/s) sind die Kurven überhöht. */
const AUSLEGUNG = 21;
export const SCHANZE_HOCH = 1.7;

/** Der Punkt der Mittellinie bei `s`, zwischen den Abtastpunkten gemittelt. */
export function punktBei(bahn: Bahn, s: number): BahnPunkt {
  const f = Math.max(0, Math.min(bahn.punkte.length - 1.001, s / SCHRITT));
  const i = Math.floor(f);
  const t = f - i;
  const [a, b] = [bahn.punkte[i]!, bahn.punkte[i + 1]!];
  const m = (p: number, q: number): number => p + (q - p) * t;
  return { x: m(a.x, b.x), z: m(a.z, b.z), y: m(a.y, b.y), tx: m(a.tx, b.tx), tz: m(a.tz, b.tz), k: m(a.k, b.k) };
}

/**
 * Wie weit die Ränder bei `s` aufgebaut sind (0 bis 1): Am Start liegt die Bahn offen, damit dort niemand zu Fuß unter
 * dem Schnee steckt und die Kamera frei bleibt.
 */
export const wallAnteil = (s: number): number => Math.max(0, Math.min(1, (s - 18) / 42));

/** Höhe und Querneigung (dy/dd) der Fahrfläche bei `(s, d)`. */
export function flaeche(bahn: Bahn, s: number, d: number): { y: number; quer: number } {
  const p = punktBei(bahn, s);
  let y = p.y;
  let quer = 0;
  // Kurvenwand: außen steigt die Bahn an, je enger und schneller, desto steiler.
  const auf = wallAnteil(s);
  const neigung = auf * Math.max(-1.1, Math.min(1.1, (p.k * AUSLEGUNG * AUSLEGUNG) / 9.81));
  const aussen = -Math.sign(neigung) * d + BREITE * 0.5;
  if (aussen > 0 && neigung !== 0) {
    y += (Math.abs(neigung) * aussen * aussen) / (2 * BREITE);
    quer += (-Math.sign(neigung) * Math.abs(neigung) * aussen) / BREITE;
  }
  // Schneewälle an beiden Rändern.
  const rand = Math.abs(d) - BREITE;
  if (rand > 0) {
    y += auf * rand * rand * 0.45;
    quer += auf * Math.sign(d) * rand * 0.9;
  }
  for (const k of bahn.schanzen) {
    const t = (s - (k - SCHANZE_LANG)) / SCHANZE_LANG;
    if (t > 0 && t <= 1 && Math.abs(d) < BREITE) y += SCHANZE_HOCH * t * t;
  }
  return { y, quer };
}

/** Ort in der Welt zu `(s, d)`. */
export function weltOrt(bahn: Bahn, s: number, d: number): [x: number, z: number] {
  const p = punktBei(bahn, s);
  const l = Math.hypot(p.tx, p.tz) || 1;
  return [p.x - (p.tz / l) * d, p.z + (p.tx / l) * d];
}

/** Schnelle Prüfung „liegt `(x, z)` näher als etwa `abstand` Meter an der Bahn?“, etwa damit dort nichts wächst. */
export function bahnNaehe(bahn: Bahn, abstand: number): (x: number, z: number) => boolean {
  const zellen = new Set<number>();
  const zelle = 4;
  const key = (i: number, j: number): number => i * 100000 + j;
  const r = Math.ceil(abstand / zelle);
  for (const p of bahn.punkte) {
    const [i, j] = [Math.round(p.x / zelle), Math.round(p.z / zelle)];
    for (let a = -r; a <= r; a += 1) for (let b = -r; b <= r; b += 1) if ((a * a + b * b) * zelle * zelle <= abstand * abstand) zellen.add(key(i + a, j + b));
  }
  return (x, z) => zellen.has(key(Math.round(x / zelle), Math.round(z / zelle)));
}
