import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { buildAttackDeck } from '../src/decks/attack';
import { gameModule } from '../src/index';
import { applyMove, launcherShot, LAUNCHER_MAX, legalMoves, setup } from '../src/rules';
import { describeMove } from '../src/describe';
import type { UnoCard, UnoCardType, UnoColor, UnoState } from '../src/types';

const card = (id: string, color: UnoColor, type: UnoCardType): UnoCard => ({ id, front: { color, type } });

/** 3 Plätze Werfer, Platz 0 am Zug, oben liegt Rot 5. */
function table(hand0: UnoCard[], opts: Partial<UnoState['options']> = {}, seed = 'w'): UnoState {
  const s = setup(3, Rng.fromSeed(seed), { variant: 'attack', stacking: 'off', ...opts });
  s.hands = [hand0, [card('x1', 'blue', '1'), card('x2', 'blue', '2')], [card('y1', 'blue', '3'), card('y2', 'blue', '4')]];
  s.discard = [card('top', 'red', '5')];
  s.activeColor = 'red';
  s.turn = 0;
  s.direction = 1;
  s.pendingDraw = 0;
  s.unoProtection = [false, false, false];
  return s;
}

const total = (s: UnoState) => s.hands.reduce((n, h) => n + h.length, 0) + s.stock.length + s.discard.length;

