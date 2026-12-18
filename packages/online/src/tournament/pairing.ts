import type { MatchSlot, SlotSource } from './types';

/** Reine Bausteine für Auslosung und Paarungen, ohne Zustand. */

/** Kleiner Zufallsstrom aus dem Seed: dieselbe Auslosung bei jeder Wiederherstellung. */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const random = seededRandom(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Gruppenzahl: die größte Zweierpotenz, bei der jede Gruppe mindestens drei Spieler hat. */
export function groupCountFor(players: number): number {
  let groups = 2;
  while (Math.floor(players / (groups * 2)) >= 3) groups *= 2;
  return groups;
}

/** Runden im Schweizer System wie im Plan: 8 → 5, 16 → 6, 32 → 7, nie mehr als Gegner da sind. */
export function swissRoundsFor(players: number): number {
  // Bei 5 und 6 Spielern wäre n-1 ein vollständiges Jeder-gegen-jeden, das die Paarung ohne Vorausschau oft nicht ohne Wiederholung schafft.
  const cap = players === 5 || players === 6 ? players - 2 : players - 1;
  return Math.min(cap, Math.ceil(Math.log2(players)) + 2);
}

/** Jeder gegen jeden nach dem Kreisverfahren; die Heimseite wechselt. */
export function roundRobinPairs<T>(players: readonly T[]): [T, T][] {
  const list: (T | null)[] = [...players];
  if (list.length % 2 === 1) list.push(null);
  const rounds = list.length - 1;
  const pairs: [T, T][] = [];
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < list.length / 2; i++) {
      const a = list[i]!;
      const b = list[list.length - 1 - i]!;
      if (a !== null && b !== null) pairs.push(round % 2 === 0 ? [a, b] : [b, a]);
    }
    list.splice(1, 0, list.pop()!);
  }
  return pairs;
}

/**
 * Spieltage für jeden gegen jeden (Kreisverfahren): je Spieltag spielt jeder höchstens einmal,
 * bei ungerader Zahl hat einer frei. Die Heimseite wechselt von Spieltag zu Spieltag.
 */
