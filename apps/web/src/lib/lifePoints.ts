/**
 * Lebenspunkte-Zähler (#813): Figuren oder Spieler mit Höchst- und aktuellen Punkten und vorübergehenden Punkten,
 * Schaden und Heilung, Verlauf mit Rückgängig. Reine Funktionen auf einem JSON-Zustand.
 */

export interface LifeTracker {
  id: string;
  name: string;
  max: number;
  current: number;
  /** Vorübergehende Punkte: fangen Schaden zuerst ab, Heilung füllt sie nicht auf. */
  temp: number;
}

export interface LifeLogEntry {
  id: string;
  trackerId: string;
  /** Text wie „−7“ oder „+3“, mit Herkunft („von Goblin“). */
  text: string;
  before: { current: number; temp: number };
}

export interface LifeState {
  trackers: LifeTracker[];
  log: LifeLogEntry[];
}

export const LIFE_LIMIT = 9999;
export const LIFE_PRESETS = [10, 20, 30, 40, 100] as const;

let counter = 0;
const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));

export function defaultLife(): LifeState {
  return {
    trackers: [
      { id: 'spieler-1', name: 'Spieler 1', max: 20, current: 20, temp: 0 },
      { id: 'spieler-2', name: 'Spieler 2', max: 20, current: 20, temp: 0 },
    ],
    log: [],
  };
}

/** Schaden (positiv) trifft erst die vorübergehenden Punkte, dann die aktuellen; nie unter 0. */
export function applyDamage(t: LifeTracker, amount: number): LifeTracker {
  const dmg = clamp(amount, 0, LIFE_LIMIT);
  const fromTemp = Math.min(t.temp, dmg);
  return { ...t, temp: t.temp - fromTemp, current: Math.max(0, t.current - (dmg - fromTemp)) };
}

/** Heilung füllt bis zum Höchstwert auf. */
export function applyHealing(t: LifeTracker, amount: number): LifeTracker {
  return { ...t, current: Math.min(t.max, t.current + clamp(amount, 0, LIFE_LIMIT)) };
}

/** Ändert Punkte: negativ = Schaden, positiv = Heilung; mit Eintrag im Verlauf. */
export function changeLife(state: LifeState, id: string, delta: number, note = ''): LifeState {
  const t = state.trackers.find((x) => x.id === id);
  if (!t || delta === 0) return state;
  const next = delta < 0 ? applyDamage(t, -delta) : applyHealing(t, delta);
  // Heilung bei vollen Punkten oder Schaden am Boden ändert nichts – kein Eintrag im Verlauf.
  if (next.current === t.current && next.temp === t.temp) return state;
  const text = `${delta < 0 ? '−' : '+'}${Math.abs(Math.round(delta))}${note.trim() ? ` ${note.trim().slice(0, 30)}` : ''}`;
  const entry: LifeLogEntry = { id: newId('l'), trackerId: id, text, before: { current: t.current, temp: t.temp } };
  return { trackers: state.trackers.map((x) => (x.id === id ? next : x)), log: [entry, ...state.log].slice(0, 30) };
}

/** Nimmt die letzte Änderung zurück. */
export function undoLife(state: LifeState): LifeState {
  const [last, ...rest] = state.log;
  if (!last) return state;
  return { trackers: state.trackers.map((x) => (x.id === last.trackerId ? { ...x, ...last.before } : x)), log: rest };
}

export function setTemp(state: LifeState, id: string, temp: number): LifeState {
  return { ...state, trackers: state.trackers.map((x) => (x.id === id ? { ...x, temp: clamp(temp, 0, LIFE_LIMIT) } : x)) };
}

export function updateTracker(state: LifeState, id: string, patch: Partial<Pick<LifeTracker, 'name' | 'max' | 'current'>>): LifeState {
  return {
    ...state,
    trackers: state.trackers.map((x) => {
      if (x.id !== id) return x;
      const max = patch.max !== undefined ? clamp(patch.max, 1, LIFE_LIMIT) : x.max;
      const current = clamp(patch.current ?? x.current, 0, max);
      return { ...x, name: patch.name !== undefined ? patch.name.slice(0, 30) : x.name, max, current };
    }),
  };
}

export function addTracker(state: LifeState, name: string, max: number): LifeState {
  const m = clamp(max, 1, LIFE_LIMIT);
  const n = state.trackers.length + 1;
  return { ...state, trackers: [...state.trackers, { id: newId('t'), name: name.trim().slice(0, 30) || `Figur ${n}`, max: m, current: m, temp: 0 }].slice(0, 20) };
}

export function removeTracker(state: LifeState, id: string): LifeState {
  return { trackers: state.trackers.filter((x) => x.id !== id), log: state.log.filter((e) => e.trackerId !== id) };
}

/** Alle auf den Startwert (oder ihren Höchstwert), Verlauf leer. */
export function resetAll(state: LifeState, start?: number): LifeState {
  return {
    trackers: state.trackers.map((x) => {
      const max = start !== undefined ? clamp(start, 1, LIFE_LIMIT) : x.max;
      return { ...x, max, current: max, temp: 0 };
    }),
    log: [],
  };
}

/** Anteil der aktuellen Punkte (0 … 1) und Stufe für die Farbe des Balkens. */
export function lifeLevel(t: LifeTracker): { ratio: number; level: 'voll' | 'mittel' | 'knapp' | 'null' } {
  const ratio = t.max > 0 ? Math.max(0, Math.min(1, t.current / t.max)) : 0;
  return { ratio, level: t.current <= 0 ? 'null' : ratio <= 0.25 ? 'knapp' : ratio <= 0.6 ? 'mittel' : 'voll' };
}

export function lifeText(t: LifeTracker): string {
  return `${t.name}: ${t.current} von ${t.max}${t.temp > 0 ? `, ${t.temp} vorübergehend` : ''}${t.current <= 0 ? ', am Boden' : ''}`;
}

export function loadLife(raw: unknown): LifeState {
  if (!raw || typeof raw !== 'object') return defaultLife();
  const r = raw as Partial<LifeState>;
  if (!Array.isArray(r.trackers)) return defaultLife();
  const trackers = r.trackers
    .filter((t) => t && typeof t.id === 'string' && typeof t.max === 'number')
    .map((t) => ({ id: t.id, name: String(t.name ?? ''), max: clamp(t.max, 1, LIFE_LIMIT), current: clamp(Number(t.current) || 0, 0, LIFE_LIMIT), temp: clamp(Number(t.temp) || 0, 0, LIFE_LIMIT) }));
  const ids = new Set(trackers.map((t) => t.id));
  const log = Array.isArray(r.log) ? r.log.filter((e) => e && ids.has(e.trackerId) && e.before).slice(0, 30) : [];
  return { trackers, log };
}
