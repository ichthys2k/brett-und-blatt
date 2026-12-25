import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { buildAllWildDeck } from '../src/decks/allWild';
import { buildNoMercyDeck } from '../src/decks/noMercy';
import { gameModule } from '../src/index';
import { applyMove, cardsLeftAfter, currentPlayers, isLegal, legalMoves, setup } from '../src/rules';
import type { UnoCard, UnoCardType, UnoColor, UnoState } from '../src/types';

const card = (id: string, color: UnoColor, type: UnoCardType): UnoCard => ({ id, front: { color, type } });

/** 3 Plätze Keine Gnade, Platz 0 am Zug, oben liegt Rot 5. */
function table(hand0: UnoCard[], opts: Partial<UnoState['options']> = {}): UnoState {
  const s = setup(3, Rng.fromSeed('kg'), { variant: 'no-mercy', ...opts });
  s.hands = [hand0, [card('x1', 'blue', '1'), card('x2', 'blue', '2')], [card('y1', 'blue', '3'), card('y2', 'blue', '4')]];
  s.discard = [card('top', 'red', '5')];
  s.activeColor = 'red';
  s.turn = 0;
  s.direction = 1;
  s.pendingDraw = 0;
  s.unoProtection = [false, false, false];
  return s;
}

const count = (deck: UnoCard[], type: UnoCardType) => deck.filter((c) => c.front.type === type).length;

