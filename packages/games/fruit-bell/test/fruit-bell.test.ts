import { describe, expect, it, test } from 'vitest';
import { Rng, computeBotMove } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { gameModule } from '../src';
import {
  CARDS_PER_FRUIT,
  COLLECT_PAUSE_MS,
  DECK_SIZE,
  FRUITS,
  TEMPOS,
  applyMove,
  cardCounts,
  currentPlayers,
  face,
  hitFruit,
  isLegal,
  legalMoves,
  playerView,
  result,
  setup,
  signRange,
  systemDelayMs,
  tops,
  type FruitBellMove,
  type FruitBellState,
} from '../src/rules';

describe('fruit-bell: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule)) test(check.name, check.run, 120_000);
});

/** Karte mit Sorte und Anzahl suchen (die erste passende id). */
function card(fruit: number, count: number, skip = 0): number {
  const found = Array.from({ length: DECK_SIZE }, (_, c) => c).filter((c) => face(c).fruit === fruit && face(c).count === count);
  return found[skip]!;
}

/** Spielstand mit festen offenen Karten, Rest wie verteilt. */
function withTops(state: FruitBellState, topCards: (number | null)[]): FruitBellState {
  const used = new Set(topCards.filter((c): c is number => c !== null));
  const rest = Array.from({ length: DECK_SIZE }, (_, c) => c).filter((c) => !used.has(c));
  const down = state.down.map(() => [] as number[]);
  rest.forEach((c, i) => down[i % state.seats]!.push(c));
  return { ...state, down, up: topCards.map((c) => (c === null ? [] : [c])), lastChange: 'flip', epoch: 3 };
}

const ring = (seen: number): FruitBellMove => ({ type: 'ring', seen });
const flip: FruitBellMove = { type: 'flip' };

describe('fruit-bell: Karten', () => {
  it('56 Karten, je Sorte 14 mit 5/3/3/2/1 Karten zu 1–5 Früchten', () => {
    expect(DECK_SIZE).toBe(56);
    for (let f = 0; f < FRUITS.length; f++) {
      const counts = Array.from({ length: DECK_SIZE }, (_, c) => face(c)).filter((x) => x.fruit === f).map((x) => x.count);
      expect(counts).toHaveLength(CARDS_PER_FRUIT);
      expect([1, 2, 3, 4, 5].map((n) => counts.filter((x) => x === n).length)).toEqual([5, 3, 3, 2, 1]);
    }
  });

  it('verteilt alle Karten verdeckt', () => {
    for (const seats of [2, 3, 4, 5, 6]) {
      const s = setup(seats, {}, `deal-${seats}`);
      expect(s.down.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: DECK_SIZE }, (_, i) => i));
      expect(Math.max(...s.down.map((d) => d.length)) - Math.min(...s.down.map((d) => d.length))).toBeLessThanOrEqual(1);
      expect(s.up.every((u) => u.length === 0)).toBe(true);
    }
  });
});

describe('fruit-bell: Treffer erkennen', () => {
  const base = setup(3, {}, 'hit');
  it('genau fünf einer Sorte', () => {
    expect(hitFruit(base, [card(0, 2), card(0, 3), card(1, 1)])).toBe(0);
    expect(hitFruit(base, [card(1, 5), null, card(2, 2)])).toBe(1);
  });
  it('vier oder sechs zählen nicht', () => {
    expect(hitFruit(base, [card(0, 2), card(0, 2, 1), card(1, 1)])).toBeNull();
    expect(hitFruit(base, [card(0, 3), card(0, 3, 1), card(1, 1)])).toBeNull();
  });
  it('Marktschild: die Zielzahl entscheidet', () => {
    const sign = { ...setup(3, { rule: 'sign' }, 'sign'), target: 7 };
    expect(hitFruit(sign, [card(2, 4), card(2, 3), card(1, 5)])).toBe(2);
    expect(hitFruit(sign, [card(1, 5), null, null])).toBeNull();
    for (let i = 0; i < 30; i++) {
      const t = setup(4, { rule: 'sign' }, `t${i}`).target;
      expect(t).toBeGreaterThanOrEqual(signRange(4)[0]);
      expect(t).toBeLessThanOrEqual(signRange(4)[1]);
    }
  });
  it('Paarglocke: zwei gleiche Karten', () => {
    const pair = setup(3, { rule: 'pair' }, 'pair');
    expect(hitFruit(pair, [card(3, 1), card(3, 1, 1), card(0, 5)])).toBe(3);
    expect(hitFruit(pair, [card(3, 1), card(3, 2), card(0, 5)])).toBeNull();
  });
});

