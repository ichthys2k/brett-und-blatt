/*
 * Partien aus der VR-Brille (Belohnungen in VR, Weg A): Die VR-App merkt sich beendete Online-Partien, die Web-App
 * holt sie über den Kopplungsweg (verschlüsselt, mit Prüfbild) und bucht sie in den Spielerpass. Hier liegen Format und
 * strenge Prüfung, die beide Seiten teilen. Der Server sieht davon nichts; nichts wird dort gespeichert.
 */
import type { BotLevel, Result } from '@brett-und-blatt/engine';
import { parseRoomCode } from './codes';

/** Gerätename des Vorgangs beim Abholen (Rolle „empfängt“); bewusst ein anderer als beim Pass-Weg. */
export const VR_GAMES_DEVICE = 'VR-Partien';
/** So viele Partien hält die Brille höchstens, die ältesten fallen zuerst weg. */
export const VR_GAMES_MAX = 50;
/** So lange bleibt eine Partie abholbar. */
export const VR_GAMES_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Spielraum für abweichende Uhren von Brille und Gerät. */
const CLOCK_SKEW_MS = 60 * 60 * 1000;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
const MAX_SEATS = 64;

export interface VrGameSeat {
  kind: 'human' | 'bot';
  name: string;
  avatar?: string;
  level?: BotLevel;
}

export interface VrGame {
  /** `<Raumcode>/<Runde>`, wie `OnlineSession.id` in der Web-App. */
  sessionId: string;
  gameId: string;
  endedAt: number;
  durationMs: number;
  /** Eigener Platz. */
  seat: number;
  seats: VrGameSeat[];
  result: Result;
  /** Auf diesem Platz selbst aufgegeben. */
  resigned?: true;
  /** Turnierpartie. */
  tournament?: true;
  /** Nur Serienspiele: fertige Runden (`GameUi.seriesRoundsDone`, #560). */
  roundsDone?: number;
}

export interface VrGamesPayload {
  kind: 'vr-games';
  v: 1;
  /** Verbindungsnummer des Passes, mit dem die Brille gekoppelt ist. */
  link: string;
  games: VrGame[];
}

const LINK_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** Neue Verbindungsnummer: 128 Bit Zufall (Base64url). */
export function randomVrLink(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const parseVrLink = (value: unknown): string | null => (typeof value === 'string' && LINK_PATTERN.test(value) ? value : null);

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, max) : '');
const int = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

function sanitizeSeat(value: unknown): VrGameSeat | null {
  const v = value as Record<string, unknown> | null;
  if (!v || (v.kind !== 'human' && v.kind !== 'bot')) return null;
  const avatar = text(v.avatar, 20);
  const level = v.level === 'easy' || v.level === 'medium' || v.level === 'hard' ? v.level : undefined;
  return { kind: v.kind, name: text(v.name, 40), ...(avatar ? { avatar } : {}), ...(level ? { level } : {}) };
}

function sanitizeResult(value: unknown, seats: number): Result | null {
  const v = value as Record<string, unknown> | null;
  if (!v) return null;
  const reason = text(v.reason, 20);
  const extra = reason ? { reason } : {};
  if (v.kind === 'draw') return { kind: 'draw', ...extra };
  if (v.kind === 'loss') return { kind: 'loss', ...extra };
  if (v.kind !== 'win' || !Array.isArray(v.winners) || v.winners.length > seats || !v.winners.every((w) => int(w, 0, seats - 1))) return null;
  return { kind: 'win', winners: [...new Set(v.winners as number[])], ...extra };
}

/** Prüft eine Partie; `null`, wenn etwas nicht stimmt oder sie abgelaufen ist. */
export function sanitizeVrGame(value: unknown, now: number): VrGame | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== 'object') return null;
  if (typeof v.gameId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(v.gameId) || typeof v.sessionId !== 'string') return null;
  const parts = /^([^/]{1,16})\/(\d{1,6})$/u.exec(v.sessionId);
  if (!parts || parseRoomCode(parts[1]!) !== parts[1]) return null;
  if (!int(v.endedAt, now - VR_GAMES_TTL_MS, now + CLOCK_SKEW_MS) || !int(v.durationMs, 0, MAX_DURATION_MS)) return null;
  if (!Array.isArray(v.seats) || v.seats.length < 1 || v.seats.length > MAX_SEATS) return null;
  const seats = v.seats.map(sanitizeSeat);
  if (seats.some((s) => !s)) return null;
  if (!int(v.seat, 0, seats.length - 1) || seats[v.seat]!.kind !== 'human') return null;
  const result = sanitizeResult(v.result, seats.length);
  if (!result) return null;
  return {
    sessionId: v.sessionId,
    gameId: v.gameId,
    endedAt: v.endedAt,
    durationMs: v.durationMs,
    seat: v.seat,
    seats: seats as VrGameSeat[],
    result,
    ...(v.resigned === true ? { resigned: true as const } : {}),
    ...(v.tournament === true ? { tournament: true as const } : {}),
    ...(int(v.roundsDone, 0, 1000) ? { roundsDone: v.roundsDone } : {}),
  };
}

/** Liste prüfen: ungültige und abgelaufene Einträge fallen weg, je Sitzung einer, höchstens die neuesten `VR_GAMES_MAX`. */
export function sanitizeVrGames(value: unknown, now: number): VrGame[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value.slice(0, 4 * VR_GAMES_MAX) : [])
    .flatMap((entry) => sanitizeVrGame(entry, now) ?? [])
    .sort((a, b) => b.endedAt - a.endedAt)
    .filter((g) => (seen.has(g.sessionId) ? false : (seen.add(g.sessionId), true)))
    .slice(0, VR_GAMES_MAX);
}

export function sanitizeVrGamesPayload(value: unknown, now: number): VrGamesPayload | null {
  const v = value as Record<string, unknown> | null;
  const link = v && v.kind === 'vr-games' && v.v === 1 ? parseVrLink(v.link) : null;
  return link ? { kind: 'vr-games', v: 1, link, games: sanitizeVrGames(v!.games, now) } : null;
}
