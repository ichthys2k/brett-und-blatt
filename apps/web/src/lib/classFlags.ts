/*
 * Schalter der Leitung (#856): Hat die Leitung einer Klasse Brezelbach abgeschaltet, ruht es für alle Mitglieder. Das Gerät merkt
 * sich je Klassencode, was der Server zuletzt gemeldet hat (`ClassView.brezelbach`); gilt nur für die Klassen des aktiven Passes.
 *
 * Bewusst ohne Importe: Der Rekorder und die Gutschrift (`brezelbachReward.ts`) brauchen den Schalter, dürfen aber nicht die
 * schweren Module von `classes.ts` (Netz, Klänge) nachladen (Importkreis, Tests).
 */

export const CLASSES_KEY = 'brett-und-blatt:klassen';
const FLAGS_KEY = 'brett-und-blatt:klassen-schalter';
const SEASONS_KEY = 'brett-und-blatt:klassen-jahreszeiten';
const STORY_KEY = 'brett-und-blatt:klassen-weihnachtsgeschichte';
const flagListeners = new Set<() => void>();

function loadFlags(key = FLAGS_KEY): Record<string, boolean> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(key) ?? '{}');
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

/** Merkt, ob eine Klasse die Jahreszeiten-Events erlaubt (#886). */
export function setClassSeasons(code: string, allowed: boolean): void {
  const flags = loadFlags(SEASONS_KEY);
  if (flags[code] === allowed) return;
  try {
    window.localStorage.setItem(SEASONS_KEY, JSON.stringify({ ...flags, [code]: allowed }));
  } catch {
    // ohne Speicher gilt der Schalter nicht
  }
  for (const listener of flagListeners) listener();
}

/** Merkt, ob eine Klasse die Weihnachtsgeschichte im Dorf erlaubt (#893). */
export function setClassStory(code: string, allowed: boolean): void {
  const flags = loadFlags(STORY_KEY);
  if (flags[code] === allowed) return;
  try {
    window.localStorage.setItem(STORY_KEY, JSON.stringify({ ...flags, [code]: allowed }));
  } catch {
    // ohne Speicher gilt der Schalter nicht
  }
  for (const listener of flagListeners) listener();
}

/** Darf die Weihnachtsgeschichte erzählt werden? Nein, sobald eine Klasse des Passes sie abgeschaltet hat. */
export function storyAllowed(): boolean {
  const flags = loadFlags(STORY_KEY);
  return !classCodes().some((code) => flags[code] === false);
}

/** Dürfen die Jahreszeiten-Events laufen? Nein, sobald eine Klasse des Passes sie abgeschaltet hat. */
export function seasonsAllowed(): boolean {
  const flags = loadFlags(SEASONS_KEY);
  return !classCodes().some((code) => flags[code] === false);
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
    if (event.key === null || event.key === FLAGS_KEY || event.key === SEASONS_KEY || event.key === STORY_KEY || event.key === CLASSES_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    flagListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

// ---------------------------------------------------------------- Beiträge zum Klassenziel (#857)

const GIVE_KEY = 'brett-und-blatt:klassen-beitrag';
/** Höchstens so viel merkt sich das Gerät je Klasse, wenn es gerade nichts senden kann (Sekunden). */
const GIVE_PENDING_MAX = 6 * 3600;
const giveListeners = new Set<() => void>();

function loadPending(): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(GIVE_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && Number.isInteger(v) && v > 0).slice(0, 100)) as Record<string, number>;
  } catch {
    return {};
  }
}

function savePending(pending: Record<string, number>): void {
  try {
    window.localStorage.setItem(GIVE_KEY, JSON.stringify(pending));
  } catch {
    // ohne Speicher geht ein Beitrag verloren, wenn die Seite neu lädt
  }
}

/** Merkt Backzeit (Sekunden), die dem Klassenziel aller Klassen des aktiven Passes zugutekommt; `classes.ts` sendet sie. */
export function addClassContribution(seconds: number): void {
  const whole = Math.floor(seconds);
  if (!Number.isFinite(whole) || whole < 1) return;
  const codes = classCodes();
  if (codes.length === 0) return;
  const pending = loadPending();
  for (const code of codes) pending[code] = Math.min(GIVE_PENDING_MAX, (pending[code] ?? 0) + whole);
  savePending(pending);
  for (const listener of giveListeners) listener();
}

/** Noch nicht gesendete Beiträge je Klassencode. */
export const pendingContributions = (): Record<string, number> => loadPending();

/** Zieht einen gesendeten (oder verworfenen) Beitrag ab. */
export function settleContribution(code: string, seconds: number): void {
  const pending = loadPending();
  const rest = (pending[code] ?? 0) - seconds;
  if (rest > 0) pending[code] = rest;
  else delete pending[code];
  savePending(pending);
}

/** Meldet, wenn neue Beiträge zu senden sind (`classes.ts` hängt sich hier ein). */
export function onClassContribution(listener: () => void): () => void {
  giveListeners.add(listener);
  return () => giveListeners.delete(listener);
}