describe('fruit-bell: Läuten', () => {
  it('Bots und Plätze sind nur bei einem Treffer am Zug', () => {
    const none = withTops(setup(3, {}, 'cp'), [card(0, 1), card(1, 1), card(2, 1)]);
    expect(currentPlayers(none)).toEqual(['system']);
    expect(legalMoves(none, 0)).toEqual([]);
    // Ohne Treffer darf man trotzdem läuten – es kostet nur.
    expect(isLegal(none, 0, ring(none.epoch))).toBe(true);
    const hit = withTops(setup(3, {}, 'cp'), [card(0, 2), card(0, 3), card(2, 1)]);
    expect(currentPlayers(hit)).toEqual([0, 1, 2, 'system']);
    expect(legalMoves(hit, 1)).toEqual([ring(hit.epoch)]);
  });

  it('richtig geläutet: alle offenen Karten unter den eigenen Stapel', () => {
    const s = withTops(setup(3, {}, 'win'), [card(0, 2), card(0, 3), card(2, 1)]);
    const before = s.down[1]!.length;
    const { state, events } = applyMove(s, 1, ring(s.epoch));
    expect(state.down[1]!.length).toBe(before + 3);
    expect(state.up.every((u) => u.length === 0)).toBe(true);
    expect(state.hits[1]).toBe(1);
    expect(state.lastChange).toBe('collect');
    expect(events.some((e) => e.type === 'rang')).toBe(true);
    // Die gewonnenen Karten liegen unten – als Nächstes kommt die alte oberste Karte.
    expect(state.down[1]!.at(-1)).toBe(s.down[1]!.at(-1));
  });

  it('zwei gleichzeitig: nur der erste gewinnt, der zweite ist zu spät (ohne Strafe)', () => {
    const s = withTops(setup(3, {}, 'race'), [card(0, 2), card(0, 3), card(2, 1)]);
    const first = applyMove(s, 0, ring(s.epoch)).state;
    expect(isLegal(first, 2, ring(s.epoch))).toBe(false);
    expect(() => applyMove(first, 2, ring(s.epoch))).toThrow();
  });

  it('Gnadenfenster: richtig auf der Lage vor der letzten Karte gilt', () => {
    const s = withTops(setup(2, {}, 'grace'), [card(0, 2), card(0, 3)]);
    const seen = s.epoch;
    const after = applyMove(s, 'system', flip).state;
    expect(after.epoch).toBe(seen + 1);
    expect(hitFruit(after, tops(after)) === null || after.prevHit).toBe(true);
    expect(after.prevHit).toBe(true);
    const { state } = applyMove(after, 1, ring(seen));
    expect(state.last?.ok).toBe(true);
    // Älter als eine Karte: zu spät.
    const later = applyMove(after, 'system', flip).state;
    expect(isLegal(later, 1, ring(seen))).toBe(false);
  });

  it('Strafe „Karte an jeden“', () => {
    const s = withTops(setup(4, {}, 'each'), [card(0, 1), card(1, 1), card(2, 1), card(3, 1)]);
    const { state, events } = applyMove(s, 0, ring(s.epoch));
    expect(cardCounts(state)[0]).toBe(cardCounts(s)[0]! - 3);
    for (const seat of [1, 2, 3]) expect(cardCounts(state)[seat]).toBe(cardCounts(s)[seat]! + 1);
    expect(state.mistakes[0]).toBe(1);
    expect(events.some((e) => e.type === 'falseAlarm')).toBe(true);
    // Die offenen Karten bleiben liegen.
    expect(tops(state)).toEqual(tops(s));
  });

  it('Strafe „in die Mitte“: der nächste Treffer bekommt den Topf', () => {
    const s = withTops(setup(3, { penalty: 'pot' }, 'pot'), [card(0, 1), card(1, 1), card(2, 1)]);
    const wrong = applyMove(s, 0, ring(s.epoch)).state;
    expect(wrong.pot).toHaveLength(1);
    const hit = { ...wrong, up: [[card(0, 2)], [card(0, 3)], [card(2, 1)]], down: wrong.down };
    const won = applyMove(hit, 2, ring(hit.epoch)).state;
    expect(won.pot).toHaveLength(0);
    expect(won.last).toMatchObject({ seat: 2, ok: true, cards: 4 });
  });

  it('Strafe „aussetzen“: gesperrt bis zur nächsten Karte, keine Karten weg', () => {
    const s = withTops(setup(3, { penalty: 'lock' }, 'lock'), [card(0, 1), card(1, 1), card(2, 1)]);
    const wrong = applyMove(s, 0, ring(s.epoch)).state;
    expect(cardCounts(wrong)).toEqual(cardCounts(s));
    expect(wrong.locked[0]).toBe(true);
    expect(isLegal(wrong, 0, ring(wrong.epoch))).toBe(false);
    const next = applyMove(wrong, 'system', flip).state;
    expect(next.locked[0]).toBe(false);
  });
});

