/*
 * Stickerbuch-Stand je Pass (rein): welche Sticker schon eingeklebt sind und welche als Ziel angeheftet. Die Sticker
 * selbst stehen nie hier, sie ergeben sich aus den vorhandenen Ständen (`catalog.ts`). Zusammenführen ist verlustfrei:
 * Eingeklebtes wird vereinigt, je Ziel gilt die jüngere Änderung (sonst käme ein gelöstes Ziel zurück).
 */

export const MAX_PINS = 3;
const MAX_SEEN = 3000;
const MAX_PIN_ENTRIES = 100;
const ID_PATTERN = /^[a-z]:[\w.:-]{1,80}$/i;

export interface StickerState {
  v: 1;
  /** Erstes Öffnen (ms); 0: das Buch war noch nie offen. */
  since: number;
  seen: string[];
  /** Kennung → [angeheftet (1) oder gelöst (0), Zeitpunkt]. */
  pins: Record<string, [0 | 1, number]>;
}

export const emptyStickerState = (): StickerState => ({ v: 1, since: 0, seen: [], pins: {} });

const time = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e14 ? Math.floor(value) : 0);
const uniqueSorted = (ids: Iterable<string>): string[] => [...new Set(ids)].sort().slice(0, MAX_SEEN);

export function sanitizeStickerState(value: unknown): StickerState {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof StickerState, unknown>>;
  const seen = Array.isArray(v.seen) ? v.seen.filter((id): id is string => typeof id === 'string' && ID_PATTERN.test(id)) : [];
  const pins: StickerState['pins'] = {};
  if (v.pins && typeof v.pins === 'object') {
    for (const [id, entry] of Object.entries(v.pins as Record<string, unknown>).slice(0, MAX_PIN_ENTRIES)) {
      if (!ID_PATTERN.test(id) || !Array.isArray(entry) || !time(entry[1])) continue;
      pins[id] = [entry[0] === 1 ? 1 : 0, time(entry[1])];
    }
  }
  return { v: 1, since: time(v.since), seen: uniqueSorted(seen), pins };
}

export function mergeStickerStates(a: StickerState, b: StickerState): StickerState {
  const pins: StickerState['pins'] = {};
  for (const id of [...new Set([...Object.keys(a.pins), ...Object.keys(b.pins)])].sort()) {
    const [x, y] = [a.pins[id], b.pins[id]];
    pins[id] = !x ? y! : !y ? x : x[1] > y[1] || (x[1] === y[1] && x[0] >= y[0]) ? x : y;
  }
  const since = a.since && b.since ? Math.min(a.since, b.since) : a.since || b.since;
  return sanitizeStickerState({ since, seen: [...a.seen, ...b.seen], pins });
}

export function sameStickerState(a: StickerState, b: StickerState): boolean {
  const key = (s: StickerState) => JSON.stringify([s.since, uniqueSorted(s.seen), Object.keys(s.pins).sort().map((id) => [id, ...s.pins[id]!])]);
  return key(a) === key(b);
}

export interface Opening {
  state: StickerState;
  /** Neu einzuklebende Sticker (mit Animation). Beim ersten Öffnen immer leer. */
  fresh: string[];
  /** Beim ersten Öffnen: so viele waren schon eingeklebt. */
  backfilled: number;
}

/** Das Buch wird geöffnet: Verdientes gilt danach als eingeklebt. */
export function openBook(state: StickerState, earned: readonly string[], now: number): Opening {
  const seen = new Set(state.seen);
  const fresh = state.since ? earned.filter((id) => !seen.has(id)) : [];
  const next: StickerState = { ...state, since: state.since || now, seen: uniqueSorted([...state.seen, ...earned]) };
  return { state: next, fresh, backfilled: state.since ? 0 : earned.length };
}

/** Angeheftete Ziele, die noch fehlen: neueste zuerst, höchstens drei. */
export function goalIds(state: StickerState, open: (id: string) => boolean): string[] {
  return Object.entries(state.pins)
    .filter(([id, [on]]) => on === 1 && open(id))
    .sort((a, b) => b[1][1] - a[1][1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_PINS)
    .map(([id]) => id);
}

/** Heftet an oder löst; `null`, wenn schon drei Ziele offen sind. */
export function setPin(state: StickerState, id: string, on: boolean, open: (id: string) => boolean, now: number): StickerState | null {
  if (on && goalIds(state, open).filter((other) => other !== id).length >= MAX_PINS) return null;
  return { ...state, pins: { ...state.pins, [id]: [on ? 1 : 0, now] } };
}
