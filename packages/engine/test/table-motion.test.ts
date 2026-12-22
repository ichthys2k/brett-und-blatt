import { describe, expect, it } from 'vitest';
import { cardGameTable, planCardMotion, standardCardsOf, type CardGameInput, type CardInfo, type TableSpec } from '../src';

const card = (id: string): CardInfo => ({ id, face: { center: id, corner: id, color: '#000', background: '#fff' } });
function spec(input: Partial<CardGameInput<unknown>>): TableSpec {
  return cardGameTable({ seat: 0, count: 3, hand: [], others: [{ seat: 1, count: 3 }, { seat: 2, count: 3 }], moves: [], cardsOf: standardCardsOf, label: () => '', ...input });
}
const pile = (id: string, count = 1) => [{ top: card(id), count }];

describe('Bewegungsplan für Karten', () => {
  it('bleibt ohne Änderung leer', () => {
    const a = spec({ hand: [card('a'), card('b')], piles: pile('x'), stock: 10 });
    expect(planCardMotion(a, a)).toEqual([]);
  });

  it('eigene Karte fliegt aus der Hand auf die Ablage, die alte oberste bleibt bis zur Landung', () => {
    const flights = planCardMotion(spec({ hand: [card('a'), card('b')], piles: pile('x'), stock: 10 }), spec({ hand: [card('b')], piles: pile('a', 2), stock: 10 }), [{ type: 'cardPlayed', player: 0 }]);
    const play = flights.find((f) => f.kind === 'play')!;
    expect(play).toMatchObject({ from: { zone: 'hand', at: 0 }, to: { zone: 'ablage', at: 0 }, card: 'a', arrives: true });
    expect(flights.find((f) => f.kind === 'hold')).toMatchObject({ face: { center: 'x' }, durationMs: play.delayMs + play.durationMs });
  });

  it('gegnerische Karte kommt aus deren Hand', () => {
    const before = spec({ piles: pile('x'), stock: 10 });
    const after = spec({ piles: pile('q', 2), stock: 10, others: [{ seat: 1, count: 2 }, { seat: 2, count: 3 }] });
    expect(planCardMotion(before, after).find((f) => f.kind === 'play')).toMatchObject({ from: { zone: 'hand-1', at: 2 }, to: { zone: 'ablage', at: 0 } });
  });

  it('gezogene Karten kommen verdeckt vom Stapel, ohne Kennung', () => {
    const before = spec({ piles: pile('x'), stock: 10 });
    const after = spec({ piles: pile('x'), stock: 8, others: [{ seat: 1, count: 3 }, { seat: 2, count: 5 }] });
    const flights = planCardMotion(before, after);
    expect(flights.map((f) => [f.from.zone, f.to.zone, f.to.at, f.face, f.card])).toEqual([
      ['stapel', 'hand-2', 3, null, undefined],
      ['stapel', 'hand-2', 4, null, undefined],
    ]);
  });

  it('voller Stich: erst die letzte Karte, dann alle zum Sieger', () => {
    const before = spec({ hand: [card('a')], trick: [{ seat: 0, card: card('t0') }, { seat: 1, card: card('t1') }] });
    const after = spec({ hand: [card('a')], others: [{ seat: 1, count: 3 }, { seat: 2, count: 2 }] });
    const flights = planCardMotion(before, after, [{ type: 'cardPlayed', seat: 2, card: 't2' }, { type: 'trickTaken', winner: 1 }]);
    expect(flights.map((f) => f.kind)).toEqual(['play', 'collect', 'collect', 'collect']);
    expect(flights[0]).toMatchObject({ from: { zone: 'hand-2' }, to: { zone: 'stich', at: 2 }, card: 't2', face: null });
    expect(flights[1]).toMatchObject({ card: 't2', to: { zone: 'hand-1' }, hiddenBefore: true });
    expect(flights[2]).toMatchObject({ card: 't0', to: { zone: 'hand-1' }, arrives: false });
    expect(flights[2]!.delayMs).toBeGreaterThan(flights[0]!.durationMs);
  });

  it('kennt die letzte Karte eines Stichs aus `lastTrick`', () => {
    const before = spec({ trick: [{ seat: 0, card: card('t0') }] });
    const after = spec({ lastTrick: [{ seat: 0, card: card('t0') }, { seat: 2, card: card('t2') }], others: [{ seat: 1, count: 3 }, { seat: 2, count: 2 }] });
    const flights = planCardMotion(before, after, [{ type: 'trickTaken', winner: 1 }]);
    expect(flights[0]).toMatchObject({ kind: 'play', card: 't2', face: { center: 't2' }, seat: 2 });
  });

  it('beim Wechsel des Platzes am selben Gerät fliegt nichts', () => {
    expect(planCardMotion(spec({ hand: [card('a')] }), spec({ seat: 1, hand: [card('b')], others: [{ seat: 0, count: 3 }] }))).toEqual([]);
  });

  it('neu geben: viele Karten nacheinander und reihum', () => {
    const before = spec({ stock: 30, others: [{ seat: 1, count: 0 }, { seat: 2, count: 0 }] });
    const after = spec({ hand: [card('a'), card('b'), card('c')], stock: 21 });
    const flights = planCardMotion(before, after);
    expect(flights).toHaveLength(9);
    expect(flights.every((f) => f.kind === 'deal' && f.from.zone === 'stapel')).toBe(true);
    const order = [...flights].sort((a, b) => a.delayMs - b.delayMs).map((f) => f.to.zone);
    expect(order.slice(0, 3).sort()).toEqual(['hand', 'hand-1', 'hand-2']);
    expect(new Set(flights.map((f) => f.delayMs)).size).toBe(9);
  });
});
