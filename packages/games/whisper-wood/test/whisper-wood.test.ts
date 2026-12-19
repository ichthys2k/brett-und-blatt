import { Rng, computeBotMove, encodeLearnOption, type BotLevel, type TermItem } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import {
  ADJACENCY,
  CASTLE,
  DISTANCES,
  HIDDEN,
  ITEMS,
  NODES,
  TREE_COUNT,
  TREE_FIELDS,
  VILLAGE,
  gameModule,
  itemClue,
  itemLabel,
  learningReport,
  reachable,
  remembered,
  wanted,
  type WoodMove,
  type WoodState,
} from '../src';

const apply = (state: WoodState, move: WoodMove) => gameModule.applyMove(state, state.turn, move);

/** Stand mit festen Würfeln, Platz 0 am Zug in der Ziehphase. */
function withDice(state: WoodState, dice: [number, number]): WoodState {
  return { ...state, dice, left: [...dice], phase: 'move' };
}

export function botGame(levels: BotLevel[], seed: string, botIds?: string[], options = {}) {
  let state = gameModule.setup(levels.length, options, seed);
  let step = 0;
  for (; !gameModule.result(state); step++) {
    const seat = state.turn;
    const move = computeBotMove(gameModule, {
      gameId: 'whisper-wood',
      botId: botIds?.[seat] ?? 'whisper-wood',
      level: levels[seat]!,
      seat,
      view: gameModule.playerView(state, seat),
      seed: `${seed}/${step}`,
      timeBudgetMs: 50,
    }) as WoodMove;
    state = gameModule.applyMove(state, seat, move).state;
  }
  return { result: gameModule.result(state), moves: step, state };
}

describe('Wegenetz', () => {
  it('hat 13 Baumfelder, Dorf und Schlosstor, alles zusammenhängend', () => {
    expect(TREE_COUNT).toBe(13);
    expect(new Set(TREE_FIELDS).size).toBe(13);
    expect(NODES[VILLAGE]!.kind).toBe('village');
    expect(NODES[CASTLE]!.kind).toBe('castle');
    for (const node of NODES) expect(DISTANCES[VILLAGE]![node.id]).toBeLessThan(Infinity);
    for (const field of TREE_FIELDS) expect(NODES[field]!.kind).toBe('path');
    // Jedes Feld hat mindestens zwei Nachbarn – man bleibt nie stecken.
    for (const list of ADJACENCY) expect(list.length).toBeGreaterThanOrEqual(2);
  });

  it('Wege ohne Umkehr: genau so weit, nicht zurück', () => {
    const [n] = ADJACENCY[VILLAGE]!;
    // Ein Schritt: genau die Nachbarn.
    expect(reachable(VILLAGE, 1)).toEqual([...ADJACENCY[VILLAGE]!].sort((a, b) => a - b));
    // Zwei Schritte führen nie zurück ins Dorf.
    expect(reachable(VILLAGE, 2)).not.toContain(VILLAGE);
    // Von einem Wegfeld mit zwei Nachbarn: zwei Schritte, keiner auf den Ausgang.
    expect(reachable(n!, 2)).not.toContain(n);
  });

  it('durch das Schlosstor zieht man nicht hindurch', () => {
    const [entry] = ADJACENCY[CASTLE]!;
    expect(reachable(entry!, 1)).toContain(CASTLE);
    // Mit zwei Schritten erreicht man vom einen Torweg den anderen nicht über das Tor.
    for (const other of ADJACENCY[CASTLE]!.filter((f) => f !== entry)) expect(reachable(entry!, 2)).not.toContain(other);
    expect(reachable(entry!, 2)).not.toContain(CASTLE);
  });
});

