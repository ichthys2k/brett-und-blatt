/*
 * „Weg vorschlagen“: Die Suche (`suggestTrack`) kann Sekunden dauern und läuft deshalb in einem Arbeitsfaden. Gelände und Sperren
 * sind Funktionen und lassen sich nicht hinüberschicken; hier gehen sie als Ausschnitt um beide Enden mit. Rein, ohne DOM.
 */
import { suggestTrack, type Site, type Spot, type Track } from '@brett-und-blatt/bahn';
import { MAX_SHARED_POINTS } from '@brett-und-blatt/fabrik-gelaende/rails';
import { CELL_M } from '@brett-und-blatt/gelaende';

export interface SuggestJob {
  start: Spot;
  end: Spot;
  /** Halbmesser in Zentimetern, Steigung in Promille. */
  radius: number;
  grade: number;
  /** Wie `Site.maxStep`. */
  maxStep?: number;
  /** Erster Rasterpunkt und Größe des Ausschnitts. */
  i0: number;
  j0: number;
  wide: number;
  deep: number;
  cm: Int32Array;
  /** 0 = unberührt, sonst 1 + 2 × Stoff + 1 für locker. */
  top: Uint16Array;
  /** 1 = geschützt, 2 = nur mit einer Brücke. */
  tabu: Uint8Array;
}

const CELL_CM = CELL_M * 100;
/** So weit neben den Enden liest die Vermessung eines Vorschlags noch; mehr als der Umweg-Rahmen in `suggest.ts`. */
const RIM_CM = 4_000;

export function snapshot(site: Site, start: Spot, end: Spot, radius: number, grade: number): SuggestJob {
  const margin = Math.min(60_000, Math.max(20_000, Math.hypot(end.x - start.x, end.z - start.z) / 2)) + RIM_CM;
  const i0 = Math.floor((Math.min(start.x, end.x) - margin) / CELL_CM);
  const j0 = Math.floor((Math.min(start.z, end.z) - margin) / CELL_CM);
  const wide = Math.ceil((Math.max(start.x, end.x) + margin) / CELL_CM) - i0 + 1;
  const deep = Math.ceil((Math.max(start.z, end.z) + margin) / CELL_CM) - j0 + 1;
  const cm = new Int32Array(wide * deep);
  const top = new Uint16Array(wide * deep);
  const tabu = new Uint8Array(wide * deep);
  for (let b = 0, at = 0; b < deep; b++) {
    for (let a = 0; a < wide; a++, at++) {
      const [i, j] = [i0 + a, j0 + b];
      cm[at] = site.field.cm(i, j);
      const s = site.field.surface(i, j);
      if (s) top[at] = 1 + 2 * s.material + (s.loose ? 1 : 0);
      const shut = site.blocked?.(i, j);
      if (shut) tabu[at] = shut === 'protected' ? 1 : 2;
    }
  }
  return { start, end, radius, grade, ...(site.maxStep === undefined ? {} : { maxStep: site.maxStep }), i0, j0, wide, deep, cm, top, tabu };
}

/** `null` heißt „nichts gefunden“, nicht „unmöglich“. */
export function solve(job: SuggestJob): Track | null {
  const { i0, j0, wide, deep } = job;
  const at = (i: number, j: number): number => Math.min(deep - 1, Math.max(0, j - j0)) * wide + Math.min(wide - 1, Math.max(0, i - i0));
  const site: Site = {
    field: {
      cm: (i, j) => job.cm[at(i, j)]!,
      surface: (i, j) => {
        const v = job.top[at(i, j)]!;
        return v ? { material: (v - 1) >> 1, loose: ((v - 1) & 1) === 1 } : null;
      },
    },
    blocked: (i, j) => ([null, 'protected', 'water'] as const)[job.tabu[at(i, j)]!]!,
    ...(job.maxStep === undefined ? {} : { maxStep: job.maxStep }),
  };
  return suggestTrack(site, job.start, job.end, { radius: job.radius, maxGrade: job.grade, maxPoints: MAX_SHARED_POINTS });
}
