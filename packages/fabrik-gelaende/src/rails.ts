/*
 * Die eigene Bahn (#2577, D7): eine abgesteckte Strecke samt der Linie, die ihren Zug stellt. Allein steht die Liste auf dem
 * Gerät (`apps/web/src/console/bahn/`), in der Gruppe im gemeinsamen Stand (`works.rails`).
 */
import { validTrack, type Track } from '@brett-und-blatt/bahn';
import type { StoreRef } from './works';

export interface Rail {
  track: Track;
  from: StoreRef;
  to: StoreRef;
  /** Linie des Kerns, die den Zug stellt. */
  line: { area: number; id: number };
}

export const MAX_RAILS = 4;
/** So viele Punkte passen in der Gruppe in einen Zug (`room.ts` nimmt kurze Nachrichten). */
export const MAX_SHARED_POINTS = 40;

export const isStoreRef = (v: unknown): v is StoreRef => {
  const r = v as StoreRef | null;
  return !!r && Number.isInteger(r.area) && r.area >= 0 && Number.isInteger(r.id) && r.id >= 1;
};

export const isRailTrack = (v: unknown): v is Track => validTrack(v) && v.kind === 'rail';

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
