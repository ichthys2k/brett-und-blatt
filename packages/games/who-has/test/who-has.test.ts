import { encodeLearnOption, Rng, resolveOptions, type Options, type PairItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { buildChain, calcItems, elapsedSeconds, formatTime, gameModule, holdsCurrent, learningReport, usableItems, type WhoHasMove, type WhoHasState } from '../src';

describe('who-has: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, extraOptionSets: [sampleLearnOptions('pair', 14)] })) test(check.name, check.run, 120_000);
});

const start = (options: Options = {}, seats = 8, seed = 'kette'): WhoHasState => gameModule.setup(seats, resolveOptions(gameModule, options), seed);
const apply = (s: WhoHasState, seat: number | 'system', m: WhoHasMove) => gameModule.applyMove(s, seat, m).state;
const holder = (s: WhoHasState) => s.cards[s.next]!.owner;
const wrongCard = (s: WhoHasState, seat: number) => s.cards.find((c, i) => c.owner === seat && i > s.next)!.id;

describe('Kettenbau', () => {
  it('Karte j antwortet auf die Frage der Karte davor, die letzte schließt die Kette', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ id: `i${i}`, q: `Frage ${i}`, a: `Antwort ${i}` }));
    const { start: first, cards } = buildChain(items, 5, Rng.fromSeed('x', 'y'));
    expect(first).toMatch(/^Frage \d$/);
    cards.forEach((c, j) => {
      const n = c.answer.replace('Antwort ', '');
      // Die Antwort von Karte j gehört zur Frage, die davor gestellt wurde.
      expect(j === 0 ? first : cards[j - 1]!.ask).toBe(`Frage ${n}`);
    });
    expect(cards[cards.length - 1]!.ask).toBe('');
    expect(new Set(cards.map((c) => c.id)).size).toBe(10);
  });

  it('verteilt die Karten gleichmäßig; bei mehr Karten als Kindern bekommen manche zwei', () => {
    const s = start({ perSeat: '2' }, 8);
    expect(s.cards).toHaveLength(16);
    const counts = Array.from({ length: 8 }, (_, seat) => s.cards.filter((c) => c.owner === seat).length);
    expect(counts.every((n) => n === 2)).toBe(true);
    const odd = start({ perSeat: '1' }, 9, 'x');
    expect(odd.cards).toHaveLength(9);
    const few = Array.from({ length: 8 }, (_, seat) => start({}, 8, 'y').cards.filter((c) => c.owner === seat).length);
    expect(few.every((n) => n === 1)).toBe(true);
  });

  it('lässt doppelte Antworten und Fragen weg', () => {
    const items = [
      { id: '1', q: 'A?', a: 'eins' },
      { id: '2', q: 'B?', a: 'Eins ' },
      { id: '3', q: 'a?', a: 'zwei' },
      { id: '4', q: 'C?', a: 'drei' },
      { id: '5', q: '', a: 'vier' },
    ];
    expect(usableItems(items).map((i) => i.id)).toEqual(['1', '4']);
  });

  it('Kopfrechenaufgaben haben lauter verschiedene Ergebnisse', () => {
    for (const topic of ['plus100', 'times', 'mix'] as const) {
      const items = calcItems(topic, Rng.fromSeed('rechnen', topic), 30);
      expect(items).toHaveLength(30);
      expect(new Set(items.map((i) => i.a)).size).toBe(30);
    }
  });
});

