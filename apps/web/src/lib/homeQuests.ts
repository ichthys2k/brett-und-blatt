import { HOME_QUEST_PREFIX, sanitizeQuestState } from '@brett-und-blatt/quests';
import type { HomeNote } from './mailboxCore';
import { gameInfos } from './modules';
import { passBook } from './passes';
import { categoryOf } from './rubriken';
import { HOME_STAND_MAX, loadHome, type HomeState } from './homeQuestStore';
import { countQuestEvent, loadQuests, updateQuestsFor } from './questStore';

/*
 * Bestätigen, Zähler und Elternschalter der Quests von zu Hause (Q3, #1655). Speicher und Quelle: `homeQuestStore.ts`.
 */

export { HOME_QUESTS_KEY, HOME_QUESTS_MAX, HOME_STAND_MAX } from './homeQuestStore';

// ------------------------------------------------------------------ Angebote und Bestätigungen aus dem Briefkasten

/**
 * Die Eltern bestätigen eine Quest. Ziel `familyConfirmed` zählt über das Ereignis, jede andere Quest gilt damit als geschafft
 * (auch eine gemeinsame der Familie: die Summe über alle Kinder bildet der Familienbildschirm). `done` wächst nur.
 */
export function confirmHomeQuest(questId: string, at = Date.now()): 'done' | 'already' | 'unknown' {
  const quest = loadHome().quests.find((q) => q.id === questId);
  if (!quest) return 'unknown';
  const id = `${HOME_QUEST_PREFIX}:${quest.id}`;
  if (loadQuests().done[id] !== undefined) return 'already';
  countQuestEvent(null, { kind: 'familyConfirmed', at, questId: id });
  if (loadQuests().done[id] === undefined) {
    updateQuestsFor(null, (state) =>
      state.done[id] !== undefined ? state : sanitizeQuestState({ ...state, progress: { ...state.progress, [id]: { ziel: { n: quest.n } } }, done: { ...state.done, [id]: at } }),
    );
  }
  return 'done';
}

/** Zähler für den Briefkasten: nur Kennung der Quest und Zahl (höchstens zehn, neueste zuerst); nichts sonst. */
export function homeQuestStand(): { quest: string; n: number }[] {
  const state = loadQuests();
  return loadHome()
    .quests.slice(0, HOME_STAND_MAX)
    .map((q) => {
      const id = `${HOME_QUEST_PREFIX}:${q.id}`;
      return { quest: q.id, n: state.done[id] !== undefined ? q.n : Math.min(q.n, state.progress[id]?.ziel?.n ?? 0) };
    });
}

// ------------------------------------------------------------------ Elternschalter

/** Ist eine Quest von zu Hause noch offen (nicht geschafft)? */
export function hasOpenHomeQuest(state: HomeState = loadHome(), done: Readonly<Record<string, number>> = loadQuests().done): boolean {
  return state.quests.some((q) => done[`${HOME_QUEST_PREFIX}:${q.id}`] === undefined);
}

/** Ein Lernspiel (nimmt Lernstoff an oder gehört zu Mathe): Es bleibt immer offen. */
export function isLearningGame(gameId: string): boolean {
  return gameInfos.find((g) => g.id === gameId)?.learn !== undefined || categoryOf(gameId) === 'math' || gameId.startsWith('quiz-');
}

/**
 * Soll der Start dieses Spiels erst die Aufgabe zeigen? Nur wenn die Eltern den Schalter eingeschaltet haben, eine Quest von zu
 * Hause offen ist und es kein Lernspiel ist. Gäste nie (sie haben keinen Briefkasten).
 */
export function homeFirstApplies(gameId: string, state: HomeState = loadHome(), done: Readonly<Record<string, number>> = loadQuests().done): boolean {
  return state.firstTask && !passBook.activeIsGuest() && hasOpenHomeQuest(state, done) && !isLearningGame(gameId);
}

/** 16 Hex-Zeichen aus einer Zeichenkette (zwei FNV-1a-Läufe); gleiche Quest, gleiche Lob-Kennung, damit Wiederholen nie doppelt lobt. */
function noteIdOf(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const ch of text) {
    a = Math.imul(a ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
    b = Math.imul(b + ch.codePointAt(0)!, 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/**
 * Das Lob zum Abschluss einer Quest von zu Hause: Die Bestätigung der Eltern ist das Lob. Es geht durch das vorhandene Lob von zu
 * Hause (`homeNotes.ts`, Stempel Stern, Kennung aus der Quest); der Text nennt nur den Titel der Quest.
 */
export function homeQuestPraise(questId: string, at = Date.now()): HomeNote | null {
  const quest = loadHome().quests.find((q) => q.id === questId);
  if (!quest) return null;
  return { id: noteIdOf(`quest:${questId}`), text: `Geschafft: ${quest.title}`, stamp: 'stern', at };
}
