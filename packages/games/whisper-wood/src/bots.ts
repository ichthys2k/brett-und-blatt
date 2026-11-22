import type { BotDefinition, BotLevel, Rng, SeatId } from '@brett-und-blatt/engine';
import { CASTLE, DISTANCES, NODES, TREE_FIELDS, reachable } from './board';
import { isDouble, legalMoves, wanted, type Item, type WoodMove, type WoodState } from './rules';

/**
 * Bot „Merkfant“. Er sieht nur seine eigene Sicht – also auch nur, was er selbst unter den Bäumen
 * gesehen hat – und vergisst je nach Stufe wieder:
 * - leicht vergisst schnell und zieht oft planlos,
 * - mittel vergisst gelegentlich,
 * - schwer vergisst nichts, schaut gezielt unter unbekannte Bäume, schlägt Führende und zaubert klug.
 *
 * Das Vergessen hängt nur von Platz, Baum, Runde des Hinsehens und aktueller Runde ab: Was einmal
 * vergessen ist, bleibt vergessen, und gleiche Sichten ergeben gleiche Züge.
 */

/** Wie viele eigene Runden sich eine Stufe ein Bild im Mittel merkt (Infinity = nie vergessen). */
const MEMORY_ROUNDS: Record<BotLevel, number> = { easy: 6, medium: 14, hard: Infinity };

/** Zahl in [0, 1) aus einem Text – fest für dieselben Eingaben. */
function hashUnit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

/** Was der Bot noch weiß: gefundene Bäume immer, gesehene nur, solange er sie nicht vergessen hat. */
export function remembered(view: WoodState, seat: SeatId, level: BotLevel): (Item | null)[] {
  const mean = MEMORY_ROUNDS[level];
  return view.trees.map((item, tree) => {
    if (item === null) return null;
    if (view.found[tree]) return item;
    const at = view.knownAt[seat]?.[tree];
    if (at === null || at === undefined || mean === Infinity) return item;
    // Exponentiell verteilte Merkdauer, fest für dieses Hinsehen.
    const u = hashUnit(`${seat}/${tree}/${at}`);
    const lifetime = -Math.log(1 - u) * mean;
    return view.round - at <= lifetime ? item : null;
  });
}

/** Baum, unter dem das Gesuchte liegt – falls der Bot es weiß. */
function targetTree(view: WoodState, memory: (Item | null)[]): number | null {
  const item = wanted(view);
  if (item === null) return null;
  const tree = memory.findIndex((m, t) => m === item && !view.found[t]);
  return tree >= 0 ? tree : null;
}

/** Ungefundene Bäume, deren Inhalt der Bot nicht (mehr) kennt. */
function unknownTrees(view: WoodState, memory: (Item | null)[]): number[] {
  return view.found.flatMap((found, tree) => (found || memory[tree] !== null ? [] : [tree]));
}

/** Kandidaten für das Gesuchte: unbekannte Bäume (bei leerem Wissen alle ungefundenen). */
function candidates(view: WoodState, memory: (Item | null)[]): number[] {
  const target = targetTree(view, memory);
  if (target !== null) return [target];
  return unknownTrees(view, memory);
}

interface Plan {
  peeks: number[];
  captures: SeatId[];
  end: number;
}

/** Bewertung eines Zugendes (oder Zwischenstands) für die Stufen mittel und schwer. */
function score(view: WoodState, seat: SeatId, memory: (Item | null)[], plan: Plan): number {
  const target = targetTree(view, memory);
  const unknown = new Set(unknownTrees(view, memory));
  let value = 0;
  if (plan.end === CASTLE) value += target !== null ? 1000 : candidates(view, memory).length <= 2 ? 60 : -300;
  for (const tree of new Set(plan.peeks)) {
    if (unknown.has(tree)) value += 60 + (view.peeked[tree]!.length === 0 ? 10 : 0);
  }
  for (const other of plan.captures) value += 18 + view.cards[other]!.length * 25;
  if (target !== null) {
    value -= DISTANCES[plan.end]![CASTLE]! * 8;
  } else {
    const near = Math.min(...TREE_FIELDS.filter((f) => unknown.has(NODES[f]!.tree!) && f !== plan.end).map((f) => DISTANCES[plan.end]![f]!), 20);
    value -= near * 3;
    // Wer viel weiß, bleibt in Reichweite des Schlosses.
    value -= DISTANCES[plan.end]![CASTLE]! * 0.5;
  }
  return value;
}