describe('Regeln', () => {
  it('Aufbau: Dinge unter den Bäumen, Wunschstapel, alle im Dorf', () => {
    const state = gameModule.setup(4, {}, 'x');
    expect([...state.trees].sort()).toEqual([...ITEMS].sort());
    expect(state.wishes).toHaveLength(13);
    expect(state.pos).toEqual([VILLAGE, VILLAGE, VILLAGE, VILLAGE]);
    expect(state.target).toBe(3);
    expect(state.wind).toBe(true);
    expect(gameModule.legalMoves(state, 0)).toEqual([{ type: 'roll' }]);
  });

  it('Würfeln, dann je Würfel ein Teilzug', () => {
    let state = gameModule.setup(2, {}, 'x');
    state = apply(state, { type: 'roll' }).state;
    expect(state.phase).toBe('move');
    expect(state.dice).not.toBeNull();
    state = withDice(state, [2, 3]);
    const steps = gameModule.legalMoves(state, 0).filter((m) => m.type === 'step');
    expect(new Set(steps.map((m) => (m.type === 'step' ? m.die : 0)))).toEqual(new Set([2, 3]));
    const first = steps.find((m) => m.type === 'step' && m.die === 2)!;
    state = apply(state, first).state;
    expect(state.left).toEqual([3]);
    expect(state.turn).toBe(0);
    const second = gameModule.legalMoves(state, 0).find((m) => m.type === 'step')!;
    state = apply(state, second).state;
    expect(state.turn).toBe(1);
    expect(state.phase).toBe('roll');
  });

  it('auf einem Baumfeld schaut man heimlich unter den Baum', () => {
    const tree = 4;
    const field = TREE_FIELDS[tree]!;
    const [before] = ADJACENCY[field]!;
    let state: WoodState = { ...gameModule.setup(2, {}, 'x'), pos: [before!, VILLAGE] };
    state = withDice(state, [1, 6]);
    const { state: after, events } = apply(state, { type: 'step', die: 1, to: field });
    expect(after.known[0]![tree]).toBe(state.trees[tree]);
    expect(after.peeked[tree]).toEqual([0]);
    expect(events.find((e) => e.type === 'peeked')?.item).toBe(state.trees[tree]);
    // Der andere sieht nur, dass geschaut wurde.
    expect(gameModule.playerView(after, 1).trees[tree]).toBeNull();
    expect(gameModule.playerView(after, 0).trees[tree]).toBe(state.trees[tree]);
    expect(gameModule.eventView!(events.find((e) => e.type === 'peeked')!, 1)).not.toHaveProperty('item');
  });

  it('auf einer fremden Figur: zurück ins Dorf', () => {
    const [a, b] = [TREE_FIELDS[0]!, ADJACENCY[TREE_FIELDS[0]!]![0]!];
    let state: WoodState = { ...gameModule.setup(2, {}, 'x'), pos: [b, a] };
    state = withDice(state, [1, 4]);
    state = apply(state, { type: 'step', die: 1, to: a }).state;
    expect(state.pos[1]).toBe(VILLAGE);
    expect(state.pos[0]).toBe(a);
  });

  it('Pasch: drei Zauber statt Ziehen', () => {
    let state = withDice(gameModule.setup(2, {}, 'x'), [3, 3]);
    const moves = gameModule.legalMoves(state, 0);
    expect(moves).toContainEqual({ type: 'magic', kind: 'castle' });
    expect(moves).toContainEqual({ type: 'magic', kind: 'shuffle' });
    expect(moves.filter((m) => m.type === 'magic' && m.kind === 'tree')).toHaveLength(13);
    // Kein Zauber ohne Pasch und nicht mehr nach dem ersten Teilzug.
    expect(gameModule.legalMoves(withDice(state, [3, 4]), 0).some((m) => m.type === 'magic')).toBe(false);

    const top = state.wishes[0];
    const shuffled = apply(state, { type: 'magic', kind: 'shuffle' }).state;
    expect(shuffled.wishes.at(-1)).toBe(top);
    expect(shuffled.turn).toBe(1);

    const tree = apply(state, { type: 'magic', kind: 'tree', tree: 7 }).state;
    expect(tree.pos[0]).toBe(TREE_FIELDS[7]);
    expect(tree.known[0]![7]).toBe(state.trees[7]);
    expect(tree.turn).toBe(1);

    state = apply(state, { type: 'magic', kind: 'castle' }).state;
    expect(state.pos[0]).toBe(CASTLE);
    expect(state.phase).toBe('guess');
    expect(state.turn).toBe(0);
  });

  it('Schloss: richtig gemeldet gibt die Karte, Wirbelwind tauscht zwei Bäume', () => {
    let state = { ...gameModule.setup(2, {}, 'x'), pos: [CASTLE, VILLAGE], phase: 'guess' as const };
    const item = wanted(state)!;
    const tree = state.trees.indexOf(item);
    // Platz 0 kennt einen anderen Baum – das Wissen wandert mit dem Wind.
    const other = (tree + 1) % 13;
    state = { ...state, known: [state.known[0]!.map((k, t) => (t === other ? state.trees[other]! : k)), state.known[1]!] };
    const { state: after, events } = apply(state, { type: 'guess', tree });
    expect(after.cards[0]).toEqual([item]);
    expect(after.found[tree]).toBe(true);
    expect(after.wishes).toHaveLength(12);
    expect(after.pos[0]).toBe(CASTLE);
    expect(after.turn).toBe(1);
    const wind = events.find((e) => e.type === 'wind');
    expect(wind).toBeDefined();
    const [a, b] = wind!.trees as [number, number];
    expect(after.found[a]).toBe(false);
    expect(after.trees[a]).toBe(state.trees[b]);
    // Was Platz 0 wusste, steht danach am neuen Platz des Baums.
    const knownIndex = after.known[0]!.findIndex((k, t) => k !== null && !after.found[t]);
    expect(after.trees[knownIndex]).toBe(after.known[0]![knownIndex]);
  });

  it('Schloss: falsch gemeldet – man sieht den Baum und muss ins Dorf (oder bleibt)', () => {
    const base = { ...gameModule.setup(2, {}, 'x'), pos: [CASTLE, VILLAGE], phase: 'guess' as const };
    const wrongTree = base.trees.findIndex((item) => item !== wanted(base));
    const after = apply(base, { type: 'guess', tree: wrongTree }).state;
    expect(after.pos[0]).toBe(VILLAGE);
    expect(after.known[0]![wrongTree]).toBe(base.trees[wrongTree]);
    expect(after.cards[0]).toEqual([]);
    const mild = apply({ ...base, wrongToVillage: false }, { type: 'guess', tree: wrongTree }).state;
    expect(mild.pos[0]).toBe(CASTLE);
  });

  it('wer ans Tor kommt, schickt den Wartenden ins Dorf', () => {
    const [entry] = ADJACENCY[CASTLE]!;
    let state: WoodState = { ...gameModule.setup(2, {}, 'x'), pos: [entry!, CASTLE] };
    state = withDice(state, [1, 5]);
    state = apply(state, { type: 'step', die: 1, to: CASTLE }).state;
    expect(state.pos[1]).toBe(VILLAGE);
    expect(state.phase).toBe('guess');
    // Am Tor verfällt der zweite Würfel.
    expect(state.left).toEqual([]);
    state = apply(state, { type: 'wait' }).state;
    expect(state.turn).toBe(1);
  });

  it('Sieg mit der Zielzahl', () => {
    let state: WoodState = { ...gameModule.setup(2, { target: '2' }, 'x'), pos: [CASTLE, VILLAGE], phase: 'guess' };
    state = { ...state, cards: [[state.wishes[5]!] as WoodState['cards'][number], []] };
    const tree = state.trees.indexOf(wanted(state)!);
    state = apply(state, { type: 'guess', tree }).state;
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0] });
  });

  it('Sichten: fremdes Wissen und Stapel verdeckt, Stichprobe passt', () => {
    let state = gameModule.setup(3, {}, 'x');
    state = apply(withDice(state, [3, 3]), { type: 'magic', kind: 'tree', tree: 2 }).state;
    const view = gameModule.playerView(state, 1);
    expect(view.known[0]!.every((k) => k === null)).toBe(true);
    expect(view.trees.every((t) => t === null)).toBe(true);
    expect(view.wishes.slice(1).every((w) => w === HIDDEN)).toBe(true);
    const own = gameModule.playerView(state, 0);
    expect(own.trees[2]).toBe(state.trees[2]);
    const sampled = gameModule.sampleHidden!(own, 0, Rng.fromSeed('s'));
    expect([...sampled.trees].sort()).toEqual([...ITEMS].sort());
    expect(gameModule.playerView(sampled, 0)).toEqual(own);
  });
});

