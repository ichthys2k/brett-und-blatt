/*
 * Schalter der Leitung (#856): Hat die Leitung einer Klasse Brezelbach abgeschaltet, ruht es für alle Mitglieder. Das Gerät merkt
 * sich je Klassencode, was der Server zuletzt gemeldet hat (`ClassView.brezelbach`); gilt nur für die Klassen des aktiven Passes.
 *
 * Bewusst ohne Importe: Der Rekorder und die Gutschrift (`brezelbachReward.ts`) brauchen den Schalter, dürfen aber nicht die
 * schweren Module von `classes.ts` (Netz, Klänge) nachladen (Importkreis, Tests).
 */

export const CLASSES_KEY = 'brett-und-blatt:klassen';
const FLAGS_KEY = 'brett-und-blatt:klassen-schalter';
const flagListeners = new Set<() => void>();

function loadFlags(): Record<string, boolean> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(FLAGS_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'boolean').slice(0, 100)) as Record<string, boolean>;
  } catch {
    return {};
  }
}

/** Codes der gemerkten (nicht gelöschten) Klassen des aktiven Passes. */
function classCodes(): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(CLASSES_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((c): c is { code: string } => typeof c?.code === 'string' && !c.removed).map((c) => c.code).slice(0, 20) : [];
  } catch {
    return [];
  }
}

/** Merkt, ob eine Klasse Brezelbach erlaubt; meldet Änderungen an die Oberfläche. */
export function setClassBrezelbach(code: string, allowed: boolean): void {
  const flags = loadFlags();
  if (flags[code] === allowed) return;
  try {
    window.localStorage.setItem(FLAGS_KEY, JSON.stringify({ ...flags, [code]: allowed }));
  } catch {
    // ohne Speicher gilt der Schalter nicht
  }
  for (const listener of flagListeners) listener();
}

/** Darf dieser Pass Brezelbach spielen? Nein, sobald eine seiner Klassen es abgeschaltet hat. */
export function brezelbachAllowed(): boolean {
  const flags = loadFlags();
  return !classCodes().some((code) => flags[code] === false);
}

/** Für die Oberfläche: Meldung bei geänderten Schaltern oder Klassen. */
export function onClassFlags(listener: () => void): () => void {
  flagListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === FLAGS_KEY || event.key === CLASSES_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    flagListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
