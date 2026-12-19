/*
 * Orte im Dorf merken und wiederfinden (D2 #1896), rein und ohne DOM-Pflicht.
 *
 * Rückkehr: Wer sich an einen Tisch setzt, verlässt die Seite des Dorfs. Die Bühne merkt sich vorher, wo man stand
 * (sessionStorage, nur dieser Tab, höchstens sechs Stunden); beim Wiedereintritt steht man an derselben Stelle.
 *
 * „Zurück an meinen Platz“ (Jugendschutz, Leitplanke 3): Die Knöpfe außerhalb der Bühne (`DorfPanel` der Web-App)
 * senden `requestBackToSpawn()`, die Bühne setzt die eigene Figur an den Startpunkt (Brunnen) zurück und
 * lässt damit jeden Tisch hinter sich.
 */

export const DORF_ORT_KEY = 'brett-und-blatt:dorf:ort';
export const DORF_ORT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
export const BACK_TO_SPAWN_EVENT = 'bub-dorf-zurueck';

export interface ReturnSpot {
  world: string;
  x: number;
  z: number;
  at: number;
}

type ReadStore = Pick<Storage, 'getItem'>;
type WriteStore = Pick<Storage, 'setItem'>;
type RemoveStore = Pick<Storage, 'removeItem'>;

function session(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function saveReturnSpot(world: string, x: number, z: number, now: number = Date.now(), storage: WriteStore | null = session()): void {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  try {
    storage?.setItem(DORF_ORT_KEY, JSON.stringify({ world, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, at: now } satisfies ReturnSpot));
  } catch {
    /* ohne Speicher steht man beim Wiederkommen am Brunnen */
  }
}

/** Gemerkter Ort dieser Welt oder `null` (nichts gemerkt, andere Welt, zu alt, kaputt). */
export function peekReturnSpot(world: string, now: number = Date.now(), storage: ReadStore | null = session()): readonly [number, number] | null {
  try {
    const raw = storage?.getItem(DORF_ORT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ReturnSpot>;
    if (v.world !== world || typeof v.x !== 'number' || typeof v.z !== 'number' || typeof v.at !== 'number') return null;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.z) || now - v.at > DORF_ORT_MAX_AGE_MS || now < v.at) return null;
    return [v.x, v.z];
  } catch {
    return null;
  }
}

export function clearReturnSpot(storage: RemoveStore | null = session()): void {
  try {
    storage?.removeItem(DORF_ORT_KEY);
  } catch {
    /* egal */
  }
}

/** Bittet die Bühne, die eigene Figur an den Startpunkt zu setzen. */
export function requestBackToSpawn(target: Pick<EventTarget, 'dispatchEvent'> | null = typeof window !== 'undefined' ? window : null): void {
  target?.dispatchEvent(new Event(BACK_TO_SPAWN_EVENT));
}

export function onBackToSpawn(handler: () => void, target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null = typeof window !== 'undefined' ? window : null): () => void {
  target?.addEventListener(BACK_TO_SPAWN_EVENT, handler);
  return () => target?.removeEventListener(BACK_TO_SPAWN_EVENT, handler);
}
