/*
 * Medaillen der Kurskarte: im Ziel, alle Sterne, unter der Richtzeit. Abgeleitet aus dem, was ohnehin auf dem Gerät liegt
 * (eigene Bestzeit des Kurses und das Bestzeitenbuch des HUD); nur für den eigenen Fortschritt, keine Rangliste. Rein.
 */
import type { GipfelCourseSpec } from './courses';

export interface CourseBest {
  /** Beste gültige Zeit (ms) oder `null`. */
  ms: number | null;
  /** Meiste Sterne in einem Lauf. */
  stars: number;
}

export interface Medals {
  goal: boolean;
  stars: boolean;
  time: boolean;
}

/** Schlüssel eines Kurses im Bestzeitenbuch des HUD (`brett-und-blatt:bestzeiten`). */
export const courseBookKey = (course: Pick<GipfelCourseSpec, 'id'>): string => `gipfel-${course.id}`;

export function medalsOf(course: Pick<GipfelCourseSpec, 'stars' | 'parMs'>, best: CourseBest): Medals {
  const goal = best.ms !== null;
  return { goal, stars: goal && best.stars >= course.stars.length, time: best.ms !== null && best.ms <= course.parMs };
}

export const medalCount = (m: Medals): number => Number(m.goal) + Number(m.stars) + Number(m.time);
