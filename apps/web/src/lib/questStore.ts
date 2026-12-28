import { applyQuestEvent, emptyQuestState, goalMatches, sanitizeQuestState, type QuestEvent, type QuestState } from '@brett-und-blatt/quests';
import { useSyncExternalStore } from 'react';
import { activeQuestDefs, EXTERNAL_SOURCES } from './questCatalog';
import './questTimed'; // meldet die Tages-, Wochen- und Festquests an (Q7)
import './homeQuestStore'; // meldet die Quests von zu Hause an (Q3)
import './questCustom'; // meldet die eigenen und gemeinsamen Quests an (Q6)
import { hasCoopQuests } from './questCustom';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';

/*
 * Quest-Stand je Pass (Vorhaben #1648, Q1.2): `brett-und-blatt:quests` (in `SCOPED_KEYS`, reist als Pass-Block `quests`).
 * Der Recorder (`passRecorder.ts`) zählt jedes Partieende als Ereignis `gameFinished` für den Pass der Zeile.
 */

export const QUESTS_KEY = 'brett-und-blatt:quests';

const listeners = new Set<() => void>();
let cache: { raw: string | null; state: QuestState } | null = null;
/** Neu abgeschlossene Quests des aktiven Passes, noch nicht gezeigt (nur im Speicher, Q1.4 zeigt den Hinweis). */
let completed: string[] = [];

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(QUESTS_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): QuestState {
  try {
    return sanitizeQuestState(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyQuestState();
  }
}

/** Quest-Stand des aktiven Passes. */
export function loadQuests(): QuestState {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.state;
  const state = parse(raw);
  cache = { raw, state };
  return state;
}

function notify(): void {
  cache = null;
  for (const listener of listeners) listener();
}

/** Schreibt den Stand des aktiven Passes (ein Gast schreibt nichts). `sync: false` für den Pass-Block. */
export function saveQuests(state: QuestState, sync = true): void {
  if (passBook.activeIsGuest()) return;
  try {
    window.localStorage.setItem(QUESTS_KEY, JSON.stringify(state));
  } catch {
    // Speicher gesperrt: dann gilt der Stand nur bis zum Neuladen nicht – er geht höchstens verloren, nie falsch.
  }
  notify();
  if (sync) passSyncSoon();
}

/** Ändert den Quest-Stand eines Passes (null: der aktive); auch für Pässe, die gerade nicht aktiv sind. */
export function updateQuestsFor(passId: string | null, change: (state: QuestState) => QuestState): void {
  passBook.updateStored(passId, QUESTS_KEY, (raw) => JSON.stringify(sanitizeQuestState(change(parse(raw)))));
  const active = passBook.activeId();
  if (passId === null || passId === active || !passBook.list().some((entry) => entry.id === passId)) notify();
  passSyncSoon();
}

/** Alle Quests des aktiven Passes jetzt, samt Tages-, Wochen- und Festquests (Q7) und Fertigem von früher, das im Buch bleibt. */
export function questDefsNow(now: number = Date.now(), state: QuestState = loadQuests()): ReturnType<typeof activeQuestDefs> {
  return activeQuestDefs(now, { passId: passBook.activeId(), done: state.done });
}

/** Zählt ein Ereignis für die Quests eines Passes; neu Abgeschlossene des aktiven Passes werden gemerkt. */
export function countQuestEvent(passId: string | null, event: QuestEvent): string[] {
  return countQuestEvents(passId, [event]);
}

/** Zählt mehrere Ereignisse in einem Schreibvorgang (z. B. alle richtigen Antworten einer Partie). */
export function countQuestEvents(passId: string | null, events: readonly QuestEvent[]): string[] {
  if (events.length === 0) return [];
  let done: string[] = [];
  updateQuestsFor(passId, (state) => {
    let current = state;
    for (const event of events) {
      // Ausrufer, Klasse und Ehrengaben rechnen ihren Fortschritt selbst (Q1.3): Ereignisse zählen für sie nicht.
      // Kontext dieses Passes (Q7): die Tagesauswahl hängt von der Pass-Kennung und dem ab, was dieser Pass schon geschafft hat.
      const defs = activeQuestDefs(event.at, { passId: passId ?? passBook.activeId(), done: current.done }).filter((def) => !EXTERNAL_SOURCES.has(def.source));
      if (defs.length === 0) continue;
      const result = applyQuestEvent(current, defs, event);
      current = result.state;
      done = [...done, ...result.completed.filter((id) => !done.includes(id))];
    }
    return current;
  });
  // Gemeinsame Quests: Beitrag melden und Summe abgleichen (nachgeladen, nur wenn es welche gibt).
  if (hasCoopQuests()) void import('./questCoop').then((m) => m.syncCoopSoon(), () => undefined);
  const active = passBook.activeId();
  if (done.length > 0 && !passBook.activeIsGuest() && (passId === null || passId === active)) {
    completed = [...completed, ...done.filter((id) => !completed.includes(id))];
    for (const listener of listeners) listener();
    for (const listener of completedListeners) listener();
  }
  return done;
}

/**
 * Zählt eine echte eigene Aktion in einer Welt (#1668, Q5.1) für den aktiven Pass. Ein Gast zählt nichts; Quests sind
 * eine Zugabe und dürfen die Welt nie stören.
 */
export function countWorldEvent(worldId: string, name: string, at = Date.now()): string[] {
  if (passBook.activeIsGuest()) return [];
  try {
    return countQuestEvent(null, { kind: 'worldEvent', at, worldId, name });
  } catch {
    return [];
  }
}

/** Wie `countWorldEvent` für viele kleine Taten auf einmal; schreibt nur, wenn gerade eine Quest darauf wartet. */
export function countWorldEvents(worldId: string, deeds: readonly { name: string; count: number }[], at = Date.now()): string[] {
  if (passBook.activeIsGuest() || deeds.length === 0) return [];
  try {
    const events = deeds.map(({ name, count }): QuestEvent => ({ kind: 'worldEvent', at, worldId, name, count }));
    const wanted = questDefsNow(at).some((def) => def.goals.some(({ match }) => events.some((event) => goalMatches(match, event))));
    return wanted ? countQuestEvents(null, events) : [];
  } catch {
    return [];
  }
}

const completedListeners = new Set<() => void>();

/** Meldet, wenn eine Quest des aktiven Passes neu abgeschlossen wurde (für den Hinweis am Partieende); liefert die Abmeldung. */
export function onQuestCompleted(listener: () => void): () => void {
  completedListeners.add(listener);
  return () => void completedListeners.delete(listener);
}

/** Holt die neu abgeschlossenen Quests des aktiven Passes ab (und leert die Merkliste). */
export function takeCompletedQuests(): string[] {
  const out = completed;
  completed = [];
  return out;
}

/** Quest-Buch ausblenden oder wieder zeigen (Einstellung des Passes). */
export function setQuestsHidden(hidden: boolean): void {
  const state = loadQuests();
  if ((state.hidden === true) === hidden) return;
  const { hidden: _old, ...rest } = state;
  saveQuests(hidden ? { ...rest, hidden: true } : rest);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === QUESTS_KEY) {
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

const EMPTY = emptyQuestState();

export function useQuests(): QuestState {
  return useSyncExternalStore(subscribe, loadQuests, () => EMPTY);
}
