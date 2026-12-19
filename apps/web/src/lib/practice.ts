import { loadClassToolDefault } from '@brett-und-blatt/ui/antwortwerkzeug';
import { decodePractice, effectiveSubtractionMethod, encodePractice, errorRuleLabel, newPracticeSeed, normalizePractice, PRACTICE_DEFAULT, type PracticeSpec, type SubtractionMethod } from '@brett-und-blatt/engine';
import { topicKey } from '@brett-und-blatt/quests';
import { loadAnswerToolSettings } from '@brett-und-blatt/ui';
import { passBook } from './passes';
import { countQuestEvents } from './questStore';
import { paths } from './router';

/*
 * Rechenübungen (#1777): Anlegen, Teilen und Spielen im Lernen-Hub. Die Übung steht ganz im Link (`encodePractice`), nichts geht an einen
 * Server. Auf dem Gerät bleiben nur: der Entwurf der Lehrkraft, eine Kennung, damit „je Kind andere Zahlen“ gilt, und eine kurze Liste
 * erledigter Übungen (Anzahl, nie einzelne Antworten).
 */

const DRAFT_KEY = 'brett-und-blatt:rechnen-entwurf';
const NONCE_KEY = 'brett-und-blatt:rechnen-kennung';
const DONE_KEY = 'brett-und-blatt:rechnen-erledigt';

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

/** Der zuletzt bearbeitete Entwurf (über den Link-Text geprüft); sonst eine neue Übung mit frischem Seed. */
export function loadPracticeDraft(): PracticeSpec {
  const code = read<string>(DRAFT_KEY);
  return (code && decodePractice(code)) || { ...PRACTICE_DEFAULT, seed: newPracticeSeed() };
}
export const savePracticeDraft = (spec: PracticeSpec): void => write(DRAFT_KEY, encodePractice(spec));

/** Eine Kennung dieses Geräts für „je Kind andere Zahlen“; bleibt gleich, damit dasselbe Kind dieselben Aufgaben wiederfindet. */
export function deviceNonce(): string {
  const stored = read<string>(NONCE_KEY);
  if (typeof stored === 'string' && /^[a-z0-9]{6,12}$/.test(stored)) return stored;
  const nonce = newPracticeSeed();
  write(NONCE_KEY, nonce);
  return nonce;
}

/** Der Link zu einer Übung (komplett im Teil hinter dem #). */
export function practiceLink(spec: PracticeSpec): string {
  return `${window.location.origin}${window.location.pathname}${paths.practice(encodePractice(spec))}`;
}

/** Das Verfahren, das für diese Übung gilt: Link, sonst Vorgabe der Klasse (#1839), sonst persönliche Einstellung, sonst Standard. */
export function methodFor(spec: PracticeSpec): SubtractionMethod {
  return effectiveSubtractionMethod(spec.method, loadAnswerToolSettings().subtractionMethod, loadClassToolDefault()?.subtractionMethod);
}

export { normalizePractice };

// ---------------------------------------------------------------- Ergebnis

/** Was bei einer Aufgabe geschah: wie oft falsch eingegeben, welche Fehlerarten, ob Zuschauen und ob die Antwort stimmte. */
export interface TaskResult {
  mistakes: number;
  errors: string[];
  watched: boolean;
  correct: boolean;
}

export interface PracticeSummary {
  total: number;
  /** Richtig beim ersten Versuch: ohne falsche Eingabe, nicht nur zugeschaut, Ergebnis stimmt. */
  firstTry: number;
  withHelp: number;
  /** Häufigste erkennbare Fehlerart (Kennung) mit Anzahl; null, wenn keine erkannt wurde. */
  topError: { id: string; count: number } | null;
}

export function summarizePractice(results: readonly TaskResult[]): PracticeSummary {
  const firstTry = results.filter((r) => r.correct && r.mistakes === 0 && !r.watched).length;
  const counts = new Map<string, number>();
  for (const r of results) for (const e of r.errors) counts.set(e, (counts.get(e) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return { total: results.length, firstTry, withHelp: results.length - firstTry, topError: top ? { id: top[0], count: top[1] } : null };
}

/** Die häufigste Fehlerart in Worten für Kinder und Eltern. */
export function topErrorSentence(summary: PracticeSummary): string | null {
  if (!summary.topError) return null;
  const { id, count } = summary.topError;
  return `Am häufigsten ist dir passiert: ${errorRuleLabel(id)} (${count}×).`;
}

// ---------------------------------------------------------------- erledigte Übungen (nur auf diesem Gerät)

export interface DoneEntry {
  code: string;
  at: number;
  firstTry: number;
  total: number;
}

export const loadDonePractices = (): DoneEntry[] => {
  const list = read<DoneEntry[]>(DONE_KEY);
  return Array.isArray(list) ? list.filter((e) => e && typeof e.code === 'string' && Number.isFinite(e.at)).slice(0, 30) : [];
};

/** Merkt die Übung als erledigt (die letzten 30, neueste zuerst) und zählt die richtigen Aufgaben für die Quests (nur Zähler). */
export function recordPracticeDone(code: string, summary: PracticeSummary, at = Date.now()): void {
  write(DONE_KEY, [{ code, at, firstTry: summary.firstTry, total: summary.total }, ...loadDonePractices().filter((e) => e.code !== code)].slice(0, 30));
}

/** Eine fertige Aufgabe zählt als richtige Antwort, wenn sie stimmt (Quests sind eine Zugabe, ein Gast zählt nichts). */
export function countPracticeAnswer(at = Date.now()): void {
  if (passBook.activeIsGuest()) return;
  try {
    const topic = topicKey('Schriftlich rechnen');
    countQuestEvents(null, [{ kind: 'answerCorrect', at, packId: 'rechnen', ...(topic ? { topic } : {}) }]);
  } catch {
    // Quests dürfen das Üben nie stören.
  }
}
