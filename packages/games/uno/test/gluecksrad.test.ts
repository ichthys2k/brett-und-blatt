import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { buildSpinDeck } from '../src/decks/spin';
import { gameModule } from '../src/index';
import { applyMove, currentPlayers, isLegal, legalMoves, setup } from '../src/rules';
import { describeMove } from '../src/describe';
import { SPIN_FIELDS, type SpinField, type UnoCard, type UnoCardType, type UnoColor, type UnoState } from '../src/types';

const card = (id: string, color: UnoColor, type: UnoCardType, spin = false): UnoCard => ({
  id,
  front: { color, type, ...(spin ? { spin: true } : {}) },
});

/** 3 Plätze Glücksrad, Platz 0 am Zug, oben liegt Rot 5. */
function table(hand0: UnoCard[], seed = 'r'): UnoState {
  const s = setup(3, Rng.fromSeed(seed), { variant: 'spin', stacking: 'off' });
  s.hands = [hand0, [card('x1', 'blue', '1'), card('x2', 'blue', '2')], [card('y1', 'blue', '3'), card('y2', 'blue', '4'), card('y3', 'blue', '6')]];
  s.discard = [card('top', 'red', '5')];
  s.activeColor = 'red';
  s.turn = 0;
  s.direction = 1;
  s.unoProtection = [false, false, false];
  return s;
}

/** Spielt die Spin-Karte und dreht, bis das gewünschte Feld kommt (über verschiedene Seeds). */
function spinTo(field: SpinField, hand0: UnoCard[]): { before: UnoState; after: UnoState; events: { type: string }[] } {
  for (let i = 0; i < 400; i++) {
    const s = table(hand0, `s${i}`);
    const played = applyMove(s, 0, { type: 'play', cardId: 'sp' });
    const r = applyMove(played.state, 0, { type: 'spin' });
    if (r.events.some((e) => e.type === 'spinResult' && e.field === field)) return { before: played.state, after: r.state, events: r.events };
  }
  throw new Error(`Feld ${field} kam nicht`);
}

