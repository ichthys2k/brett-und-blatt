/**
 * Begegnungen zwischen zwei Spielfiguren mit Zustimmung beider (#1585, Stufe B, Teil 1).
 *
 * Reine Zustandsmaschine ohne Protokoll und Oberfläche: JSON-Zustand, deterministisch, die Zeit
 * kommt als Parameter (`nowMs`). Kinderregeln:
 * - Ablehnen kostet nichts; der Absender erfährt nur „abgelehnt“ (`declined`), nie ein Wort dazu.
 * - Wer jemanden stummgeschaltet hat (`blocked`), bekommt dessen Anfragen nicht; sie werden still
 *   verworfen (`silent`), damit sich niemand unter Druck fühlt.
 * - Höchstens eine offene Anfrage je Absender und je Empfänger, höchstens eine Anfrage je Absender
 *   alle `ENCOUNTER_COOLDOWN_MS`.
 */
import { FIGURE_CATALOG } from './player-figure-clips';

export interface EncounterKind {
  id: string;
  /** Deutsche Beschriftung für Knöpfe und Hinweise. */
  label: string;
  /** Katalogname des Partner-Clips (`partner: true` in `FIGURE_CATALOG`). */
  clip: string;
  /** Dauer der gemeinsamen Bewegung in Millisekunden. */
  durationMs: number;
}

export const ENCOUNTERS: readonly EncounterKind[] = [
  { id: 'high_five', label: 'Abklatschen', clip: 'high_five', durationMs: 1500 },
  { id: 'verbeugen', label: 'Verbeugen', clip: 'verbeugen', durationMs: 2000 },
];

/** Frist, in der der Empfänger antworten kann. */
export const ENCOUNTER_TTL_MS = 10_000;
/** Mindestabstand zwischen zwei Anfragen desselben Absenders. */
export const ENCOUNTER_COOLDOWN_MS = 5_000;
/** Obergrenze je Liste, damit ein Zustand nie unbegrenzt wächst. */
const MAX_LIST = 64;

export const encounterKind = (id: string): EncounterKind | undefined => ENCOUNTERS.find((kind) => kind.id === id);

export interface EncounterRequest {
  from: string;
  to: string;
  kind: string;
  /** Zeitpunkt der Anfrage. */
  atMs: number;
}

export interface EncounterState {
  /** Offene Anfragen. */
  requests: EncounterRequest[];
  /** Je Empfänger die Absender, deren Anfragen er nicht bekommen will. */
  blocked: Record<string, string[]>;
  /** Je Absender der Zeitpunkt der letzten Anfrage (für die Ratenbegrenzung). */
  lastSent: Record<string, number>;
}

export type EncounterRejectReason = 'self' | 'unknownKind' | 'busySender' | 'busyRecipient' | 'tooFast' | 'notFound' | 'notRecipient' | 'invalid';

export type EncounterEvent =
  | { type: 'requested'; from: string; to: string; kind: string; expiresMs: number }
  | { type: 'started'; start: { a: string; b: string; kind: string; atMs: number } }
  /** Nur an den Absender; nennt absichtlich nicht, wer abgelehnt hat. */
  | { type: 'declined'; from: string; kind: string }
  | { type: 'expired'; from: string; to: string; kind: string }
  /** Anfrage wurde still verworfen; dem Absender wird nichts gemeldet. */
  | { type: 'silent' }
  | { type: 'rejected'; reason: EncounterRejectReason }
  | { type: 'cancelled'; from: string; to: string; kind: string }
  | { type: 'none' };

export interface EncounterResult {
  state: EncounterState;
  event: EncounterEvent;
}

export const emptyEncounters = (): EncounterState => ({ requests: [], blocked: {}, lastSent: {} });

const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 64;
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Macht aus beliebigem JSON einen gültigen Zustand; Unbekanntes und Fehlerhaftes fällt weg. */
export function sanitizeEncounters(raw: unknown): EncounterState {
  const out = emptyEncounters();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  if (Array.isArray(src.requests)) {
    for (const item of src.requests) {
      if (out.requests.length >= MAX_LIST) break;
      if (typeof item !== 'object' || item === null) continue;
      const r = item as Record<string, unknown>;
      if (!isId(r.from) || !isId(r.to) || r.from === r.to || typeof r.kind !== 'string' || !encounterKind(r.kind) || !isTime(r.atMs)) continue;
      if (out.requests.some((q) => q.from === r.from || q.to === r.to)) continue;
      out.requests.push({ from: r.from, to: r.to, kind: r.kind, atMs: r.atMs });
    }
  }
  if (typeof src.blocked === 'object' && src.blocked !== null && !Array.isArray(src.blocked)) {
    for (const [who, list] of Object.entries(src.blocked as Record<string, unknown>).slice(0, MAX_LIST)) {
      if (!isId(who) || !Array.isArray(list)) continue;
      const ids = [...new Set(list.filter(isId))].slice(0, MAX_LIST);
      if (ids.length) out.blocked[who] = ids;
    }
  }
  if (typeof src.lastSent === 'object' && src.lastSent !== null && !Array.isArray(src.lastSent)) {
    for (const [who, at] of Object.entries(src.lastSent as Record<string, unknown>).slice(0, MAX_LIST)) {
      if (isId(who) && isTime(at)) out.lastSent[who] = at;
    }
  }
  return out;
}