describe('Eins! Werfer (#1038)', () => {
  it('Kartensatz: 112 Karten ohne 0, mit Drück 2, Handtausch, Alle drücken und Dauerfeuer', () => {
    const deck = buildAttackDeck();
    expect(deck).toHaveLength(112);
    expect(deck.some((c) => c.front.type === '0')).toBe(false);
    const count = (t: UnoCardType) => deck.filter((c) => c.front.type === t).length;
    expect([count('hit2'), count('tradeHands'), count('discardAll'), count('wildAllHit'), count('wildHitFire'), count('wild')]).toEqual([8, 4, 4, 2, 2, 4]);
  });

  it('Werfer: meist leer, sonst 1 bis 12 Karten, im Mittel etwa 3', () => {
    const rng = Rng.fromSeed('werfer');
    const shots = Array.from({ length: 20000 }, () => launcherShot(rng));
    const fired = shots.filter((n) => n > 0);
    expect(fired.length / shots.length).toBeGreaterThan(0.27);
    expect(fired.length / shots.length).toBeLessThan(0.33);
    expect(Math.max(...shots)).toBeLessThanOrEqual(LAUNCHER_MAX);
    const mean = fired.reduce((a, b) => a + b, 0) / fired.length;
    expect(mean).toBeGreaterThan(2.5);
    expect(mean).toBeLessThan(3.5);
  });

  it('Drücken beendet den Zug immer, egal ob Karten kommen', () => {
    for (let i = 0; i < 30; i++) {
      const s = table([card('a', 'green', '1'), card('b', 'green', '2')], {}, `d${i}`);
      const before = total(s);
      const r = applyMove(s, 0, { type: 'draw' });
      const launcher = r.events.find((e) => e.type === 'launcher') as unknown as { count: number; presses: number };
      expect(launcher.presses).toBe(1);
      expect(r.state.hands[0]).toHaveLength(2 + launcher.count);
      expect(r.state.turn).toBe(1);
      expect(r.state.hasDrawn).toBe(false);
      expect(r.state.lastAction?.kind).toBe('launcher');
      expect(total(r.state)).toBe(before);
    }
  });

  it('Zugtext spricht vom Werfer', () => {
    const s = table([card('a', 'green', '1')]);
    expect(describeMove(s, { type: 'draw' })).toBe('Auf den Werfer drücken');
  });

  it('Drück 2 Mal: der Nächste drückt zweimal und setzt aus', () => {
    const s = table([card('a', 'red', 'hit2'), card('b', 'green', '2')]);
    const r = applyMove(s, 0, { type: 'play', cardId: 'a' });
    const launcher = r.events.find((e) => e.type === 'launcher') as unknown as { player: number; presses: number; count: number };
    expect(launcher).toMatchObject({ player: 1, presses: 2 });
    expect(r.state.hands[1]).toHaveLength(2 + launcher.count);
    expect(r.state.turn).toBe(2);
  });

  it('Drück 2 Mal gestapelt: wer nicht weiterlegt, drückt alle auf einmal', () => {
    const s = table([card('a', 'red', 'hit2'), card('b', 'green', '2')], { stacking: 'same' });
    s.hands[1] = [card('h', 'blue', 'hit2'), card('x', 'blue', '9')];
    const r1 = applyMove(s, 0, { type: 'play', cardId: 'a' });
    expect(r1.state.pendingDraw).toBe(2);
    const r2 = applyMove(r1.state, 1, { type: 'play', cardId: 'h' });
    expect(r2.state.pendingDraw).toBe(4);
    expect(describeMove(r2.state, { type: 'draw' })).toBe('4 × auf den Werfer drücken');
    const r3 = applyMove(r2.state, 2, { type: 'draw' });
    expect((r3.events.find((e) => e.type === 'launcher') as unknown as { presses: number }).presses).toBe(4);
    expect(r3.state.pendingDraw).toBe(0);
    expect(r3.state.turn).toBe(0);
  });

  it('Joker Alle drücken: alle anderen drücken einmal, danach normal weiter', () => {
    const s = table([card('a', 'wild', 'wildAllHit'), card('b', 'green', '2')]);
    const r = applyMove(s, 0, { type: 'play', cardId: 'a', chosenColor: 'green' });
    const shots = r.events.filter((e) => e.type === 'launcher').map((e) => e.player);
    expect(shots).toEqual([1, 2]);
    expect(r.state.turn).toBe(1);
  });

  it('Joker Dauerfeuer: der Nächste drückt, bis Karten kommen, und setzt aus', () => {
    for (let i = 0; i < 20; i++) {
      const s = table([card('a', 'wild', 'wildHitFire'), card('b', 'green', '2')], {}, `f${i}`);
      const r = applyMove(s, 0, { type: 'play', cardId: 'a', chosenColor: 'red' });
      const launcher = r.events.find((e) => e.type === 'launcher') as unknown as { count: number };
      expect(launcher.count).toBeGreaterThan(0);
      expect(r.state.turn).toBe(2);
    }
  });

  it('Handtausch fragt nach dem Ziel und tauscht', () => {
    const s = table([card('a', 'red', 'tradeHands'), card('b', 'green', '2'), card('c', 'green', '3')]);
    expect(legalMoves(s, 0).filter((m) => m.type === 'play' && m.cardId === 'a').map((m) => m.type === 'play' && m.targetPlayer)).toEqual([1, 2]);
    const r = applyMove(s, 0, { type: 'play', cardId: 'a', targetPlayer: 2 });
    expect(r.state.hands[0].map((c) => c.id)).toEqual(['y1', 'y2']);
    expect(r.state.hands[2].map((c) => c.id)).toEqual(['b', 'c']);
  });

  it('Kein „Eins!“ gerufen: zweimal drücken statt zwei Karten', () => {
    const s = table([card('a', 'green', '1'), card('b', 'green', '2')]);
    s.hands[1] = [card('x1', 'blue', '1')];
    const r = applyMove(s, 0, { type: 'catchUno', target: 1 });
    expect(r.events.find((e) => e.type === 'launcher')).toMatchObject({ player: 1, presses: 2 });
  });

  it('Zufallspartien mit Werfer enden', () => {
    const rng = Rng.fromSeed('partie');
    for (let g = 0; g < 20; g++) {
      let s = gameModule.setup(2 + (g % 3), { variant: 'attack' }, `g${g}`);
      let i = 0;
      for (; i < 5000 && s.winner === null; i++) {
        const p = rng.pick(gameModule.currentPlayers(s) as number[]);
        s = gameModule.applyMove(s, p, rng.pick(gameModule.legalMoves(s, p))).state;
      }
      expect(s.winner).not.toBeNull();
    }
  });
});
