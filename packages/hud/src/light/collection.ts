import type { HudIcon } from './items';

/*
 * Sammelbuch `CollectionBook` (Vorhaben #1964, G5 #1970), leichter Teil: Daten, Zählung, Vorlesetexte und die lokale Ablage
 * der gefundenen Dinge. Ohne React und DOM (Leitplanke 10). Ein Sammelbuch zeigt, was man in einer Welt schon gefunden,
 * gebastelt, gebaut oder gesehen hat – und was es sonst noch gibt. Es liest keinen Weltzustand: Die Welt baut
 * `CollectionData` aus Daten, die sie ohnehin hat (Funde im Beutelstand, Katalog der Bauwerke) und aus der kleinen Merkliste
 * unten. Nichts wird gezählt, um andere zu überholen: keine Rangfolge, keine Prozentpreise, nichts verfällt.
 */

export interface CollectionEntry {
  id: string;
  name: string;
  found: boolean;
  /** Wie oft schon (z. B. gesammelt); nur Anzeige, nie ein Ziel. */
  count?: number;
  icon?: HudIcon | null;
  /** Kurzer Satz dazu („Wächst am Rand des Waldes“). */
  text?: string;
}

export interface CollectionSection {
  id: string;
  /** Überschrift („Funde“, „Tiere“, „Bauwerke“). */
  title: string;
  /** Wort für einen Eintrag im Vorleser-Satz („Funde“, „Tiere“); Standard die Überschrift. */
  noun?: string;
  entries: readonly CollectionEntry[];
}

export interface CollectionData {
  /** Titel des Fensters. */
  title: string;
  sections: readonly CollectionSection[];
}

export interface CollectionCount {
  found: number;
  total: number;
}

export function collectionCount(section: Pick<CollectionSection, 'entries'>): CollectionCount {
  return { found: section.entries.filter((e) => e.found).length, total: section.entries.length };
}

export function collectionTotals(data: Pick<CollectionData, 'sections'>): CollectionCount {
  let found = 0;
  let total = 0;
  for (const s of data.sections) {
    const c = collectionCount(s);
    found += c.found;
    total += c.total;
  }
  return { found, total };
}

/** „Holz: gefunden, 12-mal“ bzw. „Sand: noch nicht gefunden“ – der Zustand steht immer im Wort, nie nur in Farbe. */
export function collectionEntryLabel(entry: CollectionEntry): string {
  if (!entry.found) return `${entry.name}: noch nicht gefunden`;
  return entry.count && entry.count > 1 ? `${entry.name}: gefunden, ${entry.count}-mal` : `${entry.name}: gefunden`;
}

/** „Funde: 5 von 23. Tiere: 2 von 10.“ */
export function collectionSpeech(data: Pick<CollectionData, 'sections'>): string {
  return data.sections
    .filter((s) => s.entries.length > 0)
    .map((s) => {
      const c = collectionCount(s);
      return `${s.noun ?? s.title}: ${c.found} von ${c.total}`;
    })
    .join('. ')
    .concat('.');
}

/** Merkliste je Welt und Abschnitt auf diesem Gerät (nur Kennungen, nie ein Name oder eine Zeit). */
export const COLLECTION_KEY = 'brett-und-blatt:sammelbuch';
export type CollectionBook = Record<string, Record<string, readonly string[]>>;

/** Höchstens so viele Welten, Abschnitte und Kennungen merkt sich die Ablage (schützt den Speicher vor Müll). */
export const COLLECTION_MAX_WORLDS = 16;
export const COLLECTION_MAX_SECTIONS = 8;
export const COLLECTION_MAX_IDS = 200;

const ID = /^[a-z0-9:_-]{1,60}$/i;

/** Liest die Ablage tolerant; Unbrauchbares fällt weg. */
export function parseCollectionBook(raw: string | null | undefined): CollectionBook {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: CollectionBook = {};
  for (const [world, sections] of Object.entries(value as Record<string, unknown>).slice(0, COLLECTION_MAX_WORLDS)) {
    if (!ID.test(world) || !sections || typeof sections !== 'object' || Array.isArray(sections)) continue;
    const clean: Record<string, readonly string[]> = {};
    for (const [section, ids] of Object.entries(sections as Record<string, unknown>).slice(0, COLLECTION_MAX_SECTIONS)) {
      if (!ID.test(section) || !Array.isArray(ids)) continue;
      clean[section] = [...new Set(ids.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, COLLECTION_MAX_IDS);
    }
    out[world] = clean;
  }
  return out;
}

/** Trägt Kennungen ein; `null`, wenn sich nichts ändert (dann muss nichts gespeichert werden). */
export function addCollected(book: CollectionBook, world: string, section: string, ids: readonly string[]): CollectionBook | null {
  const have = new Set(book[world]?.[section] ?? []);
  const fresh = ids.filter((id) => ID.test(id) && !have.has(id));
  if (fresh.length === 0 || !ID.test(world) || !ID.test(section)) return null;
  const next = [...have, ...fresh].slice(0, COLLECTION_MAX_IDS);
  return { ...book, [world]: { ...(book[world] ?? {}), [section]: next } };
}

export function collectedOf(book: CollectionBook, world: string, section: string): ReadonlySet<string> {
  return new Set(book[world]?.[section] ?? []);
}