describe('Bot „Merkfant“', () => {
  it('meldet, was er weiß, und vergisst auf leicht', () => {
    const base = { ...gameModule.setup(2, {}, 'x'), pos: [CASTLE, VILLAGE], phase: 'guess' as const };
    const tree = base.trees.indexOf(wanted(base)!);
    const knows = { ...base, known: [base.known[0]!.map((k, t) => (t === tree ? base.trees[t]! : k)), base.known[1]!], knownAt: [base.knownAt[0]!.map((k, t) => (t === tree ? 1 : k)), base.knownAt[1]!] };
    const move = computeBotMove(gameModule, { gameId: 'whisper-wood', botId: 'whisper-wood', level: 'hard', seat: 0, view: gameModule.playerView(knows, 0), seed: 'b', timeBudgetMs: 50 });
    expect(move).toEqual({ type: 'guess', tree });
    // Viele Runden später hat „leicht“ fast alles vergessen, „schwer“ nichts.
    const late = { ...knows, round: 50 };
    expect(remembered(gameModule.playerView(late, 0), 0, 'hard')[tree]).toBe(base.trees[tree]);
    let forgotten = 0;
    for (let t = 0; t < 13; t++) {
      const k = { ...late, knownAt: [late.knownAt[0]!.map(() => 1 + t), late.knownAt[1]!], known: [late.trees.slice(), late.known[1]!] };
      forgotten += remembered(gameModule.playerView(k as WoodState, 0), 0, 'easy').filter((m, i) => m === null && !k.found[i]).length;
    }
    expect(forgotten).toBeGreaterThan(13 * 13 * 0.8);
  });

  it('„schwer“ schlägt Zufall und „leicht“ deutlich', () => {
    let vsRandom = 0;
    let vsEasy = 0;
    const games = 30;
    for (let g = 0; g < games; g++) {
      const first = g % 2 === 0;
      const hard = first ? 0 : 1;
      const a = botGame(first ? ['hard', 'easy'] : ['easy', 'hard'], `z${g}`, first ? ['whisper-wood', 'random'] : ['random', 'whisper-wood']);
      if (a.result?.kind === 'win' && a.result.winners.includes(hard)) vsRandom++;
      const b = botGame(first ? ['hard', 'easy'] : ['easy', 'hard'], `e${g}`);
      if (b.result?.kind === 'win' && b.result.winners.includes(hard)) vsEasy++;
    }
    expect(vsRandom).toBeGreaterThan(games * 0.85);
    expect(vsEasy).toBeGreaterThan(games * 0.6);
  });

  it('spielt mit eigenem Lernstoff: 13 Dinge aus Stoff, ungesehene geheim in playerView, Meldung meldet Lernstand', () => {
    const items: TermItem[] = Array.from({ length: 13 }, (_, i) => ({
      kind: 'term',
      id: `wald:${i + 1}`,
      term: `Begriff ${i + 1}`,
      explanation: `Erklärung ${i + 1}`,
      taboo: [],
      hints: [],
    }));
    const lern = encodeLearnOption({ name: 'Waldwissen', kind: 'term', items });
    let state = gameModule.setup(2, { lern, target: '3' }, 'own-wood');

    expect(state.own).toBe('Waldwissen');
    expect(Object.keys(state.ownItems ?? {})).toHaveLength(13);

    // Vor jedem Blick ist in playerView nur die Erklärung der obersten Wunschkarte sichtbar, kein Begriff
    const topWish = wanted(state)!;
    const view0 = gameModule.playerView(state, 0);
    expect(Object.keys(view0.ownItems ?? {})).toEqual([topWish]);
    expect(view0.ownItems![topWish]!.label).toBe('');
    expect(itemClue(view0, topWish)).toBe(state.ownItems![topWish]!.clue);

    // Platz 0 meldet am Schlosstor den richtigen Baum -> gefunden, Begriff sichtbar, Lernstand sicher
    const rightTree = state.trees.indexOf(topWish);
    state = { ...state, pos: [CASTLE, VILLAGE], phase: 'guess', turn: 0 };
    state = gameModule.applyMove(state, 0, { type: 'guess', tree: rightTree }).state;
    const afterView = gameModule.playerView(state, 1);
    expect(itemLabel(afterView, topWish)).toBe(state.ownItems![topWish]!.label);
    expect(learningReport(state, 0)).toEqual([{ row: state.ownItems![topWish]!.row, sure: true }]);
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [2, 6] })) test(check.name, check.run);
});

describe('Zugvergleich unabhängig von der Schlüsselreihenfolge (Audit SPL-4-11)', () => {
  it('ein Zug mit umgekehrter Schlüsselreihenfolge gilt als erlaubt', () => {
    const state = gameModule.setup(2, {}, 'reihenfolge') as never;
    const seat = gameModule.currentPlayers(state)[0] as number;
    const moves = gameModule.legalMoves(state, seat) as Record<string, unknown>[];
    const move = moves.find((m) => Object.keys(m).length > 1) ?? moves[0]!;
    const reversed = Object.fromEntries(Object.entries(move).reverse());
    expect(() => gameModule.applyMove(state, seat, reversed as never)).not.toThrow();
  });
});