const done = (state: EncounterState, event: EncounterEvent): EncounterResult => ({ state, event });
const rejected = (state: EncounterState, reason: EncounterRejectReason): EncounterResult => done(state, { type: 'rejected', reason });

/** Entfernt abgelaufene Anfragen; meldet die erste als `expired` (weitere verschwinden ebenfalls). */
export function expireEncounters(state: EncounterState, nowMs: number): EncounterResult & { expired: EncounterRequest[] } {
  const expired = state.requests.filter((r) => nowMs - r.atMs >= ENCOUNTER_TTL_MS);
  if (!expired.length) return { ...done(state, { type: 'none' }), expired };
  const next = { ...state, requests: state.requests.filter((r) => !expired.includes(r)) };
  const first = expired[0]!;
  return { ...done(next, { type: 'expired', from: first.from, to: first.to, kind: first.kind }), expired };
}

export interface ProposeInput {
  from: string;
  to: string;
  kind: string;
  nowMs: number;
}

export function proposeEncounter(state: EncounterState, input: ProposeInput): EncounterResult {
  const { from, to, kind, nowMs } = input;
  if (!isId(from) || !isId(to) || !isTime(nowMs)) return rejected(state, 'invalid');
  if (from === to) return rejected(state, 'self');
  if (!encounterKind(kind)) return rejected(state, 'unknownKind');
  const current = expireEncounters(state, nowMs).state;
  if (current.requests.some((r) => r.from === from)) return rejected(current, 'busySender');
  const last = current.lastSent[from];
  if (last !== undefined && nowMs - last < ENCOUNTER_COOLDOWN_MS) return rejected(current, 'tooFast');
  const lastSent = { ...current.lastSent, [from]: nowMs };
  // Stummgeschaltet: still verwerfen, ohne dass der Absender einen Unterschied merkt (Ratenbegrenzung zählt trotzdem).
  if (current.blocked[to]?.includes(from)) return done({ ...current, lastSent }, { type: 'silent' });
  if (current.requests.some((r) => r.to === to)) return rejected(current, 'busyRecipient');
  const request: EncounterRequest = { from, to, kind, atMs: nowMs };
  return done({ ...current, requests: [...current.requests, request], lastSent }, { type: 'requested', from, to, kind, expiresMs: nowMs + ENCOUNTER_TTL_MS });
}

export interface AnswerInput {
  /** Absender der Anfrage. */
  from: string;
  /** Empfänger der Anfrage. */
  to: string;
  /** Wer antwortet; nur der Empfänger darf. */
  by: string;
  accept: boolean;
  nowMs: number;
}

export function answerEncounter(state: EncounterState, input: AnswerInput): EncounterResult {
  const { from, to, by, accept, nowMs } = input;
  if (!isId(from) || !isId(to) || !isId(by) || !isTime(nowMs)) return rejected(state, 'invalid');
  const aged = expireEncounters(state, nowMs);
  const current = aged.state;
  const request = current.requests.find((r) => r.from === from && r.to === to);
  if (!request) {
    const wasExpired = aged.expired.find((r) => r.from === from && r.to === to);
    return wasExpired ? done(current, { type: 'expired', from, to, kind: wasExpired.kind }) : rejected(current, 'notFound');
  }
  if (by !== to) return rejected(current, 'notRecipient');
  const next = { ...current, requests: current.requests.filter((r) => r !== request) };
  if (!accept) return done(next, { type: 'declined', from, kind: request.kind });
  return done(next, { type: 'started', start: { a: from, b: to, kind: request.kind, atMs: nowMs } });
}

/** Der Absender nimmt seine Anfrage zurück. */
export function cancelEncounter(state: EncounterState, input: { from: string; to?: string }): EncounterResult {
  const request = state.requests.find((r) => r.from === input.from && (input.to === undefined || r.to === input.to));
  if (!request) return rejected(state, 'notFound');
  return done({ ...state, requests: state.requests.filter((r) => r !== request) }, { type: 'cancelled', from: request.from, to: request.to, kind: request.kind });
}

/** Stummschalten: `who` bekommt keine Anfragen mehr von `sender`; offene werden still entfernt. */
export function blockEncounters(state: EncounterState, who: string, sender: string): EncounterState {
  if (!isId(who) || !isId(sender) || who === sender) return state;
  const list = state.blocked[who] ?? [];
  const blocked = list.includes(sender) ? state.blocked : { ...state.blocked, [who]: [...list, sender].slice(-MAX_LIST) };
  return { ...state, blocked, requests: state.requests.filter((r) => !(r.to === who && r.from === sender)) };
}

export function unblockEncounters(state: EncounterState, who: string, sender: string): EncounterState {
  const list = state.blocked[who];
  if (!list?.includes(sender)) return state;
  const rest = list.filter((id) => id !== sender);
  const blocked = { ...state.blocked };
  if (rest.length) blocked[who] = rest;
  else delete blocked[who];
  return { ...state, blocked };
}

/** Prüft, dass jede Begegnungsart auf einen Partner-Clip des Katalogs zeigt. */
export const encounterClipIsPartner = (kind: EncounterKind): boolean => FIGURE_CATALOG.some((entry) => entry.id === kind.clip && entry.partner === true);
