/*
 * Aufräumen nach dem Ausschalten (docs/betreiber.md, „Daten ausgeschalteter Funktionen löschen“): Schaltet der Betreiber eine
 * freigabepflichtige Funktion aus, bleibt liegen, was sie gespeichert hat. Hier steht, was zu welchem Schalter gehört, und nur das wird
 * gezählt oder gelöscht. Den Betreiber-Schlüssel prüft die Route; ist der Schalter an (auch über die Testliste), geschieht nichts.
 * Bauten der Kinder (`welten-speichern`, `stadtbau`, `stadtwelt`, `freundeswelt`, `welten-teilen`) löscht das Werkzeug bewusst nicht. Ohne Durable Object testbar.
 */
import { clearSeen, isFeature, type ClassState, type Feature, type MailboxState, type PublicRankState, type RankBoardState } from '@brett-und-blatt/online';

/** Der Teil von `DurableObjectStorage`, den das Aufräumen braucht (eigene Beschreibung: Die Tests kennen die Cloudflare-Typen nicht). */
export interface CleanupStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(keys: string[]): Promise<unknown>;
  list<T>(options: { prefix: string; startAfter?: string; limit?: number }): Promise<Map<string, T>>;
}

/** Schalter, deren Daten in den Klassen liegen. */
export const CLASS_CLEANUPS = ['auswertung', 'ki-schueler', 'mitleitung', 'speedrun-liste', 'tafelrunde-rangliste', 'stillarbeit-klassentiere', 'blatt-abgabe'] as const satisfies readonly Feature[];
/** Schalter, deren Daten an einer festen Stelle für alle liegen. */
export const SHARED_CLEANUPS = ['briefkasten-pass', 'tafelrunde-rangliste-offen', 'push-hinweise', 'freunde-mitteilung'] as const satisfies readonly Feature[];
export type ClassCleanup = (typeof CLASS_CLEANUPS)[number];
export type SharedCleanup = (typeof SHARED_CLEANUPS)[number];
export type Cleanup = ClassCleanup | SharedCleanup;

const NOTHING_STORED = 'Diese Funktion speichert beim Server nichts auf Dauer.';
const BUILDINGS = 'Hier liegen Bauten der Kinder. Das Werkzeug löscht sie nicht.';
/** Warum es zu einem Schalter kein Aufräumen gibt; jeder Schalter steht entweder oben oder hier (Test). */
export const NO_CLEANUP: Record<Exclude<Feature, Cleanup>, string> = {
  'welten-speichern': BUILDINGS,
  stadtbau: BUILDINGS,
  stadtwelt: BUILDINGS,
  freundeswelt: BUILDINGS,
  'stadt-anlieferung': 'Die Kennung an einer Baustelle verschwindet mit dem Fertigwerden, dem Abbrechen oder dem Beutel; Baustellen sind Bauten der Kinder.',
  'stadt-gleisplan': 'Die Kennung an einer Planung verschwindet mit dem Bauen, dem Verwerfen oder dem Beutel; Planungen sind Bauten der Kinder.',
  abbauberge: 'Die Konten enthalten nur Mengen ohne Namen und verfallen 90 Tage nach dem letzten Stich von selbst.',
  'welten-teilen': BUILDINGS,
  schulzuordnung: 'Die Zuordnung steht bei Klasse und Schule zugleich; sie wird in der App gelöst, damit beide Seiten zusammenpassen.',
  bibliothek: 'Eingereichte Pakete verwaltet der Betreiber einzeln in der Bibliothek.',
  'ki-lehrkraefte': NOTHING_STORED,
  fotos: NOTHING_STORED,
  'welten-tausch': NOTHING_STORED,
  weltsprache: NOTHING_STORED,
  'klassenstadt-sprache': NOTHING_STORED,
  'klassenstadt-freitext': NOTHING_STORED,
  'stillarbeit-mikrofon': NOTHING_STORED,
  'grosser-preis-freitext': NOTHING_STORED,
};

const includes = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);
export const isClassCleanup = (value: string): value is ClassCleanup => includes(CLASS_CLEANUPS, value);
export const isSharedCleanup = (value: string): value is SharedCleanup => includes(SHARED_CLEANUPS, value);

/** So viele Klassen nimmt ein Aufruf höchstens an. */
export const CLEANUP_MAX_CLASSES = 50;

