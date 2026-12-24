/*
 * Laufleiste `RunTrack` und Ergebniskarte `ResultCard` (Vorhaben #1964, G3 #1968), leichter Teil: Zeitformat, Sterne,
 * Teamsumme, Vorlesetexte und die lokale Bestzeit-Ablage. Ohne React und DOM (Leitplanke 10).
 *
 * Entscheidung 19.12.2026: keine Ranglisten unter Kindern. Es zählen die eigene Zeit, die eigenen Sterne, die eigene Bestzeit
 * und – in Gruppen – die Teamsumme. Nichts davon ordnet Menschen nach Platz; Namen stehen in Beitrittsreihenfolge, nie nach Zeit.
 */

export type RunPhase = 'ready' | 'running' | 'finished';

/** Zeit als `m:ss,t` (z. B. 1:07,4); unter einer Minute `s,t`. Ungültiges wird zu „–“. */
export function formatRunClock(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '–';
  const tenths = Math.floor(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  const t = tenths % 10;
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')},${t}` : `${seconds},${t}`;
}

/** Zeit im Vorleser-Ton: „1 Minute 7 Sekunden“ bzw. „7,4 Sekunden“. */
export function spokenRunTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return 'keine Zeit';
  const total = Math.floor(ms / 100) / 10;
  const minutes = Math.floor(total / 60);
  const seconds = Math.round((total - minutes * 60) * 10) / 10;
  const sec = `${String(seconds).replace('.', ',')} ${seconds === 1 ? 'Sekunde' : 'Sekunden'}`;
  return minutes > 0 ? `${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'} ${sec}` : sec;
}

/** Abstand zur eigenen Bestzeit: „−1,2 s“ (schneller) bzw. „+0,8 s“ (langsamer). */
export function formatRunDelta(deltaMs: number | null | undefined): string {
  if (deltaMs === null || deltaMs === undefined || !Number.isFinite(deltaMs)) return '';
  const abs = Math.abs(Math.round(deltaMs / 100) / 10);
  return `${deltaMs < 0 ? '−' : '+'}${String(abs.toFixed(1)).replace('.', ',')} s`;
}

export interface RunProgress {
  /** Erreichte Zwischenziele (Fahnen, Haltepunkte, Abschnitte). */
  done: number;
  total: number;
  /** Wie heißen sie („Fahnen“, „Haltepunkte“)? */
  noun: string;
}

export interface RunStars {
  have: number;
  total: number;
}

export interface RunTrackData {
  phase: RunPhase;
  /** Laufende bzw. erreichte Zeit; `null` vor dem Start. */
  timeMs: number | null;
  progress?: RunProgress | null;
  /** Eigene Bestzeit dieser Strecke (nur dieses Gerät). */
  bestMs?: number | null;
  stars?: RunStars | null;
  /** Abstand zur eigenen Bestzeit (negativ = vorn), nur wenn der Geist läuft. */
  deltaMs?: number | null;
  /** Eigene Bestmarke als Text („Beste Runde: 2 Sterne“), wenn sie keine Zeit ist; ersetzt die Bestzeit. */
  bestText?: string | null;
  /** Punktestand zweier Teams als Text („Kirsche 34 : 28 Blaubeere“); steht auch auf dem Handy in der Leiste. */
  versus?: string | null;
  /** `timeMs` ist die Restzeit einer Runde und läuft rückwärts. */
  countdown?: boolean;
  /** Name der Strecke bzw. Runde (kurz). */
  label?: string;
  /** Kurzer Hinweis (z. B. „Erst alle Fahnen“). */
  note?: string | null;
}

/** Satz für den Vorleser, z. B. „Gipfel Wiesenpfad: Zeit 7,4 Sekunden. Fahnen 2 von 3. Sterne 1 von 5. Eigene Bestzeit 41,0 Sekunden.“ */
export function runTrackSpeech(d: RunTrackData): string {
  const parts: string[] = [];
  if (d.label) parts.push(d.label);
  if (d.phase === 'ready') parts.push('Bereit, die Uhr startet beim Loslaufen');
  else parts.push(`${d.countdown ? 'Noch' : d.phase === 'finished' ? 'Im Ziel in' : 'Zeit'} ${spokenRunTime(d.timeMs)}`);
  if (d.versus) parts.push(d.versus);
  if (d.progress && d.progress.total > 0) parts.push(`${d.progress.noun} ${d.progress.done} von ${d.progress.total}`);
  if (d.stars && d.stars.total > 0) parts.push(`Sterne ${d.stars.have} von ${d.stars.total}`);
  if (d.bestText) parts.push(d.bestText);
  else if (d.bestMs !== null && d.bestMs !== undefined) parts.push(`Eigene Bestzeit ${spokenRunTime(d.bestMs)}`);
  if (d.note) parts.push(d.note);
  return `${parts.join('. ')}.`;
}

/** Anteil 0..1 der erreichten Zwischenziele (für den Balken). */
export function runProgressFraction(p: RunProgress | null | undefined): number {
  if (!p || p.total <= 0) return 0;
  return Math.max(0, Math.min(1, p.done / p.total));
}

/**
 * Sterne einer Zeit gegen eine Richtzeit der Strecke: bis zur Richtzeit 3, bis das 1,4-Fache 2, sonst 1 (jeder Zieleinlauf
 * bekommt mindestens einen). Kein Vergleich mit anderen, nur mit der Strecke.
 */
