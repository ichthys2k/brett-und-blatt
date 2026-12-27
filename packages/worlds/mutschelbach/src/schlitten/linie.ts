/* Die Mittellinie der Schlittenbahn: ein weicher Bogen (Catmull-Rom) durch Stützpunkte, in gleichen Schritten abgetastet. */

export type Stuetze = readonly [x: number, z: number];

/** Abstand der Abtastpunkte in Metern. */
export const SCHRITT = 3;

export function abtasten(stuetzen: readonly Stuetze[], schritt = SCHRITT): [number, number][] {
  const fein: [number, number][] = [];
  const bei = (i: number): Stuetze => stuetzen[Math.max(0, Math.min(stuetzen.length - 1, i))]!;
  for (let i = 0; i + 1 < stuetzen.length; i += 1) {
    const [p, a, b, q] = [bei(i - 1), bei(i), bei(i + 1), bei(i + 2)];
    for (let k = 0; k < 40; k += 1) {
      const t = k / 40;
      const punkt = (n: 0 | 1): number =>
        0.5 * (2 * a[n] + (b[n] - p[n]) * t + (2 * p[n] - 5 * a[n] + 4 * b[n] - q[n]) * t * t + (3 * a[n] - p[n] - 3 * b[n] + q[n]) * t * t * t);
      fein.push([punkt(0), punkt(1)]);
    }
  }
  fein.push([...bei(stuetzen.length - 1)]);
  const out: [number, number][] = [fein[0]!];
  let rest = schritt;
  let [x, z] = fein[0]!;
  for (const [nx, nz] of fein) {
    let l = Math.hypot(nx - x, nz - z);
    while (l >= rest) {
      x += ((nx - x) * rest) / l;
      z += ((nz - z) * rest) / l;
      l -= rest;
      rest = schritt;
      out.push([x, z]);
    }
    rest -= l;
    [x, z] = [nx, nz];
  }
  return out;
}

/** Größtes und kleinstes Gefälle der Bahn. */
export const GEFAELLE = { min: 0.07, max: 0.3 } as const;

/** Höhen der Bahn: folgt dem Berg, fällt aber überall zwischen `GEFAELLE.min` und `GEFAELLE.max`. */
export function profil(boden: readonly number[], oben: number, unten: number, schritt = SCHRITT): number[] {
  const n = boden.length;
  const [min, max] = [GEFAELLE.min * schritt, GEFAELLE.max * schritt];
  // Erlaubter Schlauch: von oben und von unten her erreichbar.
  const hoch = boden.map((_, i) => Math.min(oben - min * i, unten + max * (n - 1 - i)));
  const tief = boden.map((_, i) => Math.max(oben - max * i, unten + min * (n - 1 - i)));
  let y = boden.map((h, i) => Math.max(tief[i]!, Math.min(hoch[i]!, h)));
  for (let lauf = 0; lauf < 6; lauf += 1) {
    const glatt = y.map((_, i) => {
      let [s, k] = [0, 0];
      for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j += 1) {
        s += y[j]!;
        k += 1;
      }
      return s / k;
    });
    for (let i = 1; i < n; i += 1) glatt[i] = Math.max(glatt[i - 1]! - max, Math.min(glatt[i - 1]! - min, glatt[i]!));
    y = glatt.map((h, i) => Math.max(tief[i]!, Math.min(hoch[i]!, h)));
  }
  y[0] = oben;
  y[n - 1] = unten;
  return y;
}