export interface CleanupOrder {
  /** Klassen nach der Kennung ihres Speichers (aus der Liste von Cloudflare) … */
  ids: string[];
  /** … oder eine einzelne Klasse nach ihrem Code. */
  code: string | null;
  /** `null`: nur zählen. Sonst löschen, wenn genau so viele Einträge gefunden werden. */
  expected: number | null;
}

/** Die Bestätigung nennt Schalter und gezählte Einträge, z. B. `auswertung 12`. */
export const cleanupConfirmation = (feature: string, count: number): string => `${feature} ${count}`;

/** Prüft einen Auftrag. Ohne `loeschen: true` ist es immer ein Probelauf. */
export function cleanupOrder(feature: string, body: Record<string, unknown>): (CleanupOrder & { feature: Cleanup }) | { error: string; hinweis?: string } {
  if (!isFeature(feature)) return { error: 'schalter' };
  if (!isClassCleanup(feature) && !isSharedCleanup(feature)) return { error: 'ohne-daten', hinweis: NO_CLEANUP[feature as Exclude<Feature, Cleanup>] };
  const ids = body.klassen === undefined ? [] : body.klassen;
  if (!Array.isArray(ids) || ids.length > CLEANUP_MAX_CLASSES || !ids.every((id) => typeof id === 'string' && /^[0-9a-f]{64}$/.test(id)) || new Set(ids).size !== ids.length) return { error: 'klassen' };
  if (body.klasse !== undefined && typeof body.klasse !== 'string') return { error: 'klasse' };
  const code = (body.klasse as string | undefined) ?? null;
  if (isClassCleanup(feature) ? ids.length > 0 === (code !== null) : ids.length > 0 || code !== null) return { error: 'ziel' };
  if (body.loeschen !== undefined && typeof body.loeschen !== 'boolean') return { error: 'loeschen' };
  let expected: number | null = null;
  if (body.loeschen === true) {
    const match = typeof body.bestaetigt === 'string' ? /^([a-z-]+) (\d{1,9})$/.exec(body.bestaetigt.trim()) : null;
    if (!match || match[1] !== feature) return { error: 'bestaetigt' };
    expected = Number(match[2]);
  }
  return { feature, ids: ids as string[], code, expected };
}

/** Durable Objects löschen höchstens 128 Schlüssel je Aufruf. */
async function drop(storage: CleanupStorage, keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 128) await storage.delete(keys.slice(i, i + 128));
}

/** Geht alle Einträge mit diesem Anfang in Häppchen durch, damit auch große Speicher in den Arbeitsspeicher passen. */
async function each<T>(storage: CleanupStorage, prefix: string, visit: (key: string, value: T) => Promise<void> | void): Promise<void> {
  const limit = 200;
  for (let startAfter: string | undefined; ; ) {
    const page = await storage.list<T>({ prefix, limit, ...(startAfter ? { startAfter } : {}) });
    for (const [key, value] of page) {
      await visit(key, value);
      startAfter = key;
    }
    if (page.size < limit) return;
  }
}

/** Zählt (und löscht mit `apply`) in einer Klasse, was zu diesem Schalter gehört. Mitglieder, Rollen und alles Übrige bleiben. */
export async function cleanupClass(feature: ClassCleanup, storage: CleanupStorage, apply: boolean): Promise<number> {
  const state = await storage.get<ClassState>('class');
  if (!state) return 0;
  const keys: string[] = [];
  let count = 0;
  const collect = (prefix: string, size: (value: unknown) => number = () => 1) =>
    each<unknown>(storage, prefix, (key, value) => {
      keys.push(key);
      count += size(value);
    });
  /** Streicht ein Feld aus dem Klassenstand und zählt es, wenn es gesetzt war. */
  const strip = <T extends object>(from: T, field: keyof T, size = 1) => {
    if (from[field] === undefined) return;
    if (from[field]) count += size;
    delete from[field];
  };

  switch (feature) {
    case 'auswertung':
      await collect('progress:');
      await collect('due:');
      for (const member of Object.values(state.members)) strip(member, 'progressAt');
      strip(state, 'learning');
      strip(state, 'dueCards');
      break;
    case 'ki-schueler':
      strip(state, 'aiPerWeek');
      break;
    case 'mitleitung':
      // Nur die geteilten Ausweise; wer Mitleitung ist, bleibt es (Rolle entziehen kann die Klassenleitung).
      if ((await storage.get('passes')) !== undefined) {
        keys.push('passes');
        count += 1;
      }
      strip(state, 'passes');
      delete state.passesStale;
      break;
    case 'speedrun-liste':
      await collect('run:', (value) => Object.keys((value ?? {}) as object).length);
      await collect('runstart:');
      break;
    case 'tafelrunde-rangliste': {
      const board = await storage.get<RankBoardState>('rank');
      if (board) {
        keys.push('rank');
        count += Object.keys(board.entries).length;
      }
      break;
    }
    case 'stillarbeit-klassentiere':
      count += Object.values(state.members).filter((m) => m.pet !== undefined || m.seenAt !== undefined).length;
      clearSeen(state);
      break;
    case 'blatt-abgabe':
      await collect('abgabe:');
      strip(state, 'sheets', state.sheets?.length ?? 0);
      break;
  }
  if (apply) {
    await drop(storage, keys);
    await storage.put('class', state);
  }
  return count;
}

