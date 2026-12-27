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
export const GEFAELLE = { min: 0.1, max: 0.3 } as const;

/** Die Startrampe: So lang (m) ist es richtig steil, damit man gleich in Fahrt kommt; dahinter läuft sie aus. */
export const STARTRAMPE = { lang: 75, aus: 45, gefaelle: 0.44 } as const;

/** Kleinstes und größtes Gefälle bei `s` Metern ab dem Start. */
function grenzen(s: number): [min: number, max: number] {
  const anteil = Math.max(0, Math.min(1, 1 - (s - STARTRAMPE.lang) / STARTRAMPE.aus));
  const min = GEFAELLE.min + (STARTRAMPE.gefaelle - 0.02 - GEFAELLE.min) * anteil;
  const max = GEFAELLE.max + (STARTRAMPE.gefaelle + 0.02 - GEFAELLE.max) * anteil;
  return [min, max];
}

/** Höhen der Bahn: folgt dem Berg, fällt aber überall in den Grenzen von `GEFAELLE` (oben die Startrampe). */
export function profil(boden: readonly number[], oben: number, unten: number, schritt = SCHRITT): number[] {
  const n = boden.length;
  const je = boden.map((_, i) => grenzen((i - 0.5) * schritt).map((g) => g * schritt) as [number, number]);
  // Gesamtes Mindest- und Höchstgefälle vom Start bis zum Punkt.
  const [runter, hoechstens] = [[0], [0]];
  for (let i = 1; i < n; i += 1) {
    runter.push(runter[i - 1]! + je[i]![0]);
    hoechstens.push(hoechstens[i - 1]! + je[i]![1]);
  }
  // Erlaubter Schlauch: von oben und von unten her erreichbar.
  const hoch = boden.map((_, i) => Math.min(oben - runter[i]!, unten + hoechstens[n - 1]! - hoechstens[i]!));
  const tief = boden.map((_, i) => Math.max(oben - hoechstens[i]!, unten + runter[n - 1]! - runter[i]!));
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
    for (let i = 1; i < n; i += 1) glatt[i] = Math.max(glatt[i - 1]! - je[i]![1], Math.min(glatt[i - 1]! - je[i]![0], glatt[i]!));
    y = glatt.map((h, i) => Math.max(tief[i]!, Math.min(hoch[i]!, h)));
  }
  y[0] = oben;
  y[n - 1] = unten;
  return y;
}
