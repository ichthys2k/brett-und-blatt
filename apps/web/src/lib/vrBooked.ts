/*
 * Aus der VR-Brille übernommene Partien, je Pass (reist als Pass-Block `vr-partien`): verhindert doppeltes Buchen, auch auf
 * einem anderen Gerät. Nur Sitzungskennung und Zeitpunkt; beim Zusammenführen werden beide Listen vereint.
 */

export const VR_BOOKED_KEY = 'brett-und-blatt:vr-uebernommen';
/** Viel mehr, als die Brille in sieben Tagen halten kann. */
export const VR_BOOKED_MAX = 500;

export interface VrBooked {
  id: string;
  at: number;
}

export function sanitizeVrBooked(value: unknown): VrBooked[] {
  return mergeVrBooked(
    (Array.isArray(value) ? value : []).flatMap((entry) => {
      const { id, at } = (entry ?? {}) as Record<string, unknown>;
      return typeof id === 'string' && id.length > 0 && id.length <= 40 && typeof at === 'number' && Number.isFinite(at) && at > 0 ? [{ id, at: Math.floor(at) }] : [];
    }),
    [],
  );
}

/** Vereinigung je Kennung (früheste Zeit), die neuesten `VR_BOOKED_MAX`; feste Reihenfolge. */
export function mergeVrBooked(a: readonly VrBooked[], b: readonly VrBooked[]): VrBooked[] {
  const byId = new Map<string, number>();
  for (const { id, at } of [...a, ...b]) byId.set(id, Math.min(at, byId.get(id) ?? at));
  return [...byId]
    .map(([id, at]) => ({ id, at }))
    .sort((x, y) => y.at - x.at || (x.id < y.id ? -1 : 1))
    .slice(0, VR_BOOKED_MAX);
}

export function loadVrBooked(): VrBooked[] {
  try {
    return sanitizeVrBooked(JSON.parse(window.localStorage.getItem(VR_BOOKED_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function saveVrBooked(list: readonly VrBooked[]): void {
  try {
    window.localStorage.setItem(VR_BOOKED_KEY, JSON.stringify(list));
  } catch {
    // Speicher gesperrt.
  }
}

export const isVrBooked = (sessionId: string): boolean => loadVrBooked().some((e) => e.id === sessionId);
