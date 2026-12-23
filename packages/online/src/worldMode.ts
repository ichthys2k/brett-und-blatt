/*
 * Spielmodus einer Welt (#2230, Etappe 0): „friedlich“ oder „Überleben“, dazu die Abstimmung der Anwesenden.
 * Reine Logik ohne Anbieterbindung; der Raum (`room.ts`) hält den Stand, damit ein Wechsel der Raumleitung, ein
 * Nachzügler oder ein mogelnder Client nichts daran ändert. Allein (ohne Raum) entscheidet das Gerät selbst.
 *
 * Regeln (Entscheidungen Cornelius, 22.12.2026): Jede Welt startet friedlich. Gewechselt wird, wenn mehr als die Hälfte
 * der Anwesenden zustimmt; bei Gleichstand bleibt der Modus. In Klassen darf die Leitung jederzeit auf friedlich
 * zurückstellen. Nach außen gehen nur Zahlen, nie wer wie gestimmt hat (kein Gruppendruck).
 */

export type WorldMode = 'friedlich' | 'ueberleben';
export const WORLD_MODES: readonly WorldMode[] = ['friedlich', 'ueberleben'];
export const isWorldMode = (v: unknown): v is WorldMode => v === 'friedlich' || v === 'ueberleben';

/**
 * Auch in öffentlichen Welten stimmt die Mehrheit der Anwesenden ab (Entscheidung Cornelius, 23.12.2026; am 22.12.2026 noch
 * „bleiben friedlich“). `true` stellt nur an dieser Stelle zurück; Server und App lesen sie über `worldModeAllowed`.
 */
export const PUBLIC_WORLDS_PEACEFUL: boolean = false;

/**
 * Darf in diesem Raum abgestimmt werden, und gibt es dort Klötzchen-Wesen? `isPublic` = öffentlicher Raum einer Welt.
 * `strangers` = Taverne, Dorf und Tisch-Räume (Treffpunkte, keine Bauwelten): dort nie.
 */
export const worldModeAllowed = (room: { isPublic: boolean; strangers?: boolean }): boolean => !room.strangers && !(room.isPublic && PUBLIC_WORLDS_PEACEFUL);

/** So lange ist eine Abstimmung offen; wer nicht antwortet, zählt als „bleibt, wie es ist“. */
export const WORLD_MODE_VOTE_MS = 45_000;
/** Nach einer abgelehnten Abstimmung gibt es so lange keine neue (niemand wird immer wieder gefragt). */
export const WORLD_MODE_PAUSE_MS = 30_000;

/** Wie lange nach einer Abstimmung Ruhe ist: nach einem Nein und nach einem Wechsel. */
export interface WorldModePause {
  rejected: number;
  changed: number;
}
const CLOSED_PAUSE: WorldModePause = { rejected: WORLD_MODE_PAUSE_MS, changed: 0 };
/** Unter Fremden länger, damit niemand die anderen im Dauertakt fragt oder den Modus hin und her schaltet. */
export const WORLD_MODE_PUBLIC_PAUSE: WorldModePause = { rejected: 120_000, changed: 30_000 };
export const worldModePause = (isPublic: boolean): WorldModePause => (isPublic ? WORLD_MODE_PUBLIC_PAUSE : CLOSED_PAUSE);

/** Mit mehr Anwesenden bleibt eine Welt friedlich, bis ein Lasttest vorliegt. */
export const WORLD_MODE_MAX_PRESENT = 32;

export interface WorldModeBallot {
  want: WorldMode;
  /** Wer gefragt hat (Mitglieds-Kennung). */
  by: string;
  yes: string[];
  no: string[];
  until: number;
}

export interface WorldModeState {
  mode: WorldMode;
  ballot: WorldModeBallot | null;
  /** Vor diesem Zeitpunkt beginnt keine neue Abstimmung. */
  pausedUntil: number;
}

