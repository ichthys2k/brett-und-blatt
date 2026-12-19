import { homeQuestDef, homeQuestFromOffer, type CustomQuest, type HomeQuestOffer, type QuestDef } from '@brett-und-blatt/quests';
import { useSyncExternalStore } from 'react';
import { registerQuestSource } from './questCatalog';

/*
 * Quests von zu Hause und Elternschalter (Q3, #1655; Datenschutz: `docs/datenschutz-quest-familie.md`, Gegenstelle
 * `docs/spiele/quests-familie-startseite.md`). Die Eltern vergeben am Familienbildschirm unterschriebene Quests; sie kommen über den
 * Backzeit-Briefkasten (`mailbox.ts`), liegen hier je Pass (`brett-und-blatt:quests-heim`, nur auf diesem Gerät) und erscheinen als
 * Quests „Von zu Hause“ im Quest-Buch. An den Briefkasten geht nur der Zähler je Quest (Kennung + Zahl), nie ein Name oder eine Antwort.
 *
 * Elternschalter „erst Aufgabe, dann spielen“: Standard aus; nur der Familienbildschirm schaltet ihn an und aus. Er gilt, solange der
 * Pass mit dem Briefkasten verbunden ist; löst jemand die Verbindung, ist er aus (nie ein Zustand, aus dem es keinen Weg zurück gibt).
 * Er hält nie Lernspiele, das Quest-Buch, Lernen, Brezelbach oder eine laufende Partie auf und löscht oder sperrt nichts.
 */

export const HOME_QUESTS_KEY = 'brett-und-blatt:quests-heim';
/** Höchstens so viele Quests von zu Hause hebt ein Pass auf. */
export const HOME_QUESTS_MAX = 30;
/** Höchstens so viele Zähler gehen an den Briefkasten (wie `STAND_MAX` des Servers). */
export const HOME_STAND_MAX = 10;

export interface HomeState {
  v: 1;
  quests: CustomQuest[];
  /** Elternschalter „erst Aufgabe, dann spielen“. */
  firstTask: boolean;
}

const EMPTY: HomeState = { v: 1, quests: [], firstTask: false };
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: HomeState } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(HOME_QUESTS_KEY);
  } catch {
    return null;
  }
}

/** Liest einen gespeicherten Stand; Ungültiges fällt weg (jede Quest läuft durch dieselbe Prüfung wie beim Einlesen). */
export function sanitizeHomeState(raw: unknown): HomeState {
  if (!raw || typeof raw !== 'object') return EMPTY;
  const e = raw as { quests?: unknown; firstTask?: unknown };
  const seen = new Set<string>();
  const quests: CustomQuest[] = [];
  for (const item of Array.isArray(e.quests) ? e.quests : []) {
    const q = item as CustomQuest;
    if (!q || typeof q !== 'object' || typeof q.id !== 'string' || seen.has(q.id) || q.by !== 'family') continue;
    const checked = homeQuestFromOffer({ id: q.id, tpl: q.tpl, n: q.n, title: q.title, text: q.text ?? '', from: q.from ?? '', reward: q.reward ? (q.reward.kind === 'stamp' ? `stempel:${q.reward.name}` : `backzeit:${q.reward.minutes}`) : '', coop: q.coop === 'family' });
    if (!checked) continue;
    seen.add(q.id);
    quests.push(checked);
  }
  return { v: 1, quests: quests.slice(0, HOME_QUESTS_MAX), firstTask: e.firstTask === true };
}

export function loadHome(): HomeState {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.state;
  let state = EMPTY;
  try {
    state = sanitizeHomeState(raw ? JSON.parse(raw) : null);
  } catch {
    state = EMPTY;
  }
  cache = { raw, state };
  return state;
}

function saveHome(state: HomeState): void {
  try {
    if (state.quests.length === 0 && !state.firstTask) window.localStorage.removeItem(HOME_QUESTS_KEY);
    else window.localStorage.setItem(HOME_QUESTS_KEY, JSON.stringify(state));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen; der Briefkasten liefert Angebote und Schalter beim nächsten Abholen wieder.
  }
  cache = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HOME_QUESTS_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useHome(): HomeState {
  return useSyncExternalStore(subscribe, loadHome, () => EMPTY);
}

/** Die Quests von zu Hause als Definitionen (Kennung `heim:<id>`). */
export function homeQuestDefs(state: HomeState = loadHome()): QuestDef[] {
  return state.quests.map(homeQuestDef);
}

registerQuestSource(() => homeQuestDefs());

// ------------------------------------------------------------------ Angebote aus dem Briefkasten

/**
 * Legt abgeholte Angebote ab. Gibt die Kennungen zurück, die der Briefkasten löschen darf: gespeicherte, schon bekannte und ungültige
 * (damit nichts den Briefkasten verstopft). Ist das Gerät voll, bleibt das Angebot dort liegen.
 */
export function keepHomeOffers(offers: readonly HomeQuestOffer[]): { fresh: CustomQuest[]; ack: string[] } {
  const state = loadHome();
  const quests = [...state.quests];
  const fresh: CustomQuest[] = [];
  const ack: string[] = [];
  for (const offer of offers) {
    const quest = homeQuestFromOffer(offer);
    if (!quest || quests.some((q) => q.id === quest.id)) {
      ack.push(offer.id);
      continue;
    }
    if (quests.length >= HOME_QUESTS_MAX) continue;
    quests.unshift(quest);
    fresh.push(quest);
    ack.push(offer.id);
  }
  if (fresh.length > 0) saveHome({ ...state, quests });
  return { fresh, ack };
}

/** Schaltet „erst Aufgabe, dann spielen“ (nur vom Briefkasten aus aufgerufen, nie von einer Einstellung des Kindes). */
export function setFirstTask(on: boolean): void {
  const state = loadHome();
  if (state.firstTask === on) return;
  saveHome({ ...state, firstTask: on });
}

/** Der Briefkasten ist weg oder gelöst: Der Elternschalter ist aus, die Quests bleiben. */
export function clearHomeSettings(): void {
  setFirstTask(false);
}

/** Nur für Tests. */
export function resetHomeForTests(): void {
  cache = null;
  listeners.clear();
}