/** Felder des Briefkastens, die `briefkasten-pass` anlegt; Gutscheine und Verbindung gehören nicht dazu und bleiben. */
const MAILBOX_FIELDS = ['avatar', 'figure', 'village', 'notes', 'quests', 'confirmed', 'settings', 'stand'] as const satisfies readonly (keyof MailboxState)[];

/** Zählt (und löscht mit `apply`) die Passangaben in allen Briefkästen. */
export async function cleanupMailboxes(storage: CleanupStorage, apply: boolean): Promise<number> {
  let count = 0;
  await each<MailboxState>(storage, 'box:', async (key, box) => {
    const found = MAILBOX_FIELDS.filter((field) => box[field] !== undefined);
    if (found.length === 0) return;
    count += found.length;
    if (!apply) return;
    const next = { ...box };
    for (const field of found) delete next[field];
    await storage.put(key, next);
  });
  return count;
}

export async function cleanupRings(storage: CleanupStorage, apply: boolean): Promise<number> {
  const keys: string[] = [];
  await each(storage, 'klingel:', (key) => void keys.push(key));
  if (apply) await drop(storage, keys);
  return keys.length;
}

export async function cleanupPublicRank(storage: CleanupStorage, apply: boolean): Promise<number> {
  const count = Object.keys((await storage.get<PublicRankState>('rang:tafelrunde'))?.entries ?? {}).length;
  if (apply) await storage.delete(['rang:tafelrunde']);
  return count;
}

/** Ergebnis je Speicher: Zahl der Einträge, `an` (Schalter für diese Klasse an, nichts angefasst) oder `fehlt` (keine Klasse). */
export type CleanupResult = number | 'an' | 'fehlt';
export interface CleanupTarget {
  cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult>;
}

const sum = (results: readonly CleanupResult[]): number => results.reduce<number>((total, r) => (typeof r === 'number' ? total + r : total), 0);

/** Zählt zuerst alles; gelöscht wird nur, wenn die Zahl noch die bestätigte ist. */
export async function runCleanup(feature: Cleanup, targets: readonly CleanupTarget[], expected: number | null): Promise<{ status: number; body: Record<string, unknown> }> {
  const seen = await Promise.all(targets.map((target) => target.cleanup(feature, false)));
  const found = sum(seen);
  const base = {
    schalter: feature,
    eintraege: found,
    speicher: seen.filter((r) => typeof r === 'number' && r > 0).length,
    ausgelassen: seen.filter((r) => r === 'an').length,
    fehlt: seen.filter((r) => r === 'fehlt').length,
  };
  if (expected === null) return { status: 200, body: { ...base, probelauf: true } };
  if (found !== expected) return { status: 409, body: { ...base, error: 'geaendert', hinweis: 'Seit dem Probelauf hat sich die Zahl geändert. Es wurde nichts gelöscht.' } };
  const done = await Promise.allSettled(targets.map((target) => target.cleanup(feature, true)));
  const failed = done.filter((r) => r.status === 'rejected').length;
  const deleted = sum(done.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
  return { status: failed ? 502 : 200, body: { ...base, ok: failed === 0, geloescht: deleted, fehlgeschlagen: failed } };
}
