import { createRun, openNodes, runApplyMove, runPlayerView, type RunState } from '@brett-und-blatt/abenteuer';
import type { GameMessage } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { eggCast } from '../src/scene/egg-cast';

const game = (gameId: string, view: unknown) => ({ gameId, view }) as GameMessage;
const start = () => createRun({ players: [{ hero: 'bear' }, { hero: 'fox' }] }, 'vr');

describe('Drachenei-Figuren auf dem VR-Tisch', () => {
  it('stellt auf dem Weg die Helden links auf', () => {
    const cast = eggCast(game('dragon-egg', runPlayerView(start(), 0)));
    expect(cast.map((c) => c.id)).toEqual(['bear', 'fox']);
    expect(cast.every((c) => c.x < 0)).toBe(true);
  });

  it('stellt in der Begegnung die Gegenüber rechts dazu, auch in der Quiz-Fassung', () => {
    let state: RunState = start();
    const node = openNodes(state)[0]!.id;
    state = runApplyMove(state, 0, { type: 'vote', node }).state;
    state = runApplyMove(state, 1, { type: 'vote', node }).state;
    const view = runPlayerView(state, 0);
    const cast = eggCast(game('quiz-dragon-egg', { inner: view, quiz: {} }));
    expect(view.phase.kind).toBe('encounter');
    expect(cast.filter((c) => c.x > 0).length).toBeGreaterThan(0);
    expect(cast).toEqual(eggCast(game('dragon-egg', view)));
  });

  it('bleibt bei anderen Spielen leer', () => {
    expect(eggCast(game('tic-tac-toe', {}))).toEqual([]);
  });
});