function capturesAt(view: WoodState, seat: SeatId, field: number): SeatId[] {
  if (NODES[field]!.kind === 'village') return [];
  return view.pos.flatMap((p, other) => (other !== seat && p === field ? [other] : []));
}

/** Bester erster Teilzug: rechnet beide Würfel in beiden Reihenfolgen durch. */
function bestStep(view: WoodState, seat: SeatId, memory: (Item | null)[], rng: Rng): WoodMove | null {
  const from = view.pos[seat]!;
  let best: WoodMove | null = null;
  let bestValue = -Infinity;
  const dice = view.left;
  for (let i = 0; i < dice.length; i++) {
    const first = dice[i]!;
    const second = dice.length > 1 ? dice[1 - i]! : null;
    for (const mid of reachable(from, first)) {
      const midTree = NODES[mid]!.tree;
      const base: Plan = { peeks: midTree === null ? [] : [midTree], captures: capturesAt(view, seat, mid), end: mid };
      let value = score(view, seat, memory, base);
      if (second !== null && mid !== CASTLE) {
        let follow = -Infinity;
        for (const end of reachable(mid, second)) {
          const endTree = NODES[end]!.tree;
          const plan: Plan = {
            peeks: [...base.peeks, ...(endTree === null ? [] : [endTree])],
            captures: [...base.captures, ...capturesAt(view, seat, end)],
            end,
          };
          follow = Math.max(follow, score(view, seat, memory, plan));
        }
        if (follow > -Infinity) value = follow;
      }
      value += rng.next() * 0.5;
      if (value > bestValue) {
        bestValue = value;
        best = { type: 'step', die: first, to: mid };
      }
    }
  }
  return best;
}

/** Zauber bei einem Pasch – oder null, wenn normales Ziehen besser ist. */
function chooseMagic(view: WoodState, seat: SeatId, memory: (Item | null)[], moves: WoodMove[]): WoodMove | null {
  const target = targetTree(view, memory);
  const castleByStep = moves.some((m) => m.type === 'step' && m.to === CASTLE);
  if (target !== null && !castleByStep && moves.some((m) => m.type === 'magic' && m.kind === 'castle')) return { type: 'magic', kind: 'castle' };
  if (target !== null) return null;
  // Kennt ein Gegner das Gesuchte vermutlich? Dann die Karte wegzaubern.
  const item = wanted(view);
  const knownTree = memory.findIndex((m) => m === item);
  if (knownTree >= 0 && view.peeked[knownTree]!.some((s) => s !== seat) && moves.some((m) => m.type === 'magic' && m.kind === 'shuffle')) {
    return { type: 'magic', kind: 'shuffle' };
  }
  // Sonst zum unbekannten Baum, unter den noch niemand geschaut hat (und nahe am Schloss).
  const unknown = unknownTrees(view, memory);
  const options = moves.filter((m): m is Extract<WoodMove, { kind: 'tree' }> => m.type === 'magic' && m.kind === 'tree' && unknown.includes(m.tree));
  if (options.length === 0) return null;
  options.sort(
    (a, b) =>
      view.peeked[a.tree]!.length - view.peeked[b.tree]!.length ||
      DISTANCES[TREE_FIELDS[a.tree]!]![CASTLE]! - DISTANCES[TREE_FIELDS[b.tree]!]![CASTLE]!,
  );
  return options[0]!;
}

export const woodBot: BotDefinition<WoodState, WoodMove> = {
  id: 'whisper-wood',
  name: 'Merkfant',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    const moves = legalMoves(view, seat);
    if (moves.length === 1) return moves[0]!;
    const memory = remembered(view, seat, level);

    if (view.phase === 'guess') {
      const target = targetTree(view, memory);
      if (target !== null) return { type: 'guess', tree: target };
      const pool = candidates(view, memory);
      // Raten lohnt nur, wenn wenig in Frage kommt (oder ein falscher Tipp nichts kostet).
      if (pool.length > 0 && (pool.length <= 2 || !view.wrongToVillage)) return { type: 'guess', tree: rng.pick(pool) };
      return { type: 'wait' };
    }

    if (level === 'easy' && rng.chance(0.2)) {
      const steps = moves.filter((m) => m.type === 'step' && m.to !== CASTLE);
      return steps.length > 0 ? rng.pick(steps) : rng.pick(moves);
    }
    if (isDouble(view)) {
      const magic = chooseMagic(view, seat, memory, moves);
      if (magic) return magic;
    }
    return bestStep(view, seat, memory, rng) ?? moves[0]!;
  },
};
