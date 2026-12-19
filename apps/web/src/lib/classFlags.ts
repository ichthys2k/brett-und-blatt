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
const SHOP_KEY = 'brett-und-blatt:klassen-figurenladen';
const SUBTRACTION_KEY = 'brett-und-blatt:klassen-subtraktion';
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

/** Merkt, ob eine Klasse den Figuren-Laden erlaubt (#1603). */
export function setClassShop(code: string, allowed: boolean): void {
  const flags = loadFlags(SHOP_KEY);
  if (flags[code] === allowed) return;
  try {
    window.localStorage.setItem(SHOP_KEY, JSON.stringify({ ...flags, [code]: allowed }));
  } catch {
    // ohne Speicher gilt der Schalter nicht
  }
  for (const listener of flagListeners) listener();
}

/** Merkt das Subtraktionsverfahren, das die Leitung einer Klasse vorgibt (#1839); `null`: keine Vorgabe. Ob es gilt, entscheidet `syncClassToolDefault` in `classes.ts`. */
export function setClassSubtraction(code: string, method: string | null): void {
  const rules = classSubtractionRules();
  if ((rules[code] ?? null) === method) return;
  if (method) rules[code] = method;
  else delete rules[code];
  try {
    window.localStorage.setItem(SUBTRACTION_KEY, JSON.stringify(rules));
  } catch {
    // ohne Speicher gilt die Vorgabe nur bis zum Neuladen
  }
  for (const listener of flagListeners) listener();
}

/** Die zuletzt gemeldeten Vorgaben je Klassencode (Verfahren als Text, nicht geprüft). */
export function classSubtractionRules(): Record<string, string> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(SUBTRACTION_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string').slice(0, 100)) as Record<string, string>;
  } catch {
    return {};
  }
}

/** Codes der gemerkten (nicht gelöschten) Klassen des aktiven Passes, für die Auswahl der Vorgabe. */
export const activeClassCodes = (): string[] => classCodes();

/** Darf der Figuren-Laden benutzt werden? Nein, sobald eine Klasse des Passes ihn abgeschaltet hat. */
export function shopAllowed(): boolean {
  const flags = loadFlags(SHOP_KEY);
  return !classCodes().some((code) => flags[code] === false);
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
    if (event.key === null || event.key === FLAGS_KEY || event.key === SEASONS_KEY || event.key === STORY_KEY || event.key === SHOP_KEY || event.key === SUBTRACTION_KEY || event.key === CLASSES_KEY) listener();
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

// ---------------------------------------------------------------- Klassen-Maibaum (#987)

const SIGN_KEY = 'brett-und-blatt:klassen-maibaum-schild';
const TREE_KEY = 'brett-und-blatt:klassen-maibaum';
const signListeners = new Set<() => void>();

/** Bitmaske der sechs Zunftschilder (Bit 0 bis 5). */
const SIGN_MASK = 0b111111;

function loadMasks(key: string): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && Number.isInteger(v) && v > 0).map(([k, v]) => [k, (v as number) & SIGN_MASK]).slice(0, 100)) as Record<string, number>;
  } catch {
    return {};
  }
}

function saveMasks(key: string, masks: Record<string, number>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(masks));
  } catch {
    // ohne Speicher geht ein Schild verloren, wenn die Seite neu lädt
  }
}

/** Merkt das Zunftschild (0 bis 5) einer Maifest-Partie für alle Klassen des aktiven Passes; `classes.ts` sendet es. */
export function addClassMaibaumSign(guildIndex: number): void {
  if (!Number.isInteger(guildIndex) || guildIndex < 0 || guildIndex > 5) return;
  const codes = classCodes();
  if (codes.length === 0) return;
  const pending = loadMasks(SIGN_KEY);
  for (const code of codes) pending[code] = (pending[code] ?? 0) | (1 << guildIndex);
  saveMasks(SIGN_KEY, pending);
  for (const listener of signListeners) listener();
}

/** Noch nicht gesendete Schilder je Klassencode (Bitmaske). */
export const pendingMaibaumSigns = (): Record<string, number> => loadMasks(SIGN_KEY);

/** Zieht ein gesendetes (oder verworfenes) Schild ab. */
export function settleMaibaumSign(code: string, guildIndex: number): void {
  const pending = loadMasks(SIGN_KEY);
  const rest = (pending[code] ?? 0) & ~(1 << guildIndex) & SIGN_MASK;
  if (rest > 0) pending[code] = rest;
  else delete pending[code];
  saveMasks(SIGN_KEY, pending);
}

/** Meldet, wenn neue Schilder zu senden sind (`classes.ts` hängt sich hier ein). */
export function onClassMaibaumSign(listener: () => void): () => void {
  signListeners.add(listener);
  return () => signListeners.delete(listener);
}

export interface ClassMaibaumHanger {
  guild: number;
  name: string;
  avatar: string;
}

export interface ClassMaibaumTree {
  code: string;
  year: number;
  mask: number;
  /** Wer welches Schild angehängt hat; kommt vom Server und gilt nur innerhalb der Klasse. */
  hangers: ClassMaibaumHanger[];
}

function loadTrees(): Record<string, Omit<ClassMaibaumTree, 'code'>> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(TREE_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, Omit<ClassMaibaumTree, 'code'>> = {};
    for (const [code, value] of Object.entries(raw).slice(0, 100)) {
      const v = value as { year?: unknown; mask?: unknown; hangers?: unknown };
      if (typeof v?.year !== 'number' || typeof v.mask !== 'number' || !Number.isInteger(v.mask) || (v.mask & SIGN_MASK) === 0) continue;
      const hangers = Array.isArray(v.hangers)
        ? v.hangers.flatMap((h: { guild?: unknown; name?: unknown; avatar?: unknown }) =>
            typeof h?.guild === 'number' && h.guild >= 0 && h.guild < 6 && typeof h.name === 'string' ? [{ guild: h.guild, name: h.name.slice(0, 60), avatar: typeof h.avatar === 'string' ? h.avatar.slice(0, 16) : '' }] : [])
        : [];
      out[code] = { year: v.year, mask: v.mask & SIGN_MASK, hangers };
    }
    return out;
  } catch {
    return {};
  }
}

/** Merkt den Klassen-Maibaum, wie ihn der Server zuletzt gemeldet hat (`ClassView.maibaum`); `null` löscht ihn. */
export function setClassMaibaum(code: string, tree: { year: number; mask: number; hangers?: ClassMaibaumHanger[] } | null): void {
  const trees = loadTrees();
  const mask = tree ? tree.mask & SIGN_MASK : 0;
  const next = tree && mask > 0 ? { year: tree.year, mask, hangers: tree.hangers ?? [] } : null;
  if (JSON.stringify(trees[code] ?? null) === JSON.stringify(next)) return;
  if (next) trees[code] = next;
  else delete trees[code];
  try {
    window.localStorage.setItem(TREE_KEY, JSON.stringify(trees));
  } catch {
    // ohne Speicher gilt der Stand nur bis zum Neuladen
  }
  for (const listener of flagListeners) listener();
}

/** Die Klassen-Maibäume des aktiven Passes (nur Klassen mit mindestens einem Schild). */
export function classMaibaumTrees(): ClassMaibaumTree[] {
  const trees = loadTrees();
  return classCodes().flatMap((code) => (trees[code] ? [{ code, ...trees[code]! }] : []));
}
