/* Die Seite der Tüftelrätsel: Was die Musterlösungen tun, muss man auch antippen können. */
import { RIDDLES, act, runRiddle, startRiddle, type Action, type Point, type Session } from '@brett-und-blatt/tueftelraetsel';
import { describe, expect, it } from 'vitest';
import { bandFrom, choicesFor } from '../src/console/tueftel/logic';

/** Der Handgriff, wie ihn die Seite aus Tipps macht. */
function tapped(session: Session, action: Action): Action {
  if (action.do === 'place') {
    for (const field of ['filter', 'recipe'] as const) if (action[field]) expect(choicesFor(session.riddle, action.part)?.wares).toContain(action[field]);
    return action;
  }
  if (action.do !== 'belt') return action;
  const occupied = ([x, y]: Point) => session.site.owner[y * session.site.width + x] !== 0;
  const turns = [0, 1, 2, 3].map((turn) => bandFrom(action.path, occupied, turn, action.bridge === true)!);
  return action.end === undefined ? turns[0]! : turns.find((t) => t.end === action.end)!;
}

describe('Tüftelrätsel auf der Seite', () => {
  it.each(RIDDLES.map((r) => [r.id, r] as const))('%s lässt sich antippen und lösen', (_, riddle) => {
    for (const solution of riddle.solutions) {
      const session = startRiddle(riddle);
      for (const action of solution) expect(act(session, tapped(session, action))).toBeNull();
      expect(runRiddle(session).solved).toBe(true);
    }
  });

  it('macht aus Tipps auf Gebäude einen Anschluss', () => {
    const occupied = ([x]: Point) => x === 0 || x === 4;
    expect(bandFrom([[0, 1], [2, 1], [4, 1]], occupied, 0, false)).toEqual({ do: 'belt', path: [[1, 1], [2, 1], [3, 1]], end: 0 });
    expect(bandFrom([[0, 1]], occupied, 0, false)).toBeNull();
  });
});
