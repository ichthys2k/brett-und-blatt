/** „Rest beanspruchen“ (#2394): nur bei sicheren Reststichen, Wertung wie beim Ausspielen. */
import { cardId, Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { createSkatDeck, gameModule, type SkatMove, type SkatState } from '../src';

const rich = (state: SkatState, over: Partial<SkatState>): SkatState => ({ ...state, ...over });

describe('Rest beanspruchen', () => {
  const base = gameModule.setup(3, {}, 'rest');
  // Alle vier Buben, Kreuz lückenlos von oben und Pik-Ass-Zehn: sicher alle zehn Stiche.
  const sure = [cardId('C', 11), cardId('S', 11), cardId('H', 11), cardId('D', 11), cardId('C', 1), cardId('C', 10), cardId('C', 13), cardId('C', 12), cardId('S', 1), cardId('S', 10)];
  const rest = createSkatDeck().filter((c) => !sure.includes(c));
  const [vh, mh, hh] = base.activeSeats as [number, number, number];
  const state = rich(base, {
    phase: 'play',
    declarerSeat: vh,
    declaration: { gameType: 'grand' },
    highestBid: 18,
    leaderSeat: vh,
    hands: { [vh]: sure, [mh]: rest.slice(0, 10), [hh]: rest.slice(10, 20) },
    skat: rest.slice(20),
  });
  const claims = (s: SkatState, seat: number) => gameModule.legalMoves(s, seat).some((m: SkatMove) => m.type === 'claimRest');

  it('wird mit sicherem Blatt angeboten und gibt alle Stiche', () => {
    expect(claims(state, vh)).toBe(true);
    const next = gameModule.applyMove(state, vh, { type: 'claimRest' }).state;
    expect(next.completedTricks.map((t) => t.winner)).toEqual(Array(10).fill(vh));
    expect(next.phase).toBe('roundOver');
  });

  it('wird nicht angeboten, wenn noch eine höhere Karte unbekannt ist', () => {
    const open = sure.map((c) => (c === cardId('C', 11) ? rest.find((r) => r === cardId('S', 7))! : c));
    expect(claims(rich(state, { hands: { ...state.hands, [vh]: open } }), vh)).toBe(false);
  });

  it('gibt es beim Null nicht', () => {
    expect(claims(rich(state, { declaration: { gameType: 'null' } }), vh)).toBe(false);
  });
});

describe('Rest beanspruchen – zufällige Partien', () => {
  it('wird nur angeboten, wenn danach jeder Stich dem Platz gehört', () => {
    let seen = 0;
    for (let game = 0; game < 400; game++) {
      const rng = Rng.fromSeed(`rest-${game}`);
      let state = gameModule.setup(3, { rounds: '3' }, `rest-${game}`);
      for (let turn = 0; turn < 200 && gameModule.result(state) === null; turn++) {
        const seat = gameModule.currentPlayers(state)[0] as number;
        const moves = gameModule.legalMoves(state, seat);
        const claim = moves.find((m) => m.type === 'claimRest');
        if (claim) {
          seen++;
          // Auch gegen zufälliges Abwerfen: die restlichen Stiche von Hand ausspielen.
          let manual = state;
          while (manual.phase === 'play') {
            const actor = gameModule.currentPlayers(manual)[0] as number;
            const plays = gameModule.legalMoves(manual, actor).filter((m) => m.type === 'play');
            const next = gameModule.legalMoves(manual, actor).find((m) => m.type === 'claimRest');
            const move = actor === seat && next ? next : actor === seat ? plays[0]! : rng.pick(plays);
            manual = gameModule.applyMove(manual, actor, move).state;
          }
          const auto = gameModule.applyMove(state, seat, claim).state;
          expect(auto.completedTricks.slice(state.completedTricks.length).every((t) => t.winner === seat)).toBe(true);
          expect(manual.completedTricks.slice(state.completedTricks.length).every((t) => t.winner === seat)).toBe(true);
          expect(auto.scores).toEqual(manual.scores);
          state = auto;
          continue;
        }
        // Reizen nicht ewig treiben: meist die ersten Züge.
        state = gameModule.applyMove(state, seat, rng.pick(moves.slice(0, state.phase === 'bidding' ? 2 : moves.length))).state;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
