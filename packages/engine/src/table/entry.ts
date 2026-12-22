/**
 * Freie Antworten am Tisch (S7, #1024): Schild mit der Frage, eine Eingabe (`EntryZone`) und die übrigen Züge
 * (Beenden, Weiter) als Knöpfe. Der Zug mit `answerType` steht für die Antwort; sein Feld `field` füllt die Eingabe.
 * Aus Sicht und erlaubten Zügen gebaut; die Lösung steht nie darin.
 */
import { moveButtons } from './buttons';
import type { EntryZone, TableAction, TableSpec, Zone } from './types';

export interface EntryTableOptions<M extends { type: string }> {
  moves: readonly M[];
  /** Zugart der Antwort, z. B. `'answer'` oder `'submit'`. */
  answerType: string;
  /** Feld im Zug, das die Eingabe füllt. */
  field: string;
  /** Platzhalter für das Feld (Art des Wertes: 0, '' oder []). */
  placeholder: number | string | number[] | number[][] | Record<string, unknown>;
  /** Die Eingabe; `null`, solange nichts zu beantworten ist. */
  entry: Omit<EntryZone, 'kind' | 'id'> | null;
  /** Zeilen des Schildes (Frage, Hinweise). */
  sign: string[];
  /** Zugtext der übrigen Züge. */
  label: (move: M, index: number) => string;
  seats?: number;
  me: number | null;
  hint?: string;
}

export function entryTable<M extends { type: string }>(o: EntryTableOptions<M>): TableSpec {
  const zones: Zone[] = [];
  if (o.sign.length) zones.push({ kind: 'sign', id: 'frage', lines: o.sign, at: [0, -0.12] });
  const actions: TableAction[] = [];
  if (o.me !== null && o.entry) {
    const index = o.moves.findIndex((m) => m.type === o.answerType);
    if (index >= 0) {
      zones.push({ kind: 'entry', id: 'eingabe', ...o.entry });
      actions.push({ kind: 'enter', path: [{ zone: 'eingabe', at: 0 }], move: index, set: { field: o.field, value: o.placeholder } });
    }
  }
  if (o.me !== null) {
    const buttons = moveButtons(o.moves, o.label, { skip: (m) => m.type === o.answerType });
    if (buttons.zone) zones.push(buttons.zone);
    actions.push(...buttons.actions);
  }
  return { zones, objects: [], actions, secretMoves: true, seating: { count: o.seats ?? 1, me: o.me }, ...(o.hint ? { hint: o.hint } : {}) };
}

/**
 * Ein getippter Bruch für die Eingabe `fraction` („5/12“, „3“, auch mit Minus und Leerzeichen): Zähler und Nenner;
 * bei einer ganzen Zahl fehlt `den`. Nenner 0, Dezimalzahlen und alles andere sind ungültig (`null`).
 */
export function parseFractionEntry(text: string): { value: number; den?: number } | null {
  const m = /^\s*([-−]?\d{1,9})\s*(?:\/\s*(\d{1,9}))?\s*$/.exec(text);
  if (!m) return null;
  const value = Number(m[1]!.replace('−', '-'));
  if (m[2] === undefined) return { value };
  const den = Number(m[2]);
  return den === 0 ? null : { value, den };
}

/**
 * Getippte Antwort am Tisch (#2216): eine Texteingabe statt des Beispielzugs. Werkzeuge gibt es am 3D-Tisch nicht; ihre Antwort
 * lässt sich dort als Text eingeben. `null`/leer, wenn kein Zug der Art `type` erlaubt ist.
 */
export function typedEntry<M extends { type: string }>(moves: readonly M[], type: string, prompt: string): { zone: Zone | null; actions: TableAction[] } {
  const index = moves.findIndex((m) => m.type === type);
  if (index < 0) return { zone: null, actions: [] };
  return {
    zone: { kind: 'entry', id: 'getippt', mode: 'text', prompt },
    actions: [{ kind: 'enter', path: [{ zone: 'getippt', at: 0 }], move: index, set: { field: 'text', value: '' } }],
  };
}
