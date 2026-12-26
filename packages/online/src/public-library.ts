import { cleanName } from './names';

/*
 * Öffentliche Lernpakete-Bibliothek (#1144, Vorhaben #1051) – Logik ohne Anbieterbindung.
 *
 * Anders als Klassen- und Schulpakete liegen diese Pakete **unverschlüsselt**: Jede und jeder soll sie finden und holen. Deshalb gilt:
 * einreichen dürfen nur Lehrkräfte einer bestätigten Schule, jedes Paket unter CC BY-SA 4.0 und mit Zusicherung der Rechte, und
 * **sichtbar wird es erst nach der Freigabe durch den Betreiber** (Entscheidung Cornelius, 3.12.2026).
 */

export const PUBLIC_PACK_MAX_BYTES = 10 * 1024 * 1024;
export const PUBLIC_LIBRARY_MAX = 300;
/** So viele unentschiedene Einreichungen darf eine Schule gleichzeitig haben. */
export const PUBLIC_PENDING_PER_SCHOOL = 10;
/** Wird die Datei nicht innerhalb dieser Zeit hochgeladen, verfällt die Einreichung. */
export const PUBLIC_UPLOAD_MS = 60 * 60 * 1000;
/** So lange nach der Veröffentlichung stehen Name und Schule an einem Paket; danach bleiben nur Paket und Eigentums-Prüfwert. */
export const PUBLIC_AUTHOR_KEEP_MS = 365 * 24 * 60 * 60 * 1000;
export const PUBLIC_ANONYMOUS_AUTHOR = 'Ohne Namensangabe';
export const PUBLIC_LICENSE = 'CC BY-SA 4.0';
export const PUBLIC_KINDS = ['pair', 'choice', 'cloze', 'estimate', 'event', 'term', 'profile', 'poll'] as const;

export type PublicStatus = 'upload' | 'pending' | 'public' | 'rejected';

export interface PublicPack {
  id: string;
  name: string;
  subject: string;
  level: string;
  topic: string;
  /** Spitzname als Urheberangabe. */
  author: string;
  kinds: string[];
  cards: number;
  size: number;
  status: PublicStatus;
  /** Grund einer Ablehnung. */
  reason?: string;
  /** Prüfwert der Geräte-Kennung der einreichenden Person. */
  owner: string;
  school: string;
  at: number;
  decidedAt?: number;
}

export interface PublicLibraryState {
  packs: PublicPack[];
}

/** Was alle sehen. */
export type PublicListing = Pick<PublicPack, 'id' | 'name' | 'subject' | 'level' | 'topic' | 'author' | 'kinds' | 'cards' | 'size' | 'at'>;

export const emptyPublicLibrary = (): PublicLibraryState => ({ packs: [] });

const PACK_ID = /^[0-9a-f]{16}$/;
export const isPublicPackId = (id: string): boolean => PACK_ID.test(id);
const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Entfernt liegengebliebene Einreichungen ohne Datei. */
export function pruneUploads(state: PublicLibraryState, now: number): PublicPack[] {
  const gone = state.packs.filter((p) => p.status === 'upload' && now - p.at > PUBLIC_UPLOAD_MS);
  if (gone.length) state.packs = state.packs.filter((p) => !gone.includes(p));
  return gone;
}

const publishedNamed = (p: PublicPack): boolean => p.status === 'public' && (p.author !== PUBLIC_ANONYMOUS_AUTHOR || p.school !== '');
const nameExpiry = (p: PublicPack): number => (p.decidedAt ?? p.at) + PUBLIC_AUTHOR_KEEP_MS;

/**
 * Entfernt ein Jahr nach der Veröffentlichung Anzeigenamen und Schulcode; der Eigentums-Prüfwert bleibt, damit die Person das
 * Paket weiter zurückziehen kann. `true`, wenn sich etwas geändert hat.
 */
export function anonymizePublicPacks(state: PublicLibraryState, now: number): boolean {
  let changed = false;
  for (const pack of state.packs) {
    if (!publishedNamed(pack) || now < nameExpiry(pack)) continue;
    pack.author = PUBLIC_ANONYMOUS_AUTHOR;
    pack.school = '';
    changed = true;
  }
  return changed;
}

/** Wann die Bibliothek wieder etwas zu tun hat (Namen entfernen, liegengebliebene Einreichung), oder `null`. */
export function nextPublicLibraryWakeup(state: PublicLibraryState): number | null {
  const times = [...state.packs.filter(publishedNamed).map(nameExpiry), ...state.packs.filter((p) => p.status === 'upload').map((p) => p.at + PUBLIC_UPLOAD_MS + 1)];
  return times.length ? Math.min(...times) : null;
}

export interface PublicSubmission {
  name?: unknown;
  subject?: unknown;
  level?: unknown;
  topic?: unknown;
  author?: unknown;
  kinds?: unknown;
  cards?: unknown;
  /** Zusicherung: eigene Inhalte, CC BY-SA 4.0. */
  license?: unknown;
}

