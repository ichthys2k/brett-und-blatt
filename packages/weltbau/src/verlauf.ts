/** Rückgängig und Wiederholen über unveränderliche Schnappschüsse des Dokuments (Strukturteilung, kein Kopieren der Teile). */
export interface Verlauf<T> {
  readonly jetzt: T;
  readonly zurueck: readonly T[];
  readonly vor: readonly T[];
}

export const VERLAUF_MAX = 100;

export function neuerVerlauf<T>(start: T): Verlauf<T> {
  return { jetzt: start, zurueck: [], vor: [] };
}

export function festhalten<T>(v: Verlauf<T>, neu: T): Verlauf<T> {
  if (Object.is(neu, v.jetzt)) return v;
  return { jetzt: neu, zurueck: [...v.zurueck, v.jetzt].slice(-VERLAUF_MAX), vor: [] };
}

export function rueckgaengig<T>(v: Verlauf<T>): Verlauf<T> {
  const last = v.zurueck[v.zurueck.length - 1];
  if (last === undefined) return v;
  return { jetzt: last, zurueck: v.zurueck.slice(0, -1), vor: [v.jetzt, ...v.vor] };
}

export function wiederholen<T>(v: Verlauf<T>): Verlauf<T> {
  const next = v.vor[0];
  if (next === undefined) return v;
  return { jetzt: next, zurueck: [...v.zurueck, v.jetzt].slice(-VERLAUF_MAX), vor: v.vor.slice(1) };
}