describe('Eins! Keine Gnade (#1040)', () => {
  it('Kartensatz: 168 Karten, farbiges Zieh 4, Alle abwerfen, kein einfacher Joker', () => {
    const deck = buildNoMercyDeck();
    expect(deck).toHaveLength(168);
    expect(count(deck, 'wild')).toBe(0);
    expect(count(deck, 'wildDraw4')).toBe(0);
    expect(deck.filter((c) => c.front.type === 'draw4').every((c) => c.front.color !== 'wild')).toBe(true);
    expect(count(deck, 'draw4')).toBe(8);
    expect(count(deck, 'discardAll')).toBe(12);
    expect(count(deck, 'wildDraw10')).toBe(4);
    expect(count(deck, 'roulette')).toBe(8);
    expect(new Set(deck.map((c) => c.id)).size).toBe(168);
  });

  it('Nur Joker: 112 Karten, der einfache Joker ist die Mehrheit', () => {
    const deck = buildAllWildDeck();
    expect(deck).toHaveLength(112);
    expect(count(deck, 'wild')).toBeGreaterThan(56);
  });

  it('Standards „Nach Variante“: aufsteigend stapeln, 7-0 und ziehen bis passend', () => {
    const defaults = Object.fromEntries((gameModule.options ?? []).map((o) => [o.id, o.default]));
    const s = gameModule.setup(3, { ...defaults, variant: 'no-mercy' }, 'nm');
    expect(s.options).toMatchObject({ stacking: 'progressive', sevenZero: 'on', drawRule: 'untilMatch', mercyLimit: 25 });
    expect(gameModule.setup(3, defaults, 'kl').options.drawRule).toBe('one');
  });

  it('Alle abwerfen nimmt alle Karten der Farbe mit, „Eins!“ zählt richtig', () => {
    const s = table([card('a', 'red', 'discardAll'), card('b', 'red', '2'), card('c', 'red', '9'), card('d', 'green', '1')]);
    expect(cardsLeftAfter(s, 0, 'a')).toBe(1);
    const move = legalMoves(s, 0).find((m) => m.type === 'play' && m.cardId === 'a');
    expect(move).toMatchObject({ callUno: true });
    const r = applyMove(s, 0, move!);
    expect(r.state.hands[0].map((c) => c.id)).toEqual(['d']);
    expect(r.state.discard.at(-1)?.id).toBe('a');
    expect(r.state.discard).toHaveLength(4);
    expect(r.state.unoProtection[0]).toBe(true);
    expect(r.state.turn).toBe(1);
  });

  it('Alle abwerfen mit der ganzen Hand gewinnt sofort; kein Doppelzug', () => {
    const s = table([card('a', 'red', 'discardAll'), card('b', 'red', 'discardAll'), card('c', 'red', '9')]);
    expect(legalMoves(s, 0).some((m) => m.type === 'play' && m.alsoCardId)).toBe(false);
    const r = applyMove(s, 0, { type: 'play', cardId: 'a' });
    expect(r.state.winner).toBe(0);
  });

  it('Farbroulette: der Getroffene wählt die Farbe und zieht, bis sie kommt', () => {
    const s = table([card('a', 'wild', 'roulette'), card('b', 'red', '2')]);
    expect(isLegal(s, 0, { type: 'play', cardId: 'a', chosenColor: 'red' })).toBe(false);
    s.stock = [card('s1', 'green', '1'), card('s2', 'yellow', '3'), card('s3', 'blue', '7'), card('s4', 'red', '8')];
    const r1 = applyMove(s, 0, { type: 'play', cardId: 'a' });
    expect(r1.state.rouletteVictim).toBe(1);
    expect(currentPlayers(r1.state)).toEqual([1]);
    expect(legalMoves(r1.state, 1).map((m) => m.type)).toEqual(['rouletteColor', 'rouletteColor', 'rouletteColor', 'rouletteColor']);
    expect(legalMoves(r1.state, 0)).toEqual([]);
    // Gezogen wird vom Ende: rot 8, blau 7 – bei Wahl „blau“ also zwei Karten.
    const r2 = applyMove(r1.state, 1, { type: 'rouletteColor', color: 'blue' });
    expect(r2.state.hands[1]).toHaveLength(4);
    expect(r2.state.activeColor).toBe('blue');
    expect(r2.state.rouletteVictim).toBeNull();
    expect(r2.state.turn).toBe(2);
  });

  it('Ziehen bis passend: zieht so lange, bis eine Karte passt, und darf sie dann legen', () => {
    const s = table([card('a', 'green', '1'), card('b', 'green', '2')]);
    s.stock = [card('s1', 'red', '8'), card('s2', 'yellow', '3'), card('s3', 'blue', '9')];
    const r = applyMove(s, 0, { type: 'draw' });
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.turn).toBe(0);
    expect(r.state.hasDrawn).toBe(true);
    expect(isLegal(r.state, 0, { type: 'play', cardId: 's1' })).toBe(true);
  });

  it('Gnadenregel: wer 25 Karten erreicht, scheidet aus; seine Karten gehen unter den Stapel', () => {
    const many = Array.from({ length: 24 }, (_, i) => card(`h${i}`, 'green', '1'));
    const s = table([card('a', 'red', 'draw2'), card('b', 'green', '3')]);
    s.hands[1] = many;
    s.options.stacking = 'off';
    const stockBefore = s.stock.length;
    const r = applyMove(s, 0, { type: 'play', cardId: 'a' });
    expect(r.state.eliminated[1]).toBe(true);
    expect(r.state.hands[1]).toHaveLength(0);
    expect(r.state.stock.length).toBe(stockBefore - 2 + 26);
    expect(r.state.turn).toBe(2);
  });

  it('sind nur noch zwei im Spiel, wirkt der Richtungswechsel wie Aussetzen', () => {
    const reverse = card('r1', 'red', 'reverse');
    const s = table([reverse, card('a1', 'red', '1'), card('a2', 'red', '2')], { twoLeft: 'skip' });
    s.eliminated = [false, true, false];
    const next = applyMove(s, 0, { type: 'play', cardId: 'r1' }).state;
    expect(next.turn).toBe(0);
    // Mit allen drei im Spiel dreht die Karte nur die Richtung.
    const three = table([reverse, card('a1', 'red', '1'), card('a2', 'red', '2')], { twoLeft: 'skip' });
    expect(applyMove(three, 0, { type: 'play', cardId: 'r1' }).state.turn).toBe(2);
  });

  it('neue Partien haben die Regel, vorher begonnene (ohne die verborgene Option) nicht', () => {
    expect(gameModule.setup(3, { variant: 'no-mercy' }, 'neu').options.twoLeft).toBe('skip');
    expect(gameModule.setup(3, { variant: 'no-mercy', ...gameModule.savedOptions }, 'alt').options.twoLeft).toBeUndefined();
    const reverse = card('r1', 'red', 'reverse');
    const old = table([reverse, card('a1', 'red', '1'), card('a2', 'red', '2')]);
    old.eliminated = [false, true, false];
    expect(applyMove(old, 0, { type: 'play', cardId: 'r1' }).state.turn).toBe(2);
  });
});
