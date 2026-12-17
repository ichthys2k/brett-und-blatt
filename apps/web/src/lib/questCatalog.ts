import type { QuestDef } from '@brett-und-blatt/quests';

/*
 * Quest-Katalog (Vorhaben #1648, Q1.2): welche Quests gerade zählen dürfen. Vorerst gibt es keine eingebauten Quests;
 * weitere Quellen (Ausrufer, Klasse, Familie, Auszeichnungen, Q1.3) melden sich mit `registerQuestSource` an.
 */

/** Liefert die Quests einer Quelle zum Zeitpunkt `now`. Darf nie werfen und nichts verändern. */
export type QuestSource = (now: number) => readonly QuestDef[];

/** Eingebaute Quests; vorerst leer (Q1.3 füllt sie). */
const BUILTIN: readonly QuestDef[] = [];

const sources = new Set<QuestSource>();

/** Meldet eine Quelle an; liefert die Funktion zum Abmelden. */
export function registerQuestSource(source: QuestSource): () => void {
  sources.add(source);
  return () => void sources.delete(source);
}

/** Alle Quests, die jetzt zählen dürfen; bei gleicher ID gilt die zuerst gefundene (eingebaute vor angemeldeten). */
export function activeQuestDefs(now: number): QuestDef[] {
  const out: QuestDef[] = [];
  const ids = new Set<string>();
  const add = (defs: readonly QuestDef[]) => {
    for (const def of defs) {
      if (ids.has(def.id)) continue;
      ids.add(def.id);
      out.push(def);
    }
  };
  add(BUILTIN);
  for (const source of sources) {
    try {
      add(source(now));
    } catch {
      // Eine kaputte Quelle darf die anderen und den Tisch nicht stören.
    }
  }
  return out;
}

/** Quellen, deren Fortschritt anderswo gerechnet wird (Q1.3): Ereignisse zählen für sie nicht. */
export const EXTERNAL_SOURCES: ReadonlySet<QuestDef['source']> = new Set(['herald', 'class', 'honor']);