/** Was alle im Raum sehen (`RoomMessage.worldMode`): Modus und bei offener Abstimmung nur Zahlen. */
export interface WorldModeInfo {
  mode: WorldMode;
  ballot?: { want: WorldMode; by: string; yes: number; no: number; of: number; until: number };
}

/** Friedlich ohne Abstimmung; `pausedUntil` übernehmen, wenn dieselben Leute dableiben (sonst höbe eine neue Welt die Pause auf). */
export const freshWorldMode = (pausedUntil = 0): WorldModeState => ({ mode: 'friedlich', ballot: null, pausedUntil });

/** Nötige Ja-Stimmen: mehr als die Hälfte der Anwesenden. */
export const worldModeMajority = (present: number): number => Math.floor(present / 2) + 1;

/** Ergebnis festhalten, sobald es feststeht (auch nach Weggehen oder Ablauf); unverändert dasselbe Objekt. */
export function settleWorldMode(state: WorldModeState, present: readonly string[], now: number, pause: WorldModePause = CLOSED_PAUSE): WorldModeState {
  const b = state.ballot;
  if (!b) return state;
  const here = new Set(present);
  const yes = b.yes.filter((id) => here.has(id)).length;
  const no = b.no.filter((id) => here.has(id)).length;
  const need = worldModeMajority(here.size);
  if (here.size > 0 && yes >= need) return { mode: b.want, ballot: null, pausedUntil: here.size > 1 && pause.changed > 0 ? now + pause.changed : 0 };
  if (here.size === 0 || here.size - no < need || now >= b.until) return { mode: state.mode, ballot: null, pausedUntil: now + pause.rejected };
  return state;
}

/**
 * Wechsel vorschlagen. Allein gilt er sofort, sonst beginnt eine Abstimmung mit der eigenen Ja-Stimme. `lead` = Leitung der
 * Klasse: „friedlich“ gilt sofort und beendet eine offene Abstimmung. `null`, wenn der Vorschlag gerade nicht geht.
 */
export function proposeWorldMode(state: WorldModeState, by: string, want: WorldMode, present: readonly string[], now: number, lead = false, pause: WorldModePause = CLOSED_PAUSE): WorldModeState | null {
  if (!present.includes(by)) return null;
  if (lead && want === 'friedlich') return state.mode === 'friedlich' && !state.ballot ? null : freshWorldMode();
  if (want === 'ueberleben' && present.length > WORLD_MODE_MAX_PRESENT) return null;
  if (state.ballot || want === state.mode || now < state.pausedUntil) return null;
  return settleWorldMode({ ...state, ballot: { want, by, yes: [by], no: [], until: now + WORLD_MODE_VOTE_MS } }, present, now, pause);
}

/** Stimme abgeben oder ändern; `null` ohne offene Abstimmung oder wenn die Person nicht in der Welt ist. */
export function voteWorldMode(state: WorldModeState, by: string, yes: boolean, present: readonly string[], now: number, pause: WorldModePause = CLOSED_PAUSE): WorldModeState | null {
  const b = state.ballot;
  if (!b || !present.includes(by)) return null;
  const without = (list: readonly string[]) => list.filter((id) => id !== by);
  const ballot = { ...b, yes: yes ? [...without(b.yes), by] : without(b.yes), no: yes ? without(b.no) : [...without(b.no), by] };
  return settleWorldMode({ ...state, ballot }, present, now, pause);
}

/** Sicht für alle; `undefined`, solange die Welt einfach friedlich ist. */
export function worldModeInfo(state: WorldModeState, present: readonly string[]): WorldModeInfo | undefined {
  const b = state.ballot;
  if (state.mode === 'friedlich' && !b) return undefined;
  const count = (list: readonly string[]) => list.filter((id) => present.includes(id)).length;
  return { mode: state.mode, ...(b ? { ballot: { want: b.want, by: b.by, yes: count(b.yes), no: count(b.no), of: present.length, until: b.until } } : {}) };
}

