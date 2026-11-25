/**
 * Initiative-Liste für Kämpfe im Rollenspiel (#812): Teilnehmer mit Initiativwert, Reihenfolge, wer dran ist,
 * Runden und kurze Zustände mit Rundenzähler. Reine Funktionen auf einem JSON-Zustand (gespeichert im Browser).
 */
import { randomInt } from './helpers';

export type CombatSide = 'held' | 'gegner';

export interface Condition {
  id: string;
  name: string;
  /** Verbleibende Runden; `null` = bis zum Entfernen. Gezählt wird zu Beginn des eigenen Zugs. */
  rounds: number | null;
}

export interface Combatant {
  id: string;
  name: string;
  side: CombatSide;
  initiative: number;
  /** Initiativbonus (Geschicklichkeit): entscheidet bei Gleichstand und beim Würfeln. */
  bonus: number;
  /** Gegnergruppe („3 Goblins“): ein Eintrag, eine Initiative. */
  count: number;
  /** Bewusstlos, geflohen …: wird übersprungen, bleibt aber in der Liste. */
  out: boolean;
  conditions: Condition[];
  /** Stichwurf bei völligem Gleichstand (W20, nur zum Sortieren). */
  tie: number;
}

export interface CombatState {
  combatants: Combatant[];
  /** Reihenfolge der Kennungen (sortiert, danach von Hand verschiebbar). */
  order: string[];
  /** Kennung dessen, der dran ist (`null` vor dem ersten Zug). */
  active: string | null;
  round: number;
  /** Frühere Zustände für „Zurück“ (ohne eigene Geschichte, höchstens 30). */
  history: Omit<CombatState, 'history'>[];
}

export const CONDITION_PRESETS = ['Vergiftet', 'Betäubt', 'Liegend', 'Verängstigt', 'Gelähmt', 'Unsichtbar', 'Gesegnet', 'Konzentration'] as const;

export const EMPTY_COMBAT: CombatState = { combatants: [], order: [], active: null, round: 1, history: [] };

let counter = 0;
const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Sortiert nach Initiative, dann Bonus, dann Stichwurf, dann Name. */
export function sortedIds(combatants: readonly Combatant[]): string[] {
  return [...combatants].sort((a, b) => b.initiative - a.initiative || b.bonus - a.bonus || b.tie - a.tie || a.name.localeCompare(b.name, 'de')).map((c) => c.id);
}

function snapshot(state: CombatState): Omit<CombatState, 'history'> {
  return { combatants: state.combatants.map((c) => ({ ...c, conditions: c.conditions.map((x) => ({ ...x })) })), order: [...state.order], active: state.active, round: state.round };
}

function withHistory(prev: CombatState, next: Omit<CombatState, 'history'>): CombatState {
  return { ...next, history: [snapshot(prev), ...prev.history].slice(0, 30) };
}

/** Würfelt einen W20 + Bonus und einen Stichwurf. */
export function rollInitiative(bonus: number, rng?: () => number): { initiative: number; tie: number } {
  return { initiative: randomInt(1, 20, rng) + bonus, tie: randomInt(1, 20, rng) };
}

export interface NewCombatant {
  name: string;
  side: CombatSide;
  bonus: number;
  count: number;
  /** Fester Wert; ohne Wert wird gewürfelt. */
  initiative?: number;
}

export function addCombatant(state: CombatState, input: NewCombatant, rng?: () => number): CombatState {
  const rolled = rollInitiative(input.bonus, rng);
  const c: Combatant = {
    id: newId('k'),
    name: input.name.trim().slice(0, 40) || (input.side === 'held' ? 'Held' : 'Gegner'),
    side: input.side,
    bonus: input.bonus,
    count: Math.max(1, Math.min(99, Math.round(input.count))),
    initiative: input.initiative ?? rolled.initiative,
    tie: rolled.tie,
    out: false,
    conditions: [],
  };
  const combatants = [...state.combatants, c];
  return withHistory(state, { ...snapshot(state), combatants, order: sortedIds(combatants) });
}

export function removeCombatant(state: CombatState, id: string): CombatState {
  const combatants = state.combatants.filter((c) => c.id !== id);
  const order = state.order.filter((x) => x !== id);
  let active = state.active;
  if (active === id) {
    const live = order.filter((x) => !combatants.find((c) => c.id === x)?.out);
    const idx = state.order.indexOf(id);
    active = live.find((x) => state.order.indexOf(x) > idx) ?? live[0] ?? null;
  }
  return withHistory(state, { ...snapshot(state), combatants, order, active });
}

/** Ändert Werte eines Teilnehmers; ändert sich Initiative oder Bonus, wird neu sortiert. */
export function updateCombatant(state: CombatState, id: string, patch: Partial<Omit<Combatant, 'id'>>): CombatState {
  const combatants = state.combatants.map((c) => (c.id === id ? { ...c, ...patch } : c));
  const resort = patch.initiative !== undefined || patch.bonus !== undefined;
  return withHistory(state, { ...snapshot(state), combatants, order: resort ? sortedIds(combatants) : state.order });
}

