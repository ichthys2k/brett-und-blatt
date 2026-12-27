import { STORY_CHAPTERS, applyStoryWorldEvent, doStoryDeed, emptyStoryFacts, mergeStoryFacts, sameStoryFacts, sanitizeStoryFacts, stripUnit, type StoryFacts, type StoryMatch } from '@brett-und-blatt/quests';
import { checkTypedAnswer } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';

/*
 * Stand der Geschichten (#2452): Fakten je Pass unter `brett-und-blatt:geschichten` (in `SCOPED_KEYS`, reist als eigener Pass-Block
 * `geschichten`, nicht im Block `quests`: ältere Fassungen der App kennen ihn nicht und lassen ihn deshalb unberührt). Geschrieben
 * wird immer nur vereinigt, nie überschrieben. Ein Gast speichert nichts; sein Stand lebt bis zum Neuladen im Arbeitsspeicher.
 */

export const STORY_KEY = 'brett-und-blatt:geschichten';

const listeners = new Set<() => void>();
const guests = new Map<string, StoryFacts>();
const EMPTY = emptyStoryFacts();
let cache: { key: string; state: StoryFacts } | null = null;

/** Antworten prüfen wie überall im Lernen (Brüche gleichwertig); eine Einheit am Ende stört nicht. */
export const storyMatch: StoryMatch = (input, answer) => checkTypedAnswer(stripUnit(input), answer);

function parse(raw: string | null): StoryFacts {
  try {
    return sanitizeStoryFacts(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyStoryFacts();
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORY_KEY);
  } catch {
    return null;
  }
}

export function loadStory(): StoryFacts {
  if (passBook.activeIsGuest()) return guests.get(passBook.activeId()!) ?? EMPTY;
  const key = readRaw() ?? '';
  if (cache?.key !== key) cache = { key, state: parse(key) };
  return cache.state;
}

function notify(): void {
  cache = null;
  for (const listener of listeners) listener();
}

/** Fügt Fakten hinzu. `sync: false` für den Pass-Block. */
export function saveStory(state: StoryFacts, sync = true): void {
  if (passBook.activeIsGuest()) {
    guests.set(passBook.activeId()!, mergeStoryFacts(loadStory(), state));
    notify();
    return;
  }
  const before = parse(readRaw());
  const next = mergeStoryFacts(before, state);
  if (sameStoryFacts(before, next)) return;
  try {
    window.localStorage.setItem(STORY_KEY, JSON.stringify(next));
  } catch {
    // Speicher gesperrt: Der Schritt ist dann beim nächsten Besuch noch offen; es geht nichts Gespeichertes verloren.
  }
  notify();
  if (sync) passSyncSoon();
}

/** Etappe 2: Ein Ereignis in der Welt (z. B. `muehle:rad`) schließt den passenden offenen Schritt ab. */
export function reportStoryWorldEvent(event: string, at = Date.now()): void {
  saveStory(applyStoryWorldEvent(STORY_CHAPTERS, loadStory(), event, at));
}

/** Ein Teil einer Tat in der Welt ist getan; zählt nur beim offenen Schritt. */
export function reportStoryDeed(chapterId: string, part: string, at = Date.now()): void {
  const chapter = STORY_CHAPTERS.find((c) => c.id === chapterId);
  if (!chapter) return;
  let next = loadStory();
  for (const step of chapter.steps) next = doStoryDeed(chapter, next, step.id, part, at);
  saveStory(next);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORY_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useStory(): StoryFacts {
  return useSyncExternalStore(subscribe, loadStory, () => EMPTY);
}
