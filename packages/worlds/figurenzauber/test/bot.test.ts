import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { FZ_BOT_SKILL, TEST_MAP, botSee, botStep, cleanAction, freshMind, type FzBotMind, type FzRole, type FzView, type Vec3 } from '../src';

const NOW = 100_000;

/** Sicht eines Bots `b1` mit anderen an festen Plätzen. */
function view(role: FzRole, others: Record<string, Vec3>, you: Partial<FzView['you']> = {}, me: Vec3 = [0, 0, 8]): FzView {
  const players = Object.entries({ b1: me, ...others }).map(([id, pos]) => ({ id, state: 'alive' as const, pos, yaw: 0 }));
  return {
    map: TEST_MAP.id, phase: 'play', round: 1, until: NOW + 150_000, running: true, present: players.length, minPlayers: 4,
    you: { id: 'b1', state: 'alive', role, pos: me, ...you },
    players, bots: [{ id: 'b1', level: 'medium' }], revealed: {}, lanterns: [], seals: [], gateOpen: false, winches: [], winchLatches: false, doors: [],
  };
}

const rng = () => Rng.fromSeed('bot', 'test');
const ready = (mind: FzBotMind, v: FzView) => {
  mind.round = 1;
  mind.strikeAt = 0;
  // Erst sehen, nach der Reaktionszeit handeln.
  const first = botStep(mind, 'medium', v, TEST_MAP, NOW, 0, rng()).action;
  expect(first).toBeUndefined();
  return botStep(mind, 'medium', v, TEST_MAP, NOW + FZ_BOT_SKILL.medium.reactMs, 0, rng()).action;
};

describe('Computerspieler sind fair', () => {
  it('Verwandler: erst nach der Reaktionszeit, nie durch Wände, nie vor Zeugen', () => {
    expect(ready(freshMind(), view('verwandler', { m1: [1.5, 0, 8] }))).toEqual({ act: 'touch', target: 'm1' });
    // Die Querwand bei z = 0 verdeckt.
    expect(ready(freshMind(), view('verwandler', { m1: [0, 0, -1] }, {}, [0, 0, 1]))).toBeUndefined();
    expect(ready(freshMind(), view('verwandler', { m1: [1.5, 0, 8], m2: [8, 0, 8] }))).toBeUndefined();
    // Verbündete sind weder Ziel noch Zeugen.
    expect(ready(freshMind(), view('verwandler', { m1: [1.5, 0, 8], m2: [8, 0, 8] }, { allies: ['m2'] }))).toEqual({ act: 'touch', target: 'm1' });
  });

  it('Wächter: leuchtet nur auf wen er beim Zaubern gesehen hat', () => {
    const v = view('waechter', { m1: [3, 0, 8], m2: [-9, 0, 8] }, { lantern: { readyAt: 0 } });
    expect(ready(freshMind(), v)).toBeUndefined();
    const mind = freshMind(1);
    botSee(mind, 'hard', v, { kind: 'card', from: [3, 1, 8], to: [-9, 1, 8] }, NOW, rng());
    expect(Object.keys(mind.suspects)).toEqual(['m1']);
    expect(ready(mind, v)).toEqual({ act: 'lantern', target: 'm1' });
  });

  it('wer dicht beisammen steht, ist beim Zaubern nicht auseinanderzuhalten', () => {
    const mind = freshMind(1);
    botSee(mind, 'hard', view('gast', { m1: [3, 0, 8], m2: [3.5, 0, 8] }), { kind: 'card', from: [3, 1, 8], to: [0, 1, 8] }, NOW, rng());
    expect(mind.suspects).toEqual({});
  });

  it('Aktionen der Raumleitung aus Nachrichten: nur bekannte Stufen', () => {
    expect(cleanAction({ act: 'addBot', level: 'hard', x: 1 })).toEqual({ act: 'addBot', level: 'hard' });
    expect(cleanAction({ act: 'addBot', level: 'nightmare' })).toBeNull();
    expect(cleanAction({ act: 'removeBot', bot: 'b2' })).toEqual({ act: 'removeBot', bot: 'b2' });
  });
});