export function roundRobinRounds<T>(players: readonly T[]): [T, T][][] {
  const list: (T | null)[] = [...players];
  if (list.length % 2 === 1) list.push(null);
  const rounds: [T, T][][] = [];
  for (let round = 0; round < list.length - 1; round++) {
    const pairs: [T, T][] = [];
    for (let i = 0; i < list.length / 2; i++) {
      const a = list[i]!;
      const b = list[list.length - 1 - i]!;
      // Der feste erste Platz wechselt jeden Spieltag zwischen Heim und Gast.
      if (a !== null && b !== null) pairs.push((i === 0 ? round % 2 === 0 : i % 2 === 1) ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}

/** Erste K.-o.-Runde: Gruppensieger gegen Zweite; Spieler derselben Gruppe treffen sich erst im Finale. */
export function koFirstRound(groups: number): [SlotSource, SlotSource][] {
  const top: [SlotSource, SlotSource][] = [];
  const bottom: [SlotSource, SlotSource][] = [];
  for (let g = 0; g < groups; g += 2) {
    top.push([{ kind: 'groupPlace', group: g, place: 0 }, { kind: 'groupPlace', group: g + 1, place: 1 }]);
    bottom.push([{ kind: 'groupPlace', group: g + 1, place: 0 }, { kind: 'groupPlace', group: g, place: 1 }]);
  }
  return [...top, ...bottom];
}

/**
 * Setzliste eines Baums: Platz 1 und 2 treffen sich erst im Finale. Die Positionen je
 * zwei Einträge bilden eine Partie der ersten Runde; Setzplätze über der Spielerzahl sind Freilose.
 */
export function seedOrder(size: number): number[] {
  let order = [0];
  while (order.length < size) {
    const next = order.length * 2 - 1;
    order = order.flatMap((seed) => [seed, next - seed]);
  }
  return order;
}

/** Erste Runde eines Baums; ein Freilos steht immer auf der zweiten Seite. */
export function firstRoundSlots(ids: readonly string[]): [MatchSlot, MatchSlot][] {
  let size = 2;
  while (size < ids.length) size *= 2;
  const order = seedOrder(size);
  const pairs: [MatchSlot, MatchSlot][] = [];
  for (let i = 0; i < size; i += 2) {
    const [a, b] = [order[i]!, order[i + 1]!].sort((x, y) => x - y) as [number, number];
    pairs.push([{ player: ids[a] ?? null }, { player: ids[b] ?? null }]);
  }
  return pairs;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Paart nach Tabellenstand ohne Wiederholung (mit Rücksetzen); bei ungerader Zahl das Freilos für den Letzten ohne Freilos. */
export function swissPairing(ranked: readonly string[], played: ReadonlySet<string>, hadBye: ReadonlySet<string>): { pairs: [string, string][]; bye: string | null } {
  const search = (rest: string[]): [string, string][] | null => {
    if (rest.length === 0) return [];
    const [first, ...others] = rest;
    for (const other of others) {
      if (played.has(pairKey(first!, other))) continue;
      const below = search(others.filter((p) => p !== other));
      if (below) return [[first!, other], ...below];
    }
    return null;
  };
  if (ranked.length % 2 === 0) {
    // Geht es ohne Wiederholung nicht (viele Rückzüge), wird der Reihe nach gepaart.
    return { pairs: search([...ranked]) ?? sequentialPairs([...ranked]), bye: null };
  }
  // Ungerade Zahl: Das Freilos bekommt der Letzte ohne Freilos, dessen Rest sich ohne Wiederholung paaren lässt; sonst der Reihe nach.
  const candidates = [...ranked].reverse();
  const order = [...candidates.filter((p) => !hadBye.has(p)), ...candidates.filter((p) => hadBye.has(p))];
  for (const bye of order) {
    const pairs = search(ranked.filter((p) => p !== bye));
    if (pairs) return { pairs, bye };
  }
  const bye = order[0]!;
  return { pairs: sequentialPairs(ranked.filter((p) => p !== bye)), bye };
}

const sequentialPairs = (list: string[]): [string, string][] => list.flatMap((p, i) => (i % 2 === 0 ? [[p, list[i + 1]!] as [string, string]] : []));

export const winnerOf = (match: string): MatchSlot => ({ player: null, from: { kind: 'winner', match } });
export const loserOf = (match: string): MatchSlot => ({ player: null, from: { kind: 'loser', match } });

/** Gruppenzahlen, bei denen zu den zwei Ersten jeder Gruppe noch beste Dritte in den Baum kommen (3 → 8, 6 → 16, 7 → 16, 12 → 32). */
export const BEST_THIRD_GROUPS = [3, 6, 7, 12] as const;

/** Wie viele beste Dritte nötig sind, damit der Baum voll wird; null, wenn die Gruppenzahl nicht passt. */
export function bestThirdCount(groups: number): number | null {
  let size = 2;
  while (size < groups * 2) size *= 2;
  const extra = size - groups * 2;
  return extra > 0 && extra <= groups ? extra : null;
}

/** Erste Runde mit besten Dritten: Gruppensieger, dann Zweite, dann die Dritten in Setzreihenfolge. */
export function koFirstRoundWithThirds(groups: number): [SlotSource, SlotSource][] {
  const extra = bestThirdCount(groups) ?? 0;
  const list: SlotSource[] = [
    ...Array.from({ length: groups }, (_, group): SlotSource => ({ kind: 'groupPlace', group, place: 0 })),
    ...Array.from({ length: groups }, (_, group): SlotSource => ({ kind: 'groupPlace', group, place: 1 })),
    ...Array.from({ length: extra }, (_, rank): SlotSource => ({ kind: 'bestThird', rank })),
  ];
  const order = seedOrder(list.length);
  const pairs: [SlotSource, SlotSource][] = [];
  for (let i = 0; i < list.length; i += 2) {
    const [a, b] = [order[i]!, order[i + 1]!].sort((x, y) => x - y) as [number, number];
    pairs.push([list[a]!, list[b]!]);
  }
  return pairs;
}
