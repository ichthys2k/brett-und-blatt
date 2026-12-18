import { cardId, Rng, type CardId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src/index.js';
import { applyMove, callableSuits, createSchafkopfDeck, legalMoves, playerView, sampleHidden, setup, type SchafkopfState } from '../src/rules.js';

const c = (s: 'C' | 'S' | 'H' | 'D', r: number) => cardId(s, r as never);

function step(state: SchafkopfState, actor: number, move: Parameters<typeof applyMove>[2]): SchafkopfState {
  return applyMove(state, actor, move).state;
}

/** Sauspiel: Platz 1 ruft auf Gras (S), Platz 3 hält die Gras-Sau. */
function doublingState(): SchafkopfState {
  let s = setup(4, {}, 'dbl');
  s.hands[1] = [c('S', 7), c('S', 8), c('H', 7), c('H', 8), c('D', 7), c('D', 8), c('D', 9), c('C', 9)];
  s.hands[3] = [c('S', 1), c('H', 9), c('H', 10), c('D', 10), c('C', 10), c('C', 7), c('C', 8), c('D', 13)];
  const rest = createSchafkopfDeck(s.sheet).filter((x) => !s.hands[1]!.includes(x) && !s.hands[3]!.includes(x));
  s.hands[0] = rest.slice(0, 8);
  s.hands[2] = rest.slice(8);
  s = step(s, 1, { type: 'wantToPlay', contractType: 'sauspiel' });
  for (const p of [2, 3, 0]) s = step(s, p, { type: 'pass' });
  s = step(s, 1, { type: 'declare', contract: { gameType: 'sauspiel', calledSuit: 'S' } });
  return s;
}

describe('Rufbare Säue (SPL-4-6, SPL-4-9)', () => {
  it('Ober und Unter zählen nicht als Farbkarte der Ruffarbe', () => {
    const hand = [c('C', 12), c('S', 7), c('S', 8), c('H', 7), c('H', 8), c('D', 7), c('D', 8), c('D', 9)];
    expect(callableSuits(hand).sort()).toEqual(['D', 'S']);
    const hand2 = [c('C', 11), c('S', 12), c('H', 7), c('H', 8), c('D', 11), c('D', 8), c('D', 9), c('S', 9)];
    expect(callableSuits(hand2).sort()).toEqual(['D', 'S']);
  });

  it('Sauspiel ohne rufbare Sau kann nicht angesagt werden', () => {
    const s = setup(4, {}, 'c');
    const first = (s.dealerSeat + 1) % 4;
    s.hands[first] = [c('C', 1), c('S', 1), c('D', 1), c('H', 7), c('H', 8), c('H', 9), c('H', 10), c('H', 11)];
    const types = legalMoves(s, first).map((m) => (m.type === 'wantToPlay' ? m.contractType : m.type));
    expect(types).not.toContain('sauspiel');
    expect(types).toContain('solo');
  });
});

describe('Stoßen (SPL-4-7)', () => {
  it('Spieler und Partner stoßen nicht, nur die Gegenpartei', () => {
    const s = doublingState();
    expect(s.phase).toBe('doubling');
    expect(s.partnerSeat).toBe(3);
    expect(legalMoves(s, 1)).toEqual([]);
    expect(legalMoves(s, 3)).toEqual([]);
    expect(legalMoves(s, 0).map((m) => m.type)).toEqual(['double', 'skipDoubling']);
    expect(gameModule.isLegal!(s, 1, { type: 'double' })).toBe(false);
  });

  it('Ein „Nein“ beendet das Fenster nicht für die anderen', () => {
    let s = doublingState();
    s = step(s, 0, { type: 'skipDoubling' });
    expect(s.phase).toBe('doubling');
    expect(legalMoves(s, 2).length).toBe(2);
    s = step(s, 2, { type: 'skipDoubling' });
    expect(s.phase).toBe('play');
    expect(s.multiplier).toBe(1);
  });

  it('Stoß, dann Retour durch den Spieler', () => {
    let s = doublingState();
    s = step(s, 2, { type: 'double' });
    expect(s.phase).toBe('doubling');
    expect(s.multiplier).toBe(2);
    expect(legalMoves(s, 0)).toEqual([]);
    expect(legalMoves(s, 1).map((m) => m.type)).toEqual(['double', 'skipDoubling']);
    s = step(s, 1, { type: 'double' });
    expect(s.phase).toBe('play');
    expect(s.multiplier).toBe(4);
  });

  it('Stoß ohne Retour geht ins Spiel', () => {
    let s = doublingState();
    s = step(s, 0, { type: 'double' });
    s = step(s, 1, { type: 'skipDoubling' });
    expect(s.phase).toBe('play');
    expect(s.multiplier).toBe(2);
  });

  it('ältere Spielstände ohne doublingDone laden weiter', () => {
    const s = doublingState();
    delete (s as { doublingDone?: number[] }).doublingDone;
    delete (s as { retour?: boolean }).retour;
    expect(legalMoves(s, 0).length).toBe(2);
  });
});

describe('Ramsch-Wertung (SPL-4-10)', () => {
  /** Sieben Stiche stehen, der letzte wird gespielt; `winner` gewinnt ihn mit dem Eichel-Zehner-Ersatz D10. */
  function ramschEnd(done: Array<[number, number]>, winner: number): SchafkopfState {
    let s = setup(4, { ifAllPass: 'ramsch' }, 'r');
    const low = [c('D', 7), c('D', 8), c('D', 9)];
    const hands: Record<number, CardId[]> = {};
    for (let p = 0; p < 4; p++) hands[p] = [p === winner ? c('D', 10) : low.pop()!];
    s = {
      ...s,
      phase: 'play',
      contract: { gameType: 'ramsch' },
      declarerSeat: null,
      partnerSeat: null,
      completedTricks: done.map(([w, points]) => ({ winner: w, cards: [], points })),
      currentTrick: [],
      leaderSeat: 0,
      hands,
    } as SchafkopfState;
    for (let k = 0; k < 4; k++) s = step(s, k, { type: 'play', card: hands[k]![0]! });
    return s;
  }
  const diffs = (s: SchafkopfState) => s.history.at(-1)!.scorePerPlayer;

  it('Durchmarsch gewinnt', () => {
    const s = ramschEnd(Array.from({ length: 7 }, () => [2, 17] as [number, number]), 2);
    // 7 x 17 + 10 = 129; ein Platz hat alles
    expect(s.phase).toBe('roundOver');
    expect(diffs(s)).toEqual({ 0: -10, 1: -10, 2: 30, 3: -10 });
  });

  it('Gleichstand: die Verlierer teilen sich den Verlust', () => {
    // Platz 0 und 1 je 60 Augen, Platz 3 gewinnt den letzten Stich (10 Augen) -> 0: 55, 1: 55 ... genau: 50/50/0/10 + Rest
    const s = ramschEnd([[0, 30], [0, 20], [1, 30], [1, 20], [0, 0], [1, 0], [3, 0]], 3);
    // 0: 50, 1: 50, 3: 10
    expect(diffs(s)).toEqual({ 0: -15, 1: -15, 2: 15, 3: 15 });
  });

  it('ein einzelner Verlierer zahlt 30', () => {
    const s = ramschEnd([[0, 30], [0, 20], [1, 10], [3, 5], [3, 5], [3, 0], [2, 0]], 2);
    expect(diffs(s)).toEqual({ 0: -30, 1: 10, 2: 10, 3: 10 });
  });
});

describe('sampleHidden Rufsau (SPL-4-5)', () => {
  it('die gerufene Sau liegt nie beim Spieler', () => {
    const s = doublingState();
    const view = playerView(s, 0);
    for (let i = 0; i < 30; i++) {
      const smp = sampleHidden(view, 0, new Rng(Rng.fromSeed('x' + i).state));
      expect(smp.hands[1]!.includes(c('S', 1))).toBe(false);
      const holders = [0, 2, 3].filter((p) => smp.hands[p]!.includes(c('S', 1)));
      expect(holders.length).toBe(1);
      const all = Object.values(smp.hands).flat() as CardId[];
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