describe('fruit-bell: Ablauf', () => {
  it('deckt reihum auf und überspringt leere Stapel', () => {
    let s = setup(3, {}, 'order');
    s = { ...s, down: [s.down[0]!, [], s.down[2]!], up: [[], [card(0, 1)], []] };
    const a = applyMove(s, 'system', flip).state;
    expect(a.up[0]).toHaveLength(1);
    const b = applyMove(a, 'system', flip).state;
    expect(b.up[2]).toHaveLength(1);
    expect(b.up[1]).toEqual([card(0, 1)]);
  });

  it('Takt: Tempo je Option, nach einem Treffer eine Pause', () => {
    const s = withTops(setup(2, { tempo: 'fast' }, 'tempo'), [card(0, 2), card(0, 3)]);
    expect(systemDelayMs(s)).toBe(TEMPOS.fast);
    expect(systemDelayMs(applyMove(s, 0, ring(s.epoch)).state)).toBe(COLLECT_PAUSE_MS);
  });

  it('wer keine Karten mehr hat, scheidet aus; der Letzte gewinnt', () => {
    const s = setup(2, { length: '0' }, 'out');
    const lone = { ...s, down: [[], [...s.down[0]!.slice(1), ...s.down[1]!]], up: [[s.down[0]![0]!], []], lastChange: 'flip' as const };
    // Platz 0 hat nur noch seine offene Karte; Platz 1 läutet richtig oder falsch – egal: Wir lassen Platz 1 die offene Karte gewinnen.
    const hitState = { ...lone, up: [[card(1, 5)]], down: lone.down.map((d) => d.filter((c) => c !== card(1, 5))) };
    hitState.up = [[card(1, 5)], []];
    const { state } = applyMove(hitState, 1, ring(hitState.epoch));
    expect(state.outOrder).toEqual([0]);
    expect(state.phase).toBe('gameEnd');
    expect(result(state)).toEqual({ kind: 'win', winners: [1] });
  });

  it('endet nach der Spieldauer; es gewinnen die meisten Karten', () => {
    let s = setup(3, { length: '100' }, 'length');
    let guard = 0;
    while (s.phase === 'play' && guard++ < 1000) s = applyMove(s, 'system', flip).state;
    expect(s.phase).toBe('gameEnd');
    expect(s.flips).toBeGreaterThanOrEqual(100);
    expect(result(s)?.kind).toBe('win');
  });

  it('Stillstand: offene Stapel gehen gemischt zurück', () => {
    let s = setup(2, { length: '0' }, 'stall');
    let guard = 0;
    while (s.down.some((d) => d.length > 0) && guard++ < 100) s = applyMove(s, 'system', flip).state;
    expect(s.down.every((d) => d.length === 0)).toBe(true);
    const { state, events } = applyMove(s, 'system', flip);
    expect(events.some((e) => e.type === 'restock')).toBe(true);
    expect(cardCounts(state).reduce((a, b) => a + b)).toBe(DECK_SIZE);
  });

  it('Sicht verbirgt die verdeckten Stapel', () => {
    const s = withTops(setup(3, {}, 'view'), [card(0, 2), null, card(2, 1)]);
    const v = playerView(s, 0);
    expect(v).not.toHaveProperty('down');
    expect(v).not.toHaveProperty('rng');
    expect(v.players[0]).toEqual({ top: card(0, 2), up: 1, down: s.down[0]!.length });
  });
});

describe('fruit-bell: Bot', () => {
  it('läutet nur mit dem aktuellen Stand und reagiert je Stufe schneller', () => {
    const s = withTops(setup(4, {}, 'bot'), [card(0, 2), card(0, 3), card(2, 1), card(3, 1)]);
    const view = playerView(s, 1);
    const move = computeBotMove(gameModule, { gameId: 'fruit-bell', botId: 'kraemer', level: 'hard', seat: 1, view, seed: 'b', timeBudgetMs: 50 });
    expect(move).toEqual(ring(s.epoch));
    const bot = gameModule.bots[0]!;
    const avg = (level: 'easy' | 'medium' | 'hard') => {
      let sum = 0;
      for (let i = 0; i < 200; i++) sum += bot.delayMs!({ view, seat: 1, level, move: ring(s.epoch), rng: Rng.fromSeed(`d${i}`) });
      return sum / 200;
    };
    expect(avg('hard')).toBeLessThan(avg('medium'));
    expect(avg('medium')).toBeLessThan(avg('easy'));
    expect(avg('hard')).toBeLessThan(TEMPOS.normal);
  });
});