describe('Spielablauf', () => {
  it('die gesuchte Karte legt die Kette weiter; eine falsche Karte kostet Strafsekunden', () => {
    let s = start();
    expect(gameModule.playerView(s, 0).current).toBe(s.start);
    const who = holder(s);
    const other = (who + 1) % 8;
    const wrong = s.cards.find((c) => c.owner === other)!.id;
    s = apply(s, other, { type: 'claim', card: wrong });
    expect(s.next).toBe(0);
    expect(s.wrongTaps).toBe(1);
    expect(elapsedSeconds(s)).toBe(5);
    s = apply(s, who, { type: 'claim', card: s.cards[0]!.id });
    expect(s.next).toBe(1);
    expect(gameModule.playerView(s, 0).current).toBe(s.cards[0]!.ask);
    expect(gameModule.playerView(s, who).chain).toHaveLength(1);
  });

  it('die Sicht zeigt nur die eigene Hand und verrät nicht, wer die gesuchte Karte hat', () => {
    const s = start();
    const view = gameModule.playerView(s, 0);
    expect(view.hand.every((c) => s.cards.find((x) => x.id === c.id)!.owner === 0)).toBe(true);
    expect(JSON.stringify(view)).not.toContain('"owner"');
    expect(gameModule.playerView(s, 'spectator').hand).toEqual([]);
    expect(view.chain).toEqual([]);
  });

  it('Spielende: alle Karten gelegt, alle gewinnen gemeinsam', () => {
    let s = start({}, 8, 'ende');
    while (!s.over) s = apply(s, holder(s), { type: 'claim', card: s.cards[s.next]!.id });
    expect(s.over).toBe('done');
    const r = gameModule.result(s)!;
    expect(r.kind).toBe('win');
    expect(r.kind === 'win' && r.winners).toHaveLength(8);
    expect(gameModule.currentPlayers(s)).toEqual([]);
  });

  it('die Uhr tickt im Sekundentakt und bricht nach der Höchstzeit ab', () => {
    let s = start();
    expect(gameModule.systemDelayMs!(s)).toBe(1000);
    s = apply(s, 'system', { type: 'tick' });
    expect(s.seconds).toBe(1);
    s = { ...s, seconds: 1799 };
    s = apply(s, 'system', { type: 'tick' });
    expect(gameModule.result(s)?.kind).toBe('loss');
  });

  it('Bots: der Platz mit der gesuchten Karte legt sie, andere werden nur markiert und sind dann nicht mehr dran', () => {
    let s = start({}, 8, 'bots');
    const who = holder(s);
    const idle = (who + 1) % 8;
    s = apply(s, idle, { type: 'botClaim' });
    expect(s.next).toBe(0);
    expect(s.botSeats[idle]).toBe(true);
    expect(gameModule.currentPlayers(s)).not.toContain(idle);
    expect(gameModule.isLegal!(s, idle, { type: 'botClaim' })).toBe(false);
    s = apply(s, who, { type: 'botClaim' });
    expect(s.next).toBe(1);
    // Kommt die Karte des markierten Bots an die Reihe, ist er wieder dran.
    while (!s.over && holder(s) !== idle) s = apply(s, holder(s), { type: 'claim', card: s.cards[s.next]!.id });
    if (!s.over) expect(gameModule.currentPlayers(s)).toContain(idle);
  });

  it('ein Bot-Spiel ohne Menschen läuft durch', () => {
    let s = start({}, 8, 'allebots');
    for (let i = 0; i < 2000 && !s.over; i++) {
      const seat = gameModule.currentPlayers(s).find((a): a is number => typeof a === 'number')!;
      s = apply(s, seat, { type: 'botClaim' });
    }
    expect(s.over).toBe('done');
    expect(holdsCurrent(s, 0)).toBe(false);
  });
});

describe('Eigener Stoff', () => {
  const pairs: PairItem[] = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, kind: 'pair', a: `Frage ${i}`, b: `Antwort ${i}` }));
  const lern = encodeLearnOption({ name: 'Probe', kind: 'pair', items: pairs });

  it('baut die Kette aus Paaren und meldet Treffer und Fehltipps an den Karteikasten', () => {
    let s = start({ lern, perSeat: '2' }, 8);
    expect(s.own).toBe(true);
    expect(s.name).toBe('Probe');
    expect(s.cards).toHaveLength(12);
    const who = holder(s);
    const other = (who + 1) % 8;
    const wrong = s.cards.find((c) => c.owner === other)!;
    s = apply(s, other, { type: 'claim', card: wrong.id });
    s = apply(s, who, { type: 'claim', card: s.cards[0]!.id });
    expect(learningReport(gameModule.playerView(s, other), other)).toEqual([{ row: wrong.row, sure: false }]);
    expect(learningReport(gameModule.playerView(s, who), who)).toEqual([{ row: s.cards[0]!.row, sure: true }]);
  });
});

it('Zeitanzeige', () => {
  expect(formatTime(65)).toBe('1:05');
  expect(formatTime(9)).toBe('0:09');
  void wrongCard;
});
