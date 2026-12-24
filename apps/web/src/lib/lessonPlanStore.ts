import { createLessonPlan, deletedLessonPlan, fitLessonPlans, PLAN_LIMITS, mergeLessonPlans, sanitizeLessonPlans, type LessonPlan } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { passSyncSoon } from './playerPass';
import { randomWorksheetId } from './worksheetStore';

/*
 * Unterrichtsstunden des Passes (#2247, Etappe 5), nach dem Muster der Arbeitsblätter (`worksheetStore.ts`): im Gerätespeicher unter
 * `brett-und-blatt:stunden` (in `SCOPED_KEYS`) und als Pass-Block `stunden`, also verschlüsselt auf allen Geräten des Passes. Je Stunde
 * gilt der jüngere Stand, Gelöschtes bleibt als Löschmarke.
 */

export const LESSONS_KEY = 'brett-und-blatt:stunden';
/** Wie bei den Blättern: So viel JSON passt verschlüsselt in einen Pass-Block; bei Platzmangel reisen die zuletzt bearbeiteten. */
export const LESSONS_SYNC_BYTES = 46_000;

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: LessonPlan[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(LESSONS_KEY);
  } catch {
    return null;
  }
}

/** Alle Stunden samt Löschmarken, neueste zuerst. */
export function loadLessons(): LessonPlan[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.list;
  let list: LessonPlan[] = [];
  try {
    list = sanitizeLessonPlans(raw ? JSON.parse(raw) : []);
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

/** `false`, wenn der Speicher voll oder gesperrt ist. */
export function saveLessons(list: readonly LessonPlan[], sync = true): boolean {
  try {
    window.localStorage.setItem(LESSONS_KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  cache = null;
  for (const listener of listeners) listener();
  if (sync) passSyncSoon();
  return true;
}

export const saveLesson = (lesson: LessonPlan): boolean => saveLessons(mergeLessonPlans(loadLessons().filter((l) => l.id !== lesson.id), [lesson]));

export const liveLessons = (list: readonly LessonPlan[]): LessonPlan[] => list.filter((l) => l.deletedAt === undefined);

/** Neue Stunde bzw. Kopie; `null`, wenn die Höchstzahl erreicht oder der Speicher voll ist. */
export function addLesson(copyOf?: LessonPlan): LessonPlan | null {
  if (liveLessons(loadLessons()).length >= PLAN_LIMITS.lessons) return null;
  const id = randomWorksheetId();
  const lesson = copyOf ? { ...copyOf, id, title: `${copyOf.title} (Kopie)`.slice(0, PLAN_LIMITS.title), updatedAt: Date.now() } : createLessonPlan(id, Date.now());
  return saveLesson(lesson) ? lesson : null;
}

export function removeLesson(id: string): boolean {
  const lesson = loadLessons().find((l) => l.id === id);
  return lesson ? saveLesson(deletedLessonPlan(lesson, Date.now())) : true;
}

/** Pass-Block: was mitreist, und das Einarbeiten eines Stands – Stunden, die nicht mitreisen, bleiben stehen. */
export const syncedLessons = (list: readonly LessonPlan[]): LessonPlan[] => fitLessonPlans(list, LESSONS_SYNC_BYTES);
export const mergeSyncedLessons = (remote: unknown, local: unknown): LessonPlan[] => syncedLessons(mergeLessonPlans(sanitizeLessonPlans(remote), sanitizeLessonPlans(local)));
export const sameLessons = (a: readonly LessonPlan[], b: readonly LessonPlan[]): boolean => a.length === b.length && a.every((l, i) => l.id === b[i]?.id && l.updatedAt === b[i]?.updatedAt);
export const receiveLessons = (incoming: readonly LessonPlan[]): void => {
  saveLessons(mergeLessonPlans(loadLessons(), incoming), false);
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useLessons(): LessonPlan[] {
  return useSyncExternalStore(subscribe, loadLessons, loadLessons);
}