/** Verschiebt einen Teilnehmer um eine Stelle (−1 nach oben, +1 nach unten). */
export function moveCombatant(state: CombatState, id: string, delta: -1 | 1): CombatState {
  const idx = state.order.indexOf(id);
  const to = idx + delta;
  if (idx < 0 || to < 0 || to >= state.order.length) return state;
  const order = [...state.order];
  [order[idx], order[to]] = [order[to]!, order[idx]!];
  return withHistory(state, { ...snapshot(state), order });
}

/** Würfelt für alle neu (fester Bonus bleibt) und beginnt bei Runde 1 ohne aktiven Zug. */
export function newEncounter(state: CombatState, reroll: boolean, rng?: () => number): CombatState {
  const combatants = state.combatants.map((c) => ({ ...c, out: false, conditions: [], ...(reroll ? rollInitiative(c.bonus, rng) : {}) }));
  return withHistory(state, { combatants, order: sortedIds(combatants), active: null, round: 1 });
}

/** Zieht einen Zug weiter. Am Ende der Reihe beginnt die nächste Runde. Zustände zählen beim Zugbeginn herunter. */
export function nextTurn(state: CombatState): CombatState {
  const live = state.order.filter((id) => !state.combatants.find((c) => c.id === id)?.out);
  if (live.length === 0) return state;
  let round = state.round;
  let active: string;
  if (state.active === null) active = live[0]!;
  else {
    const idx = state.order.indexOf(state.active);
    const after = live.find((id) => state.order.indexOf(id) > idx);
    if (after) active = after;
    else {
      active = live[0]!;
      round++;
    }
  }
  const combatants = state.combatants.map((c) => {
    if (c.id !== active) return c;
    const conditions = c.conditions.flatMap((x) => (x.rounds === null ? [x] : x.rounds > 1 ? [{ ...x, rounds: x.rounds - 1 }] : []));
    return { ...c, conditions };
  });
  return withHistory(state, { combatants, order: state.order, active, round });
}

/** Nimmt den letzten Schritt zurück (auch Hinzufügen, Entfernen, Zustände). */
export function undo(state: CombatState): CombatState {
  const [prev, ...rest] = state.history;
  return prev ? { ...prev, history: rest } : state;
}

export function addCondition(state: CombatState, id: string, name: string, rounds: number | null): CombatState {
  const c = state.combatants.find((x) => x.id === id);
  if (!c || !name.trim()) return state;
  return updateCombatant(state, id, { conditions: [...c.conditions, { id: newId('z'), name: name.trim().slice(0, 30), rounds: rounds && rounds > 0 ? rounds : null }] });
}

export function removeCondition(state: CombatState, id: string, conditionId: string): CombatState {
  const c = state.combatants.find((x) => x.id === id);
  if (!c) return state;
  return updateCombatant(state, id, { conditions: c.conditions.filter((x) => x.id !== conditionId) });
}

/** Wer nach dem Aktiven dran ist (übersprungene ausgenommen). */
export function upNext(state: CombatState): Combatant | null {
  const live = state.order.filter((id) => !state.combatants.find((c) => c.id === id)?.out);
  if (live.length === 0) return null;
  if (state.active === null) return state.combatants.find((c) => c.id === live[0]) ?? null;
  const idx = state.order.indexOf(state.active);
  const id = live.find((x) => state.order.indexOf(x) > idx) ?? live[0]!;
  return state.combatants.find((c) => c.id === id) ?? null;
}

export function displayName(c: Combatant): string {
  return c.count > 1 ? `${c.count} × ${c.name}` : c.name;
}

export function conditionText(x: Condition): string {
  return x.rounds === null ? x.name : `${x.name} (${x.rounds} ${x.rounds === 1 ? 'Runde' : 'Runden'})`;
}

/** Liest einen gespeicherten Zustand vorsichtig ein. */
export function loadCombat(raw: unknown): CombatState {
  if (!raw || typeof raw !== 'object') return EMPTY_COMBAT;
  const r = raw as Partial<CombatState>;
  if (!Array.isArray(r.combatants) || !Array.isArray(r.order)) return EMPTY_COMBAT;
  const combatants = r.combatants.filter((c) => c && typeof c.id === 'string').map((c) => ({ ...c, conditions: Array.isArray(c.conditions) ? c.conditions : [] }));
  const ids = new Set(combatants.map((c) => c.id));
  const order = r.order.filter((id) => ids.has(id));
  for (const c of combatants) if (!order.includes(c.id)) order.push(c.id);
  return { combatants, order, active: typeof r.active === 'string' && ids.has(r.active) ? r.active : null, round: typeof r.round === 'number' && r.round > 0 ? r.round : 1, history: [] };
}
