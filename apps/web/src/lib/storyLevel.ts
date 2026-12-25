import { STORY_LEVELS, type StoryLevel } from '@brett-und-blatt/quests';
import { useSyncExternalStore } from 'react';

/*
 * Stufe der Aufgaben in den Geschichten (#2452): nur eine Einstellung dieses Geräts. Sie steht nicht im Spielerpass, wird nie
 * abgeglichen oder verschickt und ändert keine Fakten; ein Wechsel ist jederzeit möglich.
 */

export const STORY_LEVEL_KEY = 'brett-und-blatt:geschichten-stufe';

const listeners = new Set<() => void>();
/** Gilt, wenn der Browser-Speicher gesperrt ist: dann bis zum Neuladen. */
let fallback: StoryLevel = 'normal';

export function loadStoryLevel(): StoryLevel {
  try {
    const raw = window.localStorage.getItem(STORY_LEVEL_KEY);
    return STORY_LEVELS.find((level) => level === raw) ?? 'normal';
  } catch {
    return fallback;
  }
}

export function saveStoryLevel(level: StoryLevel): void {
  fallback = level;
  try {
    window.localStorage.setItem(STORY_LEVEL_KEY, level);
  } catch {
    // Speicher gesperrt: Die Wahl gilt nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useStoryLevel(): StoryLevel {
  return useSyncExternalStore(subscribe, loadStoryLevel, () => 'normal');
}
