import { botMove, type EncounterEvent } from '@brett-und-blatt/abenteuer';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { applyEvent, eventDuration, eventText } from '../src/ui/playback';

describe('Wiedergabe', () => {
  it('führt den Anzeigestand Ereignis für Ereignis auf denselben Stand wie die Sicht', () => {
    for (const seats of [1, 2, 4]) {
      let state = gameModule.setup(seats, {}, `wiedergabe-${seats}`);
      while (!gameModule.result(state)) {
        const seat = gameModule.currentPlayers(state)[0] as number;
        const before = gameModule.playerView(state, seat);
        const step = gameModule.applyMove(state, seat, botMove(before));
        state = step.state;
        const after = gameModule.playerView(state, seat);
        let shown = before;
        for (const event of step.events as unknown as EncounterEvent[]) {
          expect(eventDuration(event)).toBeGreaterThanOrEqual(0);
          expect(eventText(event, after, (s) => `Platz ${s + 1}`)).toMatch(/\.|!$/);
          shown = applyEvent(shown, event, after);
        }
        expect(shown.players.map((p) => [p.courage, p.out])).toEqual(after.players.map((p) => [p.courage, p.out]));
        expect(shown.foes.map((f) => [f.grummel, f.intent])).toEqual(after.foes.map((f) => [f.grummel, f.intent]));
      }
    }
  });
});