/** Gespeicherten Stand eines Raums lesen; alles Unbekannte ist friedlich. */
export function restoreWorldMode(raw: unknown): WorldModeState {
  const s = raw as Partial<WorldModeState> | null | undefined;
  if (!s || typeof s !== 'object' || !isWorldMode(s.mode)) return freshWorldMode();
  const b = s.ballot;
  const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every((id) => typeof id === 'string');
  const ballot = b && isWorldMode(b.want) && typeof b.by === 'string' && ids(b.yes) && ids(b.no) && Number.isFinite(b.until) ? { want: b.want, by: b.by, yes: [...b.yes], no: [...b.no], until: b.until } : null;
  return { mode: s.mode, ballot, pausedUntil: typeof s.pausedUntil === 'number' && Number.isFinite(s.pausedUntil) ? s.pausedUntil : 0 };
}

/** Welt-Mobs (#2230, Etappe 1): So viele stehen höchstens in einem Stand der Raumleitung. */
export const WORLD_MOBS_MAX = 32;
/** So viele Mob-Stände je Sekunde reicht der Raum weiter (eigener Eimer, damit Bauen und Emotes nicht leiden). */
export const WORLD_MOBS_PER_SECOND = 6;
/** Treffer auf Wesen (Etappe 3) je Sekunde und Person; ein Rundschwung trifft mehrere, deshalb ein eigener Eimer neben Bauen und Emotes. */
export const WORLD_MOB_HITS_PER_SECOND = 12;

/** Form eines Mob-Stands `{type:'mobs', l:[[nr, art, x, y, z, gier, zustand], …], by}`: nur endliche Zahlen, höchstens 32 Einträge. */
export function worldMobsValid(ev: unknown, senderId: string, type: 'mobs' | 'mobstand' = 'mobs'): boolean {
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  const e = ev as { type?: unknown; by?: unknown; l?: unknown };
  return (
    e.type === type && e.by === senderId && Array.isArray(e.l) && e.l.length <= WORLD_MOBS_MAX &&
    e.l.every((m) => Array.isArray(m) && m.length === 7 && m.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1_000_000_000))
  );
}

/**
 * Treffer eines Gasts `{type:'mobtreffer', n, k, x, z, s, by}` (Etappe 3): Nummer des Wesens, Kraft und Schub in Zehnteln, Richtung in
 * Hundertsteln. Mehr trägt er nicht; Mut, Hunger und Beutel einer Person kommen in keinem Ereignis vor. Abstand prüft die Führung.
 */
export function worldMobHitValid(ev: unknown, senderId: string): boolean {
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  const e = ev as Record<string, unknown>;
  const int = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
  return e.type === 'mobtreffer' && e.by === senderId && int(e.n, 1, 1_000_000_000) && int(e.k, 0, 90) && int(e.x, -100, 100) && int(e.z, -100, 100) && int(e.s, 0, 40);
}

/** Übergabe an eine neue Führung: ein Mob-Stand, dazu wahlweise die Tageszeit in Zehntausendsteln. */
export function worldMobHandoverValid(ev: unknown, senderId: string): boolean {
  if (!worldMobsValid(ev, senderId, 'mobstand')) return false;
  const { p } = ev as { p?: unknown };
  return p === undefined || (Number.isInteger(p) && (p as number) >= 0 && (p as number) < 10_000);
}

export type WorldMobKind = 'mobs' | 'mobtreffer' | 'mobstand';

/** Welches Mob-Ereignis steckt im Umschlag `{k:'e', p:{…}}`? Gelesen wird der Typ selbst, nicht nur der Text gesucht. */
export function worldMobKind(payload: string): WorldMobKind | null {
  if (!payload.includes('mob')) return null;
  try {
    const type = (JSON.parse(payload) as { p?: { type?: unknown } } | null)?.p?.type;
    return type === 'mobs' || type === 'mobtreffer' || type === 'mobstand' ? type : null;
  } catch {
    return null;
  }
}