const text = (raw: unknown, max: number): string | null => (typeof raw === 'string' ? cleanName(raw, max) : null);

export function submitPublicPack(state: PublicLibraryState, input: PublicSubmission, who: { owner: string; school: string }, now: number): { id: string } | { error: string } {
  pruneUploads(state, now);
  if (input.license !== PUBLIC_LICENSE) return { error: `Bitte bestätige, dass du das Paket unter ${PUBLIC_LICENSE} teilen darfst.` };
  const name = text(input.name, 60);
  const subject = text(input.subject, 30);
  const level = text(input.level, 30);
  const topic = text(input.topic, 80);
  const author = text(input.author, 30);
  if (!name || !subject || !level || !topic || !author) return { error: 'Name, Fach, Klassenstufe, Thema und Spitzname sind Pflicht (ohne unpassende Wörter).' };
  const cards = typeof input.cards === 'number' && Number.isSafeInteger(input.cards) && input.cards > 0 && input.cards <= 5000 ? input.cards : null;
  if (!cards) return { error: 'Ein Paket braucht 1 bis 5000 Notizen.' };
  const kinds = Array.isArray(input.kinds) ? PUBLIC_KINDS.filter((k) => (input.kinds as unknown[]).includes(k)) : [];
  if (state.packs.filter((p) => p.school === who.school && (p.status === 'pending' || p.status === 'upload')).length >= PUBLIC_PENDING_PER_SCHOOL)
    return { error: 'Von eurer Schule warten schon viele Pakete auf die Prüfung. Bitte später noch einmal.' };
  // Abgelehnte machen Platz: je Person bleiben nur die fünf jüngsten stehen.
  const rejected = state.packs.filter((p) => p.owner === who.owner && p.status === 'rejected').sort((a, b) => b.at - a.at);
  state.packs = state.packs.filter((p) => !rejected.slice(5).includes(p));
  if (state.packs.filter((p) => p.status !== 'rejected').length >= PUBLIC_LIBRARY_MAX) return { error: 'Die Bibliothek ist voll.' };
  const id = newId();
  state.packs.push({ id, name, subject, level, topic, author, kinds, cards, size: 0, status: 'upload', owner: who.owner, school: who.school, at: now });
  return { id };
}

export const mayUploadPublic = (state: PublicLibraryState, id: string, owner: string): boolean => state.packs.some((p) => p.id === id && p.owner === owner && p.status === 'upload');

export function markUploaded(state: PublicLibraryState, id: string, owner: string, size: number, now: number): boolean {
  if (!mayUploadPublic(state, id, owner)) return false;
  Object.assign(state.packs.find((p) => p.id === id)!, { status: 'pending', size, at: now });
  return true;
}

/** Entscheidung des Betreibers. Eine abgelehnte Datei löscht der Server. */
export function decidePublicPack(state: PublicLibraryState, id: string, approve: boolean, reason: unknown, now: number): { ok: true } | { error: string } {
  const pack = state.packs.find((p) => p.id === id);
  if (!pack || pack.status !== 'pending') return { error: 'Diese Einreichung wartet nicht auf eine Entscheidung.' };
  pack.status = approve ? 'public' : 'rejected';
  pack.decidedAt = now;
  if (approve) delete pack.reason;
  else pack.reason = typeof reason === 'string' ? reason.trim().slice(0, 300) : '';
  return { ok: true };
}

/** Zurückziehen (eigene Pakete) oder Entfernen durch den Betreiber (`owner` = `null`). */
export function removePublicPack(state: PublicLibraryState, id: string, owner: string | null): boolean {
  const pack = state.packs.find((p) => p.id === id);
  if (!pack || (owner !== null && pack.owner !== owner)) return false;
  state.packs = state.packs.filter((p) => p !== pack);
  return true;
}

const listing = ({ id, name, subject, level, topic, author, kinds, cards, size, at, decidedAt }: PublicPack): PublicListing => ({ id, name, subject, level, topic, author, kinds, cards, size, at: decidedAt ?? at });

export const publicListing = (state: PublicLibraryState): PublicListing[] => state.packs.filter((p) => p.status === 'public').map(listing).sort((a, b) => b.at - a.at);

export const ownPublicPacks = (state: PublicLibraryState, owner: string): (PublicListing & { status: PublicStatus; reason?: string })[] =>
  state.packs.filter((p) => p.owner === owner && p.status !== 'upload').map((p) => ({ ...listing(p), status: p.status, ...(p.reason ? { reason: p.reason } : {}) }));

export const operatorPublicPacks = (state: PublicLibraryState): (PublicListing & { status: PublicStatus; school: string })[] =>
  state.packs.filter((p) => p.status === 'pending' || p.status === 'public').map((p) => ({ ...listing(p), status: p.status, school: p.school }));
