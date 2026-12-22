import { botMove, createEncounter, playerView, applyMove, type EncounterEvent } from '@brett-und-blatt/abenteuer';
import { describe, expect, it } from 'vitest';
import { applyEvent, eventDuration, eventText } from '../src/ui/playback';

describe('Wiedergabe', () => {
  it('führt den Anzeigestand Ereignis für Ereignis auf denselben Stand wie die Sicht', () => {
    for (const seats of [1, 2, 4]) {
      let state = createEncounter({ players: Array.from({ length: seats }, () => ({ hero: 'bear' as const })) }, `wiedergabe-${seats}`).state;
      while (!state.outcome) {
        const seat = state.players.findIndex((p) => !p.out && !p.ready);
        const before = playerView(state, seat);
        const step = applyMove(state, seat, botMove(before));
        state = step.state;
        const after = playerView(state, seat);
        let shown = before;
        for (const event of step.events as EncounterEvent[]) {
          expect(eventDuration(event)).toBeGreaterThanOrEqual(0);
          expect(eventText(event, after, (s) => `Platz ${s + 1}`)).toMatch(/\.|!$/);
          shown = applyEvent(shown, event, after);
        }
        expect(shown.players.map((p) => [p.courage, p.out])).toEqual(after.players.map((p) => [p.courage, p.out]));
        expect(shown.foes.map((f) => [f.grummel, f.intent])).toEqual(after.foes.map((f) => [f.grummel, f.intent]));
      }
    }
  });

  it('verträgt Ereignisse, die zu einer Begegnung mit mehr Gegenübern gehören', () => {
    const view = (seats: number) => playerView(createEncounter({ players: Array.from({ length: seats }, () => ({ hero: 'bear' as const })) }, 'wechsel').state, 0);
    const small = view(1);
    const big = view(4);
    expect(big.foes.length).toBeGreaterThan(small.foes.length);
    expect(applyEvent(small, { type: 'round', round: 2 }, big).round).toBe(2);
  });
});