describe('Eins! Glücksrad (#1039)', () => {
  it('Kartensatz: 108 Karten, davon 24 Spin-Karten (je Farbe 1–5 und die 4 Joker)', () => {
    const deck = buildSpinDeck();
    expect(deck).toHaveLength(108);
    const spins = deck.filter((c) => c.front.spin);
    expect(spins).toHaveLength(24);
    expect(spins.filter((c) => c.front.type === 'wild')).toHaveLength(4);
    expect(new Set(spins.filter((c) => c.front.color !== 'wild').map((c) => `${c.front.color}${c.front.type}`)).size).toBe(20);
  });

  it('Spin-Karte legen: erst drehen, vorher geht nichts anderes', () => {
    const s = table([card('sp', 'red', '3', true), card('b', 'green', '2'), card('c', 'green', '4')]);
    const r = applyMove(s, 0, { type: 'play', cardId: 'sp' });
    expect(r.state.spinPending).toBe(0);
    expect(currentPlayers(r.state)).toEqual([0]);
    expect(legalMoves(r.state, 0)).toEqual([{ type: 'spin' }]);
    expect(isLegal(r.state, 0, { type: 'draw' })).toBe(false);
    expect(describeMove(r.state, { type: 'spin' })).toBe('Am Glücksrad drehen');
  });

  it('Alle Felder kommen vor, ungefähr gleich oft', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 500; i++) {
      const s = table([card('sp', 'red', '3', true), card('b', 'green', '2')], `v${i}`);
      const played = applyMove(s, 0, { type: 'play', cardId: 'sp' });
      const r = applyMove(played.state, 0, { type: 'spin' });
      const f = r.events.find((e) => e.type === 'spinResult')!.field as string;
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    for (const f of SPIN_FIELDS) {
      expect(counts.get(f) ?? 0).toBeGreaterThan(60);
      expect(counts.get(f) ?? 0).toBeLessThan(140);
    }
  });

  it('Farbe ziehen: der Dreher zieht, bis die Farbe des Abschnitts kommt', () => {
    const { after, events } = spinTo('colorDraw', [card('sp', 'red', '3', true), card('b', 'green', '2')]);
    const color = events.find((e) => e.type === 'spinResult')! as unknown as { color: UnoColor };
    const last = after.hands[0].at(-1)!;
    expect(last.front.color).toBe(color.color);
    expect(after.turn).toBe(1);
    expect(after.lastAction?.kind).toBe('spin');
  });

  it('Farbe abwerfen: nur eigene Farben wählbar, Karten kommen unter den Ablagestapel', () => {
    const hand = [card('sp', 'red', '3', true), card('b', 'green', '2'), card('c', 'green', '7'), card('d', 'yellow', '1')];
    const { after } = spinTo('colorDiscard', hand);
    expect(legalMoves(after, 0).map((m) => m.type === 'spinColor' && m.color).sort()).toEqual(['green', 'yellow']);
    const r = applyMove(after, 0, { type: 'spinColor', color: 'green' });
    expect(r.state.hands[0].map((c) => c.id)).toEqual(['d']);
    expect(r.state.discard.slice(0, 2).map((c) => c.id)).toEqual(['b', 'c']);
    expect(r.state.discard.at(-1)?.id).toBe('sp');
    expect(r.state.turn).toBe(1);
  });

  it('Farbe abwerfen mit der ganzen Hand gewinnt', () => {
    const { after } = spinTo('colorDiscard', [card('sp', 'red', '3', true), card('b', 'green', '2'), card('c', 'green', '7')]);
    const r = applyMove(after, 0, { type: 'spinColor', color: 'green' });
    expect(r.state.winner).toBe(0);
  });

  it('Joker-Farbe: der Dreher wählt und zieht bis zu ihr', () => {
    const { after } = spinTo('wildColorDraw', [card('sp', 'red', '3', true), card('b', 'green', '2')]);
    expect(legalMoves(after, 0)).toHaveLength(4);
    const r = applyMove(after, 0, { type: 'spinColor', color: 'blue' });
    expect(r.state.hands[0].at(-1)?.front.color).toBe('blue');
    expect(r.state.turn).toBe(1);
  });

  it('Handtausch: der Dreher wählt den Mitspieler', () => {
    const { after } = spinTo('swapHands', [card('sp', 'red', '3', true), card('b', 'green', '2'), card('c', 'green', '6')]);
    expect(legalMoves(after, 0)).toEqual([{ type: 'spinTarget', target: 1 }, { type: 'spinTarget', target: 2 }]);
    const r = applyMove(after, 0, { type: 'spinTarget', target: 1 });
    expect(r.state.hands[0].map((c) => c.id)).toEqual(['x1', 'x2']);
    expect(r.state.hands[1].map((c) => c.id)).toEqual(['b', 'c']);
  });

  it('Doppel-Dreh: jeder darf eine zweite Karte legen oder den Zug beenden; die nächste Spin-Karte beendet ihn', () => {
    const { after } = spinTo('doubleSpin', [card('sp', 'red', '3', true), card('b', 'green', '2')]);
    expect(after.doubleSpin).toBe(true);
    expect(after.turn).toBe(1);
    // Oben liegt Rot 3; damit Blau 1 passt, setzt der Test die Wunschfarbe.
    after.activeColor = 'blue';
    const r1 = applyMove(after, 1, { type: 'play', cardId: 'x1' });
    expect(r1.state.extraPlay).toBe(true);
    expect(r1.state.turn).toBe(1);
    expect(legalMoves(r1.state, 1).some((m) => m.type === 'endTurn')).toBe(true);
    expect(legalMoves(r1.state, 1).some((m) => m.type === 'draw')).toBe(false);
    const r2 = applyMove(r1.state, 1, { type: 'endTurn' });
    expect(r2.state.extraPlay).toBe(false);
    expect(r2.state.turn).toBe(2);
    const r3 = applyMove(r2.state, 2, { type: 'play', cardId: 'y1' });
    expect(r3.state.extraPlay).toBe(true);
    const r4 = applyMove(r3.state, 2, { type: 'play', cardId: 'y2' });
    expect(r4.state.extraPlay).toBe(false);
    expect(r4.state.turn).toBe(0);
  });

  it('Spin-Karten nicht als Doppelzug', () => {
    const s = table([card('sp', 'wild', 'wild', true), card('sp2', 'wild', 'wild', true), card('c', 'green', '6')]);
    expect(legalMoves(s, 0).some((m) => m.type === 'play' && m.alsoCardId)).toBe(false);
  });

  it('Zufallspartien mit Glücksrad enden', () => {
    const rng = Rng.fromSeed('partie');
    for (let g = 0; g < 20; g++) {
      let s = gameModule.setup(2 + (g % 3), { variant: 'spin' }, `g${g}`);
      for (let i = 0; i < 20000 && s.winner === null; i++) {
        const p = rng.pick(gameModule.currentPlayers(s) as number[]);
        s = gameModule.applyMove(s, p, rng.pick(gameModule.legalMoves(s, p))).state;
      }
      expect(s.winner).not.toBeNull();
    }
  });
});
