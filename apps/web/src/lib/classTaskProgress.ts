import { topicKey, type QuestEvent } from '@brett-und-blatt/quests';
import type { ClassTask } from '@brett-und-blatt/online';

/*
 * Fortschritt der Klassenaufgaben (#1901): Jede richtige Antwort mit Lernstoff (Partie am Partieende, Karteikasten) trägt hier nur Zeit
 * und Themen-Schlüssel ein, nie Frage oder Antwort. Das Strichbuch bleibt auf diesem Gerät (localStorage); an die Klasse geht nichts, die
 * Auswertung je Kind ist eine eigene Phase hinter dem Schalter `auswertung` (#1902). Ein Thema ist der `topicKey` des Namens, unter dem
 * gespielt wurde – das ist ein Thema aus dem Paket (Stoffauswahl im Spiel) oder der Paketname (Karteikasten), siehe `classTaskTopics.ts`.
 * Die Aufgabe zählt die Antworten zu allen diesen Namen seit ihrer Freischaltung (bzw. dem Anlegen).
 */

const KEY = 'brett-und-blatt:aufgaben-zaehler';
/** So viele Zeitpunkte je Thema bleiben höchstens erhalten (die ältesten fallen weg). */
export const LEDGER_MAX = 1000;

type Ledger = Record<string, number[]>;

function read(): Ledger {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Ledger) : {};
  } catch {
    return {};
  }
}

/** Trägt die richtigen Antworten aus Quest-Ereignissen ein. Fehler (Speicher voll, gesperrt) bleiben still. */
export function noteAnswers(events: readonly QuestEvent[]): void {
  const fresh: { topic: string; at: number }[] = [];
  for (const e of events) if (e.kind === 'answerCorrect' && typeof e.topic === 'string' && e.topic) fresh.push({ topic: e.topic, at: e.at });
  if (fresh.length === 0) return;
  try {
    const ledger = read();
    for (const e of fresh) {
      const list = ledger[e.topic] ?? [];
      list.push(e.at);
      ledger[e.topic] = list.length > LEDGER_MAX ? list.slice(-LEDGER_MAX) : list;
    }
    localStorage.setItem(KEY, JSON.stringify(ledger));
  } catch {
    // Zugabe, darf das Lernen nie stören.
  }
}

/** Richtige Antworten zum Paket seit der Freischaltung der Aufgabe. */
export function taskAnswers(task: Pick<ClassTask, 'from' | 'at'>, names: string | readonly string[], ledger: Ledger = read()): number {
  const topics = new Set((typeof names === 'string' ? [names] : names).map(topicKey));
  const since = task.from ?? task.at;
  let answers = 0;
  for (const topic of topics) if (topic) answers += (ledger[topic] ?? []).filter((at) => at >= since).length;
  return answers;
}

/** Stand der Aufgabe: Antworten, Ziel (falls vorgegeben) und ob das Ziel erreicht ist. Ohne Ziel gibt es nur den Zähler. */
export function taskProgress(task: Pick<ClassTask, 'from' | 'at' | 'count'>, names: string | readonly string[], ledger?: Ledger): { answers: number; target?: number; reached: boolean } {
  const answers = taskAnswers(task, names, ledger);
  return task.count ? { answers, target: task.count, reached: answers >= task.count } : { answers, reached: false };
}
