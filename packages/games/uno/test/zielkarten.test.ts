import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src/index';
import { applyMove, isLegal, legalMoves, setup } from '../src/rules';
import type { UnoCard, UnoCardType, UnoColor, UnoState } from '../src/types';

const card = (id: string, color: UnoColor, type: UnoCardType): UnoCard => ({ id, front: { color, type } });

/** 4 Plätze der Variante Nur Joker, Platz 0 am Zug. */
function table(hand0: UnoCard[], opts: Partial<UnoState['options']> = {}): UnoState {
  const s = setup(4, Rng.fromSeed('ziel'), { variant: 'all-wild', stacking: 'off', ...opts });
  s.hands = [
    hand0,
    [card('x1', 'wild', 'wild'), card('x2', 'wild', 'skip')],
    [card('y1', 'wild', 'wild'), card('y2', 'wild', 'skip'), card('y3', 'wild', 'reverse')],
    [card('z1', 'wild', 'wild')],
  ];
  s.discard = [card('top', 'wild', 'wild')];
  s.activeColor = 'red';
  s.turn = 0;
  s.direction = 1;
  s.pendingDraw = 0;
  s.unoProtection = [false, false, false, true];
  return s;
}

describe('Eins! gezielte Joker (Nur Joker)', () => {
  it('Joker Zieh 2 gezielt: der gewählte Spieler zieht 2, danach ist der Nächste dran', () => {
    const s = table([card('a', 'wild', 'wildTargetDraw2'), card('b', 'wild', 'wild'), card('c', 'wild', 'wild')]);
    const moves = legalMoves(s, 0).filter((m) => m.type === 'play' && m.cardId === 'a');
    // 4 Farben × 3 Ziele
    expect(moves).toHaveLength(12);
    expect(isLegal(s, 0, { type: 'play', cardId: 'a', chosenColor: 'blue' })).toBe(false);
    const stock = s.stock.length;
    const r = applyMove(s, 0, { type: 'play', cardId: 'a', chosenColor: 'blue', targetPlayer: 2 });
    expect(r.state.hands[2]).toHaveLength(5);
    expect(r.state.stock.length).toBe(stock - 2);
    expect(r.state.activeColor).toBe('blue');
    expect(r.state.turn).toBe(1);
    expect(r.events.some((e) => e.type === 'drewPenalty' && e.player === 2 && e.count === 2)).toBe(true);
  });

  it('Joker Handtausch: tauscht die Hand mit dem gewählten Spieler', () => {
    const s = table([card('a', 'wild', 'wildSwap'), card('b', 'wild', 'wild'), card('c', 'wild', 'wild'), card('d', 'wild', 'wild')]);
    const r = applyMove(s, 0, { type: 'play', cardId: 'a', chosenColor: 'green', targetPlayer: 3 });
    expect(r.state.hands[0].map((c) => c.id)).toEqual(['z1']);
    expect(r.state.hands[3].map((c) => c.id)).toEqual(['b', 'c', 'd']);
    expect(r.events.some((e) => e.type === 'swapHands')).toBe(true);
    expect(r.state.turn).toBe(1);
  });

  it('gezielte Joker nicht zwischenwerfen, Tauschkarten nicht doppelt legen', () => {
    const s = table([card('a', 'wild', 'wildSwap'), card('b', 'wild', 'wildSwap'), card('c', 'wild', 'wild')]);
    expect(legalMoves(s, 0).some((m) => m.type === 'play' && m.cardId === 'a' && m.alsoCardId)).toBe(false);
    expect(isLegal(s, 0, { type: 'play', cardId: 'a', alsoCardId: 'b', chosenColor: 'red', targetPlayer: 1 })).toBe(false);
    const other = table([card('k', 'wild', 'wild')]);
    other.turn = 1;
    other.discard = [card('top', 'wild', 'wildSwap')];
    other.hands[0] = [card('a', 'wild', 'wildSwap'), card('c', 'wild', 'wild')];
    expect(legalMoves(other, 0).some((m) => m.type === 'jumpIn')).toBe(false);
    expect(isLegal(other, 0, { type: 'jumpIn', cardId: 'a' })).toBe(false);
  });

  it('7-0: zwei Siebenen tauschen nicht hin und zurück', () => {
    const s = table([card('a', 'red', '7'), card('b', 'red', '7'), card('c', 'red', '1')], { variant: 'classic', sevenZero: 'on' });
    s.discard = [card('top', 'red', '5')];
    expect(legalMoves(s, 0).some((m) => m.type === 'play' && m.alsoCardId)).toBe(false);
  });
});

describe('Eins! Standards je Variante', () => {
  it('„Nach Variante“: Keine Gnade stapelt aufsteigend und tauscht mit 7-0', () => {
    const defaults = Object.fromEntries((gameModule.options ?? []).map((o) => [o.id, o.default]));
    const nm = gameModule.setup(3, { ...defaults, variant: 'no-mercy' }, 'nm');
    expect(nm.options.stacking).toBe('progressive');
    expect(nm.options.sevenZero).toBe('on');
    expect(nm.options.mercyLimit).toBe(25);
    const classic = gameModule.setup(3, defaults, 'kl');
    expect(classic.options.stacking).toBe('same');
    expect(classic.options.sevenZero).toBe('off');
  });

  it('ausdrückliche Wahl gilt auch bei Keine Gnade', () => {
    const nm = gameModule.setup(3, { variant: 'no-mercy', stacking: 'off', sevenZero: 'off' }, 'nm');
    expect(nm.options.stacking).toBe('off');
    expect(nm.options.sevenZero).toBe('off');
  });
});
