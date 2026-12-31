/*
 * Die eigene Bahn (#2577, D7): eine abgesteckte Strecke samt der Linie, die ihren Zug stellt. Allein steht die Liste auf dem
 * Gerät (`apps/web/src/console/bahn/`), in der Gruppe im gemeinsamen Stand (`works.rails`).
 */
import { alignment, travelTicks, validTrack, type Track } from '@brett-und-blatt/bahn';
import type { Waren } from './fuhren';
import type { StoreRef } from './works';

export interface Rail {
  track: Track;
  from: StoreRef;
  to: StoreRef;
  /** Linie des Kerns, die den Zug stellt. */
  line: { area: number; id: number };
  /** Was für dieses Gleis wirklich geliefert und verbaut wurde. Fehlt, wenn es nichts gekostet hat. */
  delivered?: Waren;
}

/** Lager am Ende einer Planung. Sie bleibt auf dem Gerät, darum über die Kennung des Platzes und nicht über seine Nummer. */
export interface PlanEnd {
  site: number;
  id: number;
}

/** Eine gespeicherte Strecke, die noch nicht gebaut ist: ohne Linie und ohne Erdbau. */
export interface RailPlan {
  track: Track;
  from: PlanEnd;
  to: PlanEnd;
}

export const MAX_RAILS = 4;
export const MAX_PLANS = 4;
/** So nah (Meter) an der Mitte eines Lagers beginnt oder endet ein Gleis. */
export const DOCK = 14;
/** So viele Punkte passen in der Gruppe in einen Zug (`room.ts` nimmt kurze Nachrichten). */
export const MAX_SHARED_POINTS = 40;

export const isStoreRef = (v: unknown): v is StoreRef => {
  const r = v as StoreRef | null;
  return !!r && Number.isInteger(r.area) && r.area >= 0 && Number.isInteger(r.id) && r.id >= 1;
};

export const isRailTrack = (v: unknown): v is Track => validTrack(v) && v.kind === 'rail';

/**
 * Fahrzeit des Zugs allein aus der Strecke, `null` = sie ergibt keinen Verlauf. Das Gelände zählt nicht mit: Ein Gleis hat seine Höhen
 * selbst. Darum kommt überall dieselbe Zahl heraus wie beim Abstecken.
 */
export function railTravel(track: Track): { there: number; back: number } | null {
  const line = alignment(track);
  return line.ok ? travelTicks(line.value, 'rail', 'train') : null;
}

/** Beginnt und endet die Strecke an diesen Stellen (Mitte der Lager, Meter)? Ein Zentimeter Luft fürs Runden der Punkte. */
export function docksAt({ points }: Track, from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const near = (p: Track['points'][number] | undefined, at: { x: number; z: number }): boolean =>
    p !== undefined && (p.x - at.x * 100) ** 2 + (p.z - at.z * 100) ** 2 <= (DOCK * 100 + 1) ** 2;
  return near(points[0], from) && near(points.at(-1), to);
}

/** Die Bahnen, wenn der Platz mit der Nummer `gone` wegfällt: die zu ihm sind weg, die Nummern der späteren rücken auf. */
export function railsWithout(rails: readonly Rail[], gone: number): Rail[] {
  const move = <T extends { area: number }>(at: T): T => (at.area > gone ? { ...at, area: at.area - 1 } : at);
  return rails
    .filter(({ from, to, line }) => [from, to, line].every(({ area }) => area !== gone))
    .map((rail) => ({ ...rail, from: move(rail.from), to: move(rail.to), line: move(rail.line) }));
}

/** Gespeicherte Bahnen; Unlesbares fällt weg. */
export function readRails(text: string | null | undefined): Rail[] {
  try {
    const list = JSON.parse(text ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return (list as Rail[]).filter((r) => r && isRailTrack(r.track) && isStoreRef(r.from) && isStoreRef(r.to) && isStoreRef(r.line)).slice(0, MAX_RAILS);
  } catch {
    return [];
  }
}

const isPlanEnd = (v: unknown): v is PlanEnd => {
  const end = v as PlanEnd | null;
  return !!end && Number.isInteger(end.site) && Number.isInteger(end.id) && end.id >= 1;
};

/** Gespeicherte Planungen; Unlesbares fällt weg. */
export function readRailPlans(text: string | null | undefined): RailPlan[] {
  try {
    const list = JSON.parse(text ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return (list as RailPlan[]).filter((p) => p && isRailTrack(p.track) && isPlanEnd(p.from) && isPlanEnd(p.to)).slice(0, MAX_PLANS);
  } catch {
    return [];
  }
}
