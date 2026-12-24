import { cardId, Rng, type CardId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src/index.js';
import { applyMove, callableSuits, createSchafkopfDeck, legalMoves, playerView, sampleHidden, setup, type SchafkopfState } from '../src/rules.js';

const c = (s: 'C' | 'S' | 'H' | 'D', r: number) => cardId(s, r as never);

function step(state: SchafkopfState, actor: number, move: Parameters<typeof applyMove>[2]): SchafkopfState {
  return applyMove(state, actor, move).state;
}

/** Sauspiel: Platz 1 ruft auf Gras (S), Platz 3 hält die Gras-Sau. */
function doublingState(options: Record<string, string> = {}): SchafkopfState {
  let s = setup(4, options, 'dbl');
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
    expect(legalMoves(s, 3).map((m) => m.type)).toEqual(['skipDoubling']);
    expect(legalMoves(s, 0).map((m) => m.type)).toEqual(['double', 'skipDoubling']);
    expect(gameModule.isLegal!(s, 1, { type: 'double' })).toBe(false);
    expect(gameModule.isLegal!(s, 3, { type: 'double' })).toBe(false);
  });

  it('gefragt werden alle außer dem Spieler, damit die Runde den Partner nicht verrät', () => {
    let s = doublingState();
    expect(gameModule.currentPlayers(s)).toEqual([0, 2, 3]);
    s = step(s, 3, { type: 'skipDoubling' });
    expect(gameModule.currentPlayers(s)).toEqual([0, 2]);
    expect(s.phase).toBe('doubling');
    expect(s.multiplier).toBe(1);
  });

  it('Ein „Nein“ beendet das Fenster nicht für die anderen', () => {
    let s = doublingState();
    s = step(s, 0, { type: 'skipDoubling' });
    expect(s.phase).toBe('doubling');
    expect(legalMoves(s, 2).length).toBe(2);
    s = step(s, 2, { type: 'skipDoubling' });
    expect(s.phase).toBe('doubling');
    s = step(s, 3, { type: 'skipDoubling' });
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

  it('vorher begonnene Partien (ohne die verborgene Option) fragen in der Stoß-Runde wie bisher nur die Gegenpartei', () => {
    let s = doublingState({ ...gameModule.savedOptions });
    expect(gameModule.currentPlayers(s)).toEqual([0, 2]);
    for (const p of [0, 2]) s = step(s, p, { type: 'skipDoubling' });
    expect(s.phase).toBe('play');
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

describe('Laufende und Schwarz in der Wertung (SPL-4-8)', () => {
  /** Fertiges Spiel aus erfundenen Stichen: Platz 0 spielt, Ausgang über Augen und Stichsieger. */
  function finished(contract: SchafkopfState['contract'], declarerHand: CardId[], declarerEyes: number, partyTricks: number, partner: number | null = null): SchafkopfState {
    const s = setup(4, {}, 'wertung');
    const rest = createSchafkopfDeck(s.sheet).filter((x) => !declarerHand.includes(x));
    const initialHands = { 0: declarerHand, 1: rest.slice(0, 8), 2: rest.slice(8, 16), 3: rest.slice(16, 24) };
    const tricks = Array.from({ length: 7 }, (_, i) => ({ winner: i < partyTricks ? 0 : 1, cards: [], points: 0 }));
    const state = {
      ...s,
      phase: 'play',
      contract,
      declarerSeat: 0,
      partnerSeat: partner,
      initialHands,
      multiplier: 1,
      declarerEyes,
      opponentEyes: 120 - declarerEyes,
      completedTricks: tricks,
      currentTrick: [],
      leaderSeat: 0,
      hands: { 0: [c('H', 7)], 1: [c('H', 8)], 2: [c('H', 9)], 3: [c('H', 10)] },
    } as SchafkopfState;
    // Letzter Stich: Herz-Zehn von Platz 3 sticht im Solo/Sauspiel (Herz Trumpf) nur, wenn nichts Höheres liegt.
    let t = state;
    const winner = partyTricks > 7 ? 0 : 3;
    t = { ...t, hands: { 0: [winner === 0 ? c('C', 12) : c('H', 7)], 1: [c('H', 8)], 2: [c('H', 9)], 3: [c('H', 10)] } };
    for (const p of [0, 1, 2, 3]) t = applyMove(t, p, { type: 'play', card: t.hands[p]![0]! }).state;
    return t;
  }
  const solo = { gameType: 'solo' as const, trumpSuit: 'H' as const };

  it('drei Laufende „mit“ im Herz-Solo zählen 3 × 10 dazu', () => {
    const hand = [c('C', 12), c('S', 12), c('H', 12), c('C', 1), c('S', 1), c('D', 1), c('C', 10), c('S', 10)];
    const s = finished(solo, hand, 80, 4);
    const last = s.history.at(-1)!;
    expect(last.won).toBe(true);
    expect(last.laufende).toBe(3);
    expect(last.gamePoints).toBe(50 + 30);
    expect(last.scorePerPlayer[0]).toBe(240);
  });

  it('Laufende „ohne“: fehlen der Partei die drei höchsten Trümpfe, zählen sie ebenso', () => {
    const hand = [c('D', 12), c('C', 11), c('S', 11), c('H', 11), c('D', 11), c('H', 1), c('H', 10), c('H', 13)];
    const s = finished(solo, hand, 70, 4);
    expect(s.history.at(-1)!.laufende).toBe(3);
  });

  it('zwei Laufende zählen im Solo nicht, im Wenz schon', () => {
    const hand = [c('C', 12), c('S', 12), c('D', 12), c('C', 1), c('S', 1), c('D', 1), c('C', 10), c('S', 10)];
    expect(finished(solo, hand, 80, 4).history.at(-1)!.laufende).toBe(0);
    const wenzHand = [c('C', 11), c('S', 11), c('D', 11), c('C', 1), c('S', 1), c('D', 1), c('C', 10), c('S', 10)];
    expect(finished({ gameType: 'wenz' }, wenzHand, 80, 4).history.at(-1)!.laufende).toBe(2);
  });

  it('Sauspiel: Laufende von Spieler und Partner zusammen', () => {
    const hand = [c('C', 12), c('S', 12), c('D', 7), c('C', 7), c('S', 7), c('D', 8), c('C', 8), c('S', 8)];
    const s0 = finished({ gameType: 'sauspiel', calledSuit: 'S' }, hand, 70, 4, 2);
    // Ob Platz 2 die Herz-Ober hält, hängt von der erfundenen Verteilung ab; nachrechnen.
    const party = new Set([...hand, ...s0.initialHands[2]!]);
    const expected = party.has(c('H', 12)) ? (party.has(c('D', 12)) ? 4 : 3) : 0;
    expect(s0.history.at(-1)!.laufende).toBe(expected);
  });

  it('Schwarz: alle Stiche bringen Schneider und Schwarz', () => {
    const hand = [c('D', 12), c('D', 7), c('D', 8), c('D', 9), c('C', 7), c('C', 8), c('S', 7), c('S', 8)];
    const s = finished({ gameType: 'sauspiel', calledSuit: 'S' }, hand, 120, 8, null);
    const last = s.history.at(-1)!;
    expect(last.schneider).toBe(true);
    expect(last.schwarz).toBe(true);
    expect(last.gamePoints).toBe(10 + 10 + 10 + 10 * (last.laufende ?? 0));
  });
});

describe('Augen der Parteien in der Sicht', () => {
  /** Sauspiel aus `doublingState` im Stichspiel: ein Stich für den Spieler (10), einer für den verdeckten Partner (18). */
  function playState(patch: Partial<SchafkopfState> = {}): SchafkopfState {
    let s = doublingState();
    for (const p of [0, 2, 3]) s = step(s, p, { type: 'skipDoubling' });
    return {
      ...s,
      completedTricks: [
        { winner: 1, cards: [], points: 10 },
        { winner: 3, cards: [], points: 18 },
      ],
      declarerEyes: 28,
      opponentEyes: 0,
      ...patch,
    };
  }

  it('bleiben im Sauspiel verborgen, bis der Partner bekannt ist', () => {
    const s = playState();
    for (const seat of [0, 1, 2, 'spectator'] as const) {
      const v = playerView(s, seat);
      expect(v.partnerSeat).toBeNull();
      expect([v.declarerEyes, v.opponentEyes]).toEqual([0, 0]);
    }
    expect(playerView(s, 3).declarerEyes).toBe(28);
    expect(playerView(playState({ partnerRevealed: true }), 0).declarerEyes).toBe(28);
    expect(playerView(playState({ contract: { gameType: 'wenz' }, partnerSeat: null }), 0).declarerEyes).toBe(28);
  });

  it('die Stichprobe rechnet sie mit dem angenommenen Partner nach', () => {
    const s = playState();
    const view = playerView(s, 0);
    for (let i = 0; i < 10; i++) {
      const smp = sampleHidden(view, 0, Rng.fromSeed('e' + i));
      const partner = [0, 2, 3].find((p) => smp.hands[p]!.includes(c('S', 1)))!;
      expect(smp.declarerEyes).toBe(partner === 3 ? 28 : 10);
      expect(smp.declarerEyes + smp.opponentEyes).toBe(28);
      expect(playerView(smp, 0)).toEqual(view);
    }
  });
});

describe('Anspiel der Ruffarbe durch den Partner', () => {
  /** Platz 3 (Partner, hält die Gras-Sau) spielt aus. */
  function leadState(hand: CardId[], sheet: SchafkopfState['sheet'] = 'long'): SchafkopfState {
    let s = doublingState();
    for (const p of [0, 2, 3]) s = step(s, p, { type: 'skipDoubling' });
    return { ...s, sheet, leaderSeat: 3, currentTrick: [], hands: { ...s.hands, 3: hand } };
  }
  const cards = (s: SchafkopfState) => legalMoves(s, 3).flatMap((m) => (m.type === 'play' ? [m.card] : []));

  it('mit weniger als vier Karten der Farbe fällt die Sau, keine kleine Karte der Farbe', () => {
    const hand = [c('S', 1), c('S', 13), c('S', 10), c('H', 9), c('D', 10), c('C', 7)];
    const allowed = cards(leadState(hand));
    expect(allowed).toContain(c('S', 1));
    expect(allowed).not.toContain(c('S', 13));
    expect(allowed).not.toContain(c('S', 10));
    expect(allowed).toContain(c('H', 9));
    expect(allowed).toContain(c('C', 7));
  });

  it('ab vier Karten der Farbe ist Davonlaufen erlaubt', () => {
    const hand = [c('S', 1), c('S', 13), c('S', 10), c('S', 9), c('D', 10), c('C', 7)];
    expect(cards(leadState(hand)).sort()).toEqual([...hand].sort());
  });

  it('ist die Ruffarbe schon gespielt, ist die Farbe frei', () => {
    const hand = [c('S', 1), c('S', 13), c('H', 9)];
    expect(cards({ ...leadState(hand), calledSuitPlayed: true }).sort()).toEqual([...hand].sort());
  });
});

describe('Schneider', () => {
  it('die Gegenpartei ist mit 30 Augen schneiderfrei, die Spielerpartei erst mit 31', () => {
    const last = (declarerEyes: number, options: Record<string, string> = {}): SchafkopfState => {
      let s = doublingState(options);
      for (const p of gameModule.currentPlayers(s) as number[]) s = step(s, p, { type: 'skipDoubling' });
      const done = Array.from({ length: 7 }, (_, i) => ({ winner: i % 2 ? 1 : 0, cards: [], points: 0 }));
      s = { ...s, leaderSeat: 0, currentTrick: [], completedTricks: done, partnerRevealed: true, calledSuitPlayed: true, declarerEyes, opponentEyes: 120 - declarerEyes, hands: { 0: [c('D', 7)], 1: [c('D', 8)], 2: [c('D', 9)], 3: [c('H', 7)] } };
      for (const p of [0, 1, 2, 3]) s = step(s, p, { type: 'play', card: s.hands[p]![0]! });
      return s;
    };
    // Der letzte Stich (0 Augen) geht an Platz 3 (Herz ist Trumpf), also an die Spielerpartei.
    expect(last(90).history.at(-1)!.schneider).toBe(false);
    expect(last(91).history.at(-1)!.schneider).toBe(true);
    expect(last(30).history.at(-1)!.schneider).toBe(true);
    expect(last(31).history.at(-1)!.schneider).toBe(false);
    // Vorher begonnene Partien werten wie damals.
    expect(last(90, { ...gameModule.savedOptions }).history.at(-1)!.schneider).toBe(true);
  });
});
