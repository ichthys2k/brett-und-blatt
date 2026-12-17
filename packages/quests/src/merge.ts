import { MAX_SEEN, emptyQuestState } from './progress';
import type { GoalProgress, QuestState } from './types';

export const ID_PATTERN = /^[a-z0-9:-]{1,60}$/;
const MAX_COUNT = 1_000_000;
const MAX_TIME = 8.64e15;
const MAX_QUESTS = 2000;
const MAX_GOALS = 50;
const MAX_CLAIM = 9;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX_COUNT, Math.max(0, Math.floor(v))) : null;
}

function time(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_TIME ? Math.floor(v) : null;
}

function cleanSeen(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const ids = v.filter((x): x is string => typeof x === 'string' && ID_PATTERN.test(x));
  return [...new Set(ids)].sort().slice(0, MAX_SEEN);
}

/** Macht aus beliebigen gespeicherten Daten einen gültigen Stand; alles Unbekannte wird verworfen. */
export function sanitizeQuestState(raw: unknown): QuestState {
  const out = emptyQuestState();
  if (!isRecord(raw)) return out;

  if (isRecord(raw.progress)) {
    for (const [qid, goals] of Object.entries(raw.progress).slice(0, MAX_QUESTS)) {
      if (!ID_PATTERN.test(qid) || !isRecord(goals)) continue;
      const clean: Record<string, GoalProgress> = {};
      for (const [gid, g] of Object.entries(goals).slice(0, MAX_GOALS)) {
        if (!ID_PATTERN.test(gid) || !isRecord(g)) continue;
        const n = count(g.n);
        if (n === null) continue;
        const seen = cleanSeen(g.seen);
        clean[gid] = seen.length > 0 ? { n, seen } : { n };
      }
      if (Object.keys(clean).length > 0) out.progress[qid] = clean;
    }
  }
  if (isRecord(raw.done)) {
    for (const [qid, t] of Object.entries(raw.done).slice(0, MAX_QUESTS)) {
      const at = time(t);
      if (ID_PATTERN.test(qid) && at !== null) out.done[qid] = at;
    }
  }
  if (isRecord(raw.claimed)) {
    for (const [qid, i] of Object.entries(raw.claimed).slice(0, MAX_QUESTS)) {
      const idx = count(i);
      if (ID_PATTERN.test(qid) && idx !== null && idx <= MAX_CLAIM) out.claimed[qid] = idx;
    }
  }
  if (isRecord(raw.paid)) {
    const paid: Record<string, number> = {};
    for (const [qid, t] of Object.entries(raw.paid).slice(0, MAX_QUESTS)) {
      const at = time(t);
      if (ID_PATTERN.test(qid) && at !== null) paid[qid] = at;
    }
    if (Object.keys(paid).length > 0) out.paid = paid;
  }
  if (raw.hidden === true) out.hidden = true;
  return out;
}

/**
 * Führt zwei Stände zusammen (Geräteabgleich): je Zähler das Maximum (bei verschiedenen Spielen/Themen mindestens so viele wie gemerkt), `seen` vereinigt, `done` mit dem
 * frühesten Zeitpunkt, bei `claimed` gewinnt der frühere Abschluss (sonst a), `hidden` kommt aus a.
 * Kommutativ (bis auf `hidden`), idempotent, Zähler wachsen nur.
 */
export function mergeQuestStates(a: QuestState, b: QuestState): QuestState {
  const out = emptyQuestState();

  for (const qid of new Set([...Object.keys(a.progress), ...Object.keys(b.progress)])) {
    const ga = a.progress[qid] ?? {};
    const gb = b.progress[qid] ?? {};
    const goals: Record<string, GoalProgress> = {};
    for (const gid of new Set([...Object.keys(ga), ...Object.keys(gb)])) {
      const pa = ga[gid];
      const pb = gb[gid];
      const seen = [...new Set([...(pa?.seen ?? []), ...(pb?.seen ?? [])])].sort().slice(0, MAX_SEEN);
      // Bei „verschiedene Spiele/Themen“ ist jeder gemerkte Eintrag ein gezählter: Haben beide Geräte verschiedene gespielt,
      // zählt die Vereinigung (sonst blieben 2 + 2 verschiedene Spiele bei 2 von 3 stehen).
      const n = Math.max(pa?.n ?? 0, pb?.n ?? 0, seen.length);
      goals[gid] = seen.length > 0 ? { n, seen } : { n };
    }
    out.progress[qid] = goals;
  }

  for (const qid of new Set([...Object.keys(a.done), ...Object.keys(b.done)])) {
    out.done[qid] = Math.min(a.done[qid] ?? Infinity, b.done[qid] ?? Infinity);
  }

  for (const qid of new Set([...Object.keys(a.claimed), ...Object.keys(b.claimed)])) {
    const ca = a.claimed[qid];
    const cb = b.claimed[qid];
    if (ca === undefined) out.claimed[qid] = cb as number;
    else if (cb === undefined) out.claimed[qid] = ca;
    else {
      // Beide haben gewählt: der frühere Abschluss gewinnt; bei Gleichstand oder ohne Zeit a, dann das kleinere.
      const da = a.done[qid] ?? Infinity;
      const db = b.done[qid] ?? Infinity;
      out.claimed[qid] = da < db ? ca : db < da ? cb : Math.min(ca, cb);
    }
  }

  // Gebucht ist gebucht: Die Marke gilt, sobald ein Gerät sie kennt (früherer Zeitpunkt).
  const paidIds = new Set([...Object.keys(a.paid ?? {}), ...Object.keys(b.paid ?? {})]);
  if (paidIds.size > 0) out.paid = Object.fromEntries([...paidIds].map((qid) => [qid, Math.min(a.paid?.[qid] ?? Infinity, b.paid?.[qid] ?? Infinity)]));

  if (a.hidden === true) out.hidden = true;
  return out;
}

/**
 * Geräteabgleich (`merge(remote, local)` des Pass-Blocks): wie `mergeQuestStates`, nur dass die Einstellung „Quest-Buch
 * ausgeblendet“ vom eigenen Gerät gilt. Sonst käme `hidden` immer vom Server, und ein Schalter am Gerät sprang beim nächsten
 * Abgleich wieder zurück (ein- wie ausblenden).
 */
export function mergeQuestStatesForSync(remote: QuestState, local: QuestState): QuestState {
  return mergeQuestStates(local, remote);
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isRecord(v)) {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Gleicher Inhalt? (Unabhängig von Schlüsselreihenfolge; `hidden: false` gleich fehlend.) */
export function sameQuestState(a: QuestState, b: QuestState): boolean {
  const norm = (s: QuestState) => {
    const progress: Record<string, Record<string, GoalProgress>> = {};
    for (const [qid, goals] of Object.entries(s.progress)) {
      progress[qid] = {};
      for (const [gid, g] of Object.entries(goals)) progress[qid][gid] = g.seen ? { n: g.n, seen: [...g.seen].sort() } : { n: g.n };
    }
    return canonical({ ...s, progress, paid: s.paid ?? {}, hidden: s.hidden === true });
  };
  return norm(a) === norm(b);
}
