/** Ansagen und höheres Reizen: Die Oberfläche bietet genau an, was die Regeln erlauben. */
import { describe, expect, it } from 'vitest';
import { applyMove, legalMoves, playerView, setup, type SkatMove, type SkatState } from '../src/rules.js';
import { table } from '../src/tisch.js';
import { bidValues, declarableGames, declareChoices } from '../src/ui/choices.js';

const move = (state: SkatState, seat: number, m: SkatMove) => applyMove(state, seat, m).state;

/** Mittelhand sagt 18, Vorhand passt, Hinterhand passt: Mittelhand spielt. */
function toDeclare(hand: boolean): { state: SkatState; seat: number } {
  let state = setup(3, {}, 'ansagen');
  const [vh, mh, hh] = state.activeSeats as [number, number, number];
  state = move(state, mh, { type: 'bid', value: 18 });
  state = move(state, vh, { type: 'pass' });
  state = move(state, hh, { type: 'pass' });
  state = move(state, mh, hand ? { type: 'playHand' } : { type: 'takeSkat' });
  if (!hand) state = move(state, mh, legalMoves(state, mh)[0]!);
  return { state, seat: mh };
}

describe('Ansagen', () => {
  it('Handspiel: Schneider, Schwarz und Ouvert, Null nur mit Ouvert', () => {
    const { state, seat } = toDeclare(true);
    const moves = legalMoves(playerView(state, seat), seat);
    expect(declarableGames(moves)).toEqual(['grand', 'C', 'S', 'H', 'D', 'null']);
    expect(declareChoices(moves, 'grand').map((c) => c.id)).toEqual(['plain', 'schneider', 'schwarz', 'ouvert']);
    expect(declareChoices(moves, 'null').map((c) => c.id)).toEqual(['plain', 'ouvert']);
  });

  it('mit Skat: nur Null ouvert als Zusatz', () => {
    const { state, seat } = toDeclare(false);
    const moves = legalMoves(playerView(state, seat), seat);
    expect(declareChoices(moves, 'H').map((c) => c.id)).toEqual(['plain']);
    expect(declareChoices(moves, 'null').map((c) => c.id)).toEqual(['plain', 'ouvert']);
  });

  it('jede angebotene Ansage ist ein erlaubter Zug, keiner fehlt', () => {
    for (const hand of [true, false]) {
      const { state, seat } = toDeclare(hand);
      const moves = legalMoves(state, seat);
      const offered = declarableGames(moves).flatMap((g) => declareChoices(moves, g).map((c) => c.move));
      expect(offered).toHaveLength(moves.length);
      for (const m of offered) expect(moves).toContain(m);
    }
  });
});

describe('Reizen', () => {
  it('bietet alle erlaubten Werte an, voreingestellt den nächsten', () => {
    const state = setup(3, {}, 'reizen');
    const moves = legalMoves(state, state.activeSeats[1]!);
    expect(bidValues(moves).slice(0, 3)).toEqual([18, 20, 22]);
  });

  it('wer antwortet, bekommt keine Reizwerte', () => {
    let state = setup(3, {}, 'reizen');
    state = move(state, state.activeSeats[1]!, { type: 'bid', value: 24 });
    const moves = legalMoves(state, state.activeSeats[0]!);
    expect(bidValues(moves)).toEqual([]);
  });
});

describe('Ouvert am 3D-Tisch', () => {
  it('legt das Blatt des Alleinspielers für die Gegner offen', () => {
    const { state, seat } = toDeclare(true);
    const ouvert = declareChoices(legalMoves(state, seat), 'grand').find((c) => c.id === 'ouvert')!.move;
    const playing = move(state, seat, ouvert);
    const other = playing.activeSeats.find((s) => s !== seat)!;
    const spec = table(playerView(playing, other), [], other);
    expect(spec.objects.filter((o) => o.spot.zone === `hand-${seat}`)).toHaveLength(10);
  });
});
