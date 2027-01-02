import type { SeatConfig } from '@brett-und-blatt/engine';
import { learnOptionSummary, type GameResult } from '@brett-und-blatt/engine';
import { topicKey, type QuestEvent } from '@brett-und-blatt/quests';
import { noteTraps } from './classTraps';
import { passBook } from './passes';
import { noteAnswers } from './classTaskProgress';
import { countQuestEvents } from './questStore';

/*
 * Lernereignis `answerCorrect` (Vorhaben #1648, Q4.1, #1667): Am Partieende zählt jede Karte, die das Spiel über seinen
 * Lernbericht (`GameUi.learning.report`) als „sicher“ meldet, als richtige Antwort – aber nur in einer Partie mit gewähltem Lernstoff
 * (Option `lern`). Gezählt wird nur im eigenen Pass: nie für Gäste, online nur der eigene Platz, am Gerät der Platz mit Pass bzw.
 * der erste freie Platz (der gehört dem aktiven Pass, wie im Partiebuch). Gespeichert wird allein ein Zähler und der Themen-Schlüssel
 * (`topicKey` des Paketnamens), nie Frage, Antwort oder Stoff.
 */

export interface LearnAnswerTarget {
  seat: number;
  /** Pass, dem die Antworten gehören; null: der aktive. */
  passId: string | null;
}

/** Welche Plätze zählen für welchen Pass? Rein, spiegelt die Zuordnung des Partiebuchs (`rowsFor`). */
export function learnAnswerTargets(seats: readonly SeatConfig[], online?: { yourSeat: number | null; tournament: boolean }): LearnAnswerTarget[] {
  if (online) return online.yourSeat === null || online.tournament ? [] : [{ seat: online.yourSeat, passId: null }];
  const out: LearnAnswerTarget[] = [];
  let freeTaken = false;
  seats.forEach((seat, index) => {
    if (seat.kind !== 'human') return;
    if (seat.passId) {
      out.push({ seat: index, passId: seat.passId });
    } else if (!freeTaken) {
      // Plätze mit freiem Namen sind nicht eindeutig einem Pass zuzuordnen; nur der erste gehört dem aktiven Pass.
      freeTaken = true;
      out.push({ seat: index, passId: null });
    }
  });
  return out;
}

/** Die Ereignisse einer Partie für einen Platz: je „sicherer“ Karte eines. Leer ohne Lernstoff. */
export function answerEventsFor(rows: readonly { sure: boolean }[], options: Readonly<Record<string, unknown>> | undefined, at: number, gameId?: string): QuestEvent[] {
  const summary = learnOptionSummary(options?.lern);
  if (!summary) return [];
  const topic = topicKey(summary.name);
  const right = rows.filter((row) => row.sure).length;
  return Array.from({ length: right }, (): QuestEvent => ({ kind: 'answerCorrect', at, ...(topic ? { topic } : {}), ...(gameId ? { gameId } : {}) }));
}

/**
 * Zählt die richtigen Antworten einer Partie für die Quests. `report` liefert den Lernbericht eines Platzes. Ein Gast zählt nichts;
 * Quests sind eine Zugabe und dürfen den Tisch nie stören.
 */
export function countLearnAnswers(input: {
  seats: readonly SeatConfig[];
  options: Readonly<Record<string, unknown>> | undefined;
  report: (seat: number) => ({ sure: boolean } & Partial<GameResult>)[];
  online?: { yourSeat: number | null; tournament: boolean };
  at: number;
  /** Spiel der Partie, für Quests mit bestimmtem Spiel. */
  gameId?: string;
}): void {
  const guestId = passBook.activeIsGuest() ? passBook.activeId() : undefined;
  for (const target of learnAnswerTargets(input.seats, input.online)) {
    if (guestId !== undefined && (target.passId === null || target.passId === guestId)) continue;
    try {
      const rows = input.report(target.seat);
      const events = answerEventsFor(rows, input.options, input.at, input.gameId);
      countQuestEvents(target.passId, events);
      noteAnswers(events);
      const summary = learnOptionSummary(input.options?.lern);
      if (summary) noteTraps(topicKey(summary.name), rows);
      // Eine Lehrkraft, die zuschaut, soll den Stand gleich sehen (`startClassProgressSync`).
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('bub-learn-changed'));
    } catch {
      // Quests sind eine Zugabe und dürfen nie den Tisch stören.
    }
  }
}

/** Kennung der Herkunft „Karteikasten“ im Ereignis (`packId`); keine Paketkennung, kein Stoff. */
export const KARTEIKASTEN_PACK = 'karteikasten';

/** Das Ereignis für eine Karte im Karteikasten: nur bei „gewusst“ (Bewertung 2 bis 4), sonst keines. Rein. */
export function karteikastenEvent(packName: string, ease: number, at: number): QuestEvent | null {
  if (ease < 2) return null;
  const topic = topicKey(packName);
  return { kind: 'answerCorrect', at, packId: KARTEIKASTEN_PACK, ...(topic ? { topic } : {}) };
}

/**
 * Zählt eine gewusste Karte des Karteikastens (Planantwort, nicht „Üben“) für den eigenen Pass. Ein Gast zählt nichts; es wird nur
 * der Zähler samt Themen-Schlüssel gespeichert.
 */
export function countKarteikastenAnswer(packName: string, ease: number, at = Date.now()): void {
  if (passBook.activeIsGuest()) return;
  try {
    const event = karteikastenEvent(packName, ease, at);
    if (event) {
      countQuestEvents(null, [event]);
      noteAnswers([event]);
    }
  } catch {
    // Quests sind eine Zugabe und dürfen das Lernen nie stören.
  }
}