export function starsForTime(ms: number, parMs: number): number {
  if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(parMs) || parMs <= 0) return 1;
  if (ms <= parMs) return 3;
  if (ms <= parMs * 1.4) return 2;
  return 1;
}

export interface TeamMember {
  /** Beitrittsreihenfolge bestimmt die Anzeige, nie die Zeit. */
  name: string;
  /** Zielzeit; `null`, solange das Mitglied noch läuft. */
  timeMs: number | null;
  stars?: number;
}

export interface TeamTotal {
  members: number;
  finished: number;
  /** Summe der Zielzeiten; `null`, solange nicht alle im Ziel sind. */
  sumMs: number | null;
  stars: number;
}

/** Teamsumme: zählt alle gemeldeten Zeiten zusammen, die Summe gilt erst, wenn alle im Ziel sind. */
export function teamTotal(members: readonly TeamMember[]): TeamTotal {
  const done = members.filter((m) => m.timeMs !== null && Number.isFinite(m.timeMs));
  return {
    members: members.length,
    finished: done.length,
    sumMs: members.length > 0 && done.length === members.length ? done.reduce((s, m) => s + (m.timeMs ?? 0), 0) : null,
    stars: members.reduce((s, m) => s + (m.stars ?? 0), 0),
  };
}

export interface ResultRow {
  label: string;
  value: string;
}

export interface ResultCardData {
  title: string;
  /** Eigene Zeit; fehlt bei einem Lauf ohne gültige Zeit oder in Runden mit fester Dauer. */
  timeMs: number | null;
  /** Weitere Zeilen (z. B. „Vorrat: 31 Punkte“ in Sammelfieber), vor der Teamsumme. */
  rows?: readonly ResultRow[];
  /** Eigene Bestmarke als Text, wenn sie keine Zeit ist (ersetzt die Bestzeit). */
  bestText?: string | null;
  /** Bestzeit nach diesem Lauf. */
  bestMs?: number | null;
  newBest?: boolean;
  stars?: RunStars | null;
  /** Hinweis, z. B. „Für eine Bestzeit fehlen noch Fahnen“. */
  note?: string | null;
  /** In Gruppen: Teamsumme (Namen in Beitrittsreihenfolge, nie nach Zeit sortiert). */
  team?: { total: TeamTotal; members: readonly TeamMember[] } | null;
}

export function resultCardSpeech(d: ResultCardData): string {
  const parts = [d.title];
  if (d.timeMs !== null) parts.push(`Deine Zeit ${spokenRunTime(d.timeMs)}`);
  for (const r of d.rows ?? []) parts.push(`${r.label} ${r.value}`);
  if (d.newBest) parts.push(d.bestText ? `Neue Bestmarke, ${d.bestText}` : 'Neue Bestzeit');
  else if (d.bestText) parts.push(d.bestText);
  else if (d.bestMs !== null && d.bestMs !== undefined) parts.push(`Bestzeit ${spokenRunTime(d.bestMs)}`);
  if (d.stars && d.stars.total > 0) parts.push(`Sterne ${d.stars.have} von ${d.stars.total}`);
  if (d.team) {
    const t = d.team.total;
    parts.push(t.sumMs === null ? `Team: ${t.finished} von ${t.members} im Ziel` : `Teamsumme ${spokenRunTime(t.sumMs)}`);
  }
  if (d.note) parts.push(d.note);
  return `${parts.join('. ')}.`;
}

/* ---- Bestzeiten auf diesem Gerät ---- */

/** Schlüssel im Browser-Speicher; kein Datenfluss zum Server. */
export const BEST_TIMES_KEY = 'brett-und-blatt:bestzeiten';
const MAX_ENTRIES = 200;

export interface BestEntry {
  ms: number;
  stars: number;
  at: number;
}

export type BestBook = Readonly<Record<string, BestEntry>>;

const KEY_PATTERN = /^[a-z0-9][a-z0-9._:-]{0,63}$/;

/** Liest den gespeicherten Text; Ungültiges wird verworfen, nie geworfen. */
export function parseBestBook(text: string | null | undefined): BestBook {
  if (!text) return {};
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, BestEntry> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_ENTRIES)) {
      if (!KEY_PATTERN.test(key) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      if (typeof v.ms !== 'number' || !Number.isFinite(v.ms) || v.ms < 0 || v.ms > 86_400_000) continue;
      out[key] = { ms: Math.round(v.ms), stars: typeof v.stars === 'number' && v.stars >= 0 ? Math.min(99, Math.floor(v.stars)) : 0, at: typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : 0 };
    }
    return out;
  } catch {
    return {};
  }
}

export interface BestUpdate {
  book: BestBook;
  /** Schneller als die bisherige Bestzeit (oder die erste). */
  newBest: boolean;
  best: BestEntry;
}

/** Trägt einen Lauf ein: die kürzere Zeit gewinnt, die Sterne sind je Strecke das Maximum. */
export function recordBest(book: BestBook, key: string, ms: number, stars: number, at = Date.now()): BestUpdate {
  const old = book[key];
  const safeMs = Math.max(0, Math.round(ms));
  const safeStars = Math.max(0, Math.floor(stars));
  if (!KEY_PATTERN.test(key) || !Number.isFinite(ms)) return { book, newBest: false, best: old ?? { ms: safeMs, stars: safeStars, at } };
  const newBest = !old || safeMs < old.ms;
  const best: BestEntry = { ms: newBest ? safeMs : old!.ms, stars: Math.max(old?.stars ?? 0, safeStars), at: newBest ? at : old!.at };
  return { book: { ...book, [key]: best }, newBest, best };
}
