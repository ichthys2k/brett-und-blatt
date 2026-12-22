import { addTraps, type GameResult, type TrapTally } from '@brett-und-blatt/engine';
import { topicKey } from '@brett-und-blatt/quests';

/*
 * Typische Fehler je Thema, nur auf diesem Gerät. An die Leitung geht daraus allein, was zu Themen der Klassenpakete gehört
 * (`classTraps`), so wie es der Hinweis zum Lernstand verspricht. Die allgemeine Fehlerzählung (`learnStore.ts`) bleibt davon getrennt
 * und wird nie geteilt.
 */

const KEY = 'brett-und-blatt:klassenfehler';
const TOPICS_MAX = 200;

type Ledger = Record<string, TrapTally>;

function read(): Ledger {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Ledger) : {};
  } catch {
    return {};
  }
}

/** Zählt die Fehlerarten einer Partie zum Thema, unter dem gespielt wurde. Fehler beim Speichern bleiben still. */
export function noteTraps(topic: string | null | undefined, results: readonly Partial<GameResult>[]): void {
  if (!topic || !results.some((r) => r.trap && !r.sure)) return;
  try {
    const ledger = read();
    if (!(topic in ledger) && Object.keys(ledger).length >= TOPICS_MAX) return;
    ledger[topic] = addTraps(ledger[topic], results as GameResult[]);
    localStorage.setItem(KEY, JSON.stringify(ledger));
  } catch {
    // Zugabe, darf das Lernen nie stören.
  }
}

/** Die Fehlerarten zu den Themen dieser Namen, zusammengezählt. */
export function classTraps(names: readonly string[], ledger: Ledger = read()): TrapTally {
  const out: TrapTally = {};
  for (const topic of new Set(names.map(topicKey))) {
    if (!topic) continue;
    for (const [rule, n] of Object.entries(addTraps(ledger[topic], []))) out[rule] = (out[rule] ?? 0) + n;
  }
  return out;
}
