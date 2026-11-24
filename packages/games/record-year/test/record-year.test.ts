/// <reference types="vite/client" />
import { Rng } from '@brett-und-blatt/engine';
import bridgeSource from '../../../../apps/web/public/spotify/bruecke.js?raw';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { buildQuestions, DEMO_DECK, describeGap, fitsGap, gameModule, guessMatches, normalizeTitle, parseDeck, scoreAnswer, serializeDeck, type DeckSong } from '../src';

const PLAYLIST: DeckSong[] = [
  { u: 'spotify:track:0000000000000000000001', t: 'Erstes Lied', a: 'Band A', y: 1970 },
  { u: 'spotify:track:0000000000000000000002', t: 'Zweites Lied - 2011 Remaster', a: 'Band B & Sängerin C', y: 1984 },
  { u: 'spotify:track:0000000000000000000003', t: 'Drittes Lied (feat. D)', a: 'Band C', y: 1984 },
  { u: 'spotify:track:0000000000000000000004', t: 'Viertes Lied', a: 'Band D', y: 2001 },
  { u: 'spotify:track:0000000000000000000005', t: 'Fünftes Lied', a: 'Band E', y: 2019 },
];

describe('record-year: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 8 })) test(check.name, check.run, 120_000);
});

describe('record-year: allgemeine Prüfungen mit Spotify-Playlist', () => {
  const withPlaylist = { ...gameModule, setup: (seats: number, options: Record<string, string>, seed: string) => gameModule.setup(seats, { ...options, deck: serializeDeck(PLAYLIST) }, seed) };
  for (const check of gameContractChecks(withPlaylist, { randomGames: 4 })) test(check.name, check.run, 120_000);
});

describe('record-year: Deck', () => {
  it('nimmt ohne gültige Playlist das Probedeck', () => {
    expect(parseDeck(undefined)).toBe(DEMO_DECK);
    expect(parseDeck('probe')).toBe(DEMO_DECK);
    expect(parseDeck('kein json')).toBe(DEMO_DECK);
    expect(parseDeck(JSON.stringify([PLAYLIST[0]]))).toBe(DEMO_DECK);
    expect(parseDeck(JSON.stringify([{ u: 'https://böse', t: 'x', a: 'y', y: 1990 }, PLAYLIST[0]]))).toBe(DEMO_DECK);
    expect(parseDeck(serializeDeck(PLAYLIST))).toEqual(PLAYLIST);
  });

  it('die verborgene Option nimmt eine ganze Playlist an', () => {
    const big = serializeDeck(Array.from({ length: 300 }, (_, i) => ({ ...PLAYLIST[0]!, t: `Lied ${i} mit einem recht langen Titel`, a: 'Interpret mit Namen' })));
    const spec = gameModule.options.find((o) => o.id === 'deck')!;
    expect(spec.hidden).toBe(true);
    expect(big.length).toBeLessThan(spec.maxLength!);
    expect(new RegExp(`^(?:${spec.pattern})$`).test(big)).toBe(true);
  });

  it('erkennt Titel und Interpreten trotz Zusätzen und kleiner Tippfehler', () => {
    expect(normalizeTitle('Zweites Lied - 2011 Remaster')).toBe('zweiteslied');
    expect(normalizeTitle('Drittes Lied (feat. D)')).toBe('dritteslied');
    const song = PLAYLIST[1]!;
    expect(guessMatches('zweites lied', song)).toBe(true);
    expect(guessMatches('Zweites Leid', song)).toBe(true);
    expect(guessMatches('Sängerin C', song)).toBe(true);
    expect(guessMatches('band b', song)).toBe(true);
    expect(guessMatches('Drittes Lied', song)).toBe(false);
    expect(guessMatches('', song)).toBe(false);
    expect(guessMatches('Beatles', { t: 'Yesterday', a: 'The Beatles' })).toBe(true);
    expect(guessMatches('ABBA', { t: 'Dancing Queen', a: 'ABBA' })).toBe(true);
    expect(guessMatches('ABBO', { t: 'Dancing Queen', a: 'ABBA' })).toBe(false);
  });
});

describe('record-year: Regeln', () => {
  const band = [
    { y: 1970, t: 'A', a: '' },
    { y: 1984, t: 'B', a: '' },
    { y: 1990, t: 'C', a: '' },
  ];

  it('prüft die Lücke, gleiche Jahre passen auf beide Seiten', () => {
    expect(fitsGap(band, 0, 1960)).toBe(true);
    expect(fitsGap(band, 0, 1975)).toBe(false);
    expect(fitsGap(band, 1, 1984)).toBe(true);
    expect(fitsGap(band, 2, 1984)).toBe(true);
    expect(fitsGap(band, 3, 2020)).toBe(true);
    expect(describeGap(band, 0)).toBe('Lücke 1: vor 1970');
    expect(describeGap(band, 2)).toBe('Lücke 3: zwischen 1984 und 1990');
    expect(describeGap(band, 3)).toBe('Lücke 4: nach 1990');
  });

  it('wertet Lücke, enge Lücke und Ansage', () => {
    const question = { song: 0, band, card: { y: 1986, t: 'Neues Lied', a: 'Neue Band' }, shown: null };
    expect(scoreAnswer(question, { gap: 1, guess: '' })).toBe(0);
    expect(scoreAnswer(question, { gap: 2, guess: '' })).toBe(3);
    expect(scoreAnswer(question, { gap: 2, guess: 'neues lied' })).toBe(4);
    expect(scoreAnswer(question, { gap: 0, guess: 'Neue Band' })).toBe(1);
    expect(scoreAnswer({ ...question, card: { ...question.card, y: 1977 } }, { gap: 1, guess: '' })).toBe(2);
    expect(scoreAnswer({ ...question, shown: { t: 'Neues Lied', a: 'Neue Band' } }, { gap: 2, guess: 'Neues Lied' })).toBe(3);
    expect(scoreAnswer(question, null)).toBe(0);
  });

  it('legt nach jeder Runde das Lied aufs Band, das Band bleibt sortiert', () => {
    const questions = buildQuestions(PLAYLIST, 10, Rng.fromSeed('band'), false);
    expect(questions).toHaveLength(PLAYLIST.length - 1);
    questions.forEach((question, round) => {
      expect(question.band).toHaveLength(round + 1);
      expect(question.band.map((card) => card.y)).toEqual([...question.band.map((card) => card.y)].sort((a, b) => a - b));
      expect(question.shown).toBeNull();
    });
  });

  it('verbirgt das laufende Lied, spielt ohne Zeitlimit und wartet nach der Auflösung', () => {
    const state = gameModule.setup(2, { deck: serializeDeck(PLAYLIST) }, 's');
    expect(state.answerMs).toBeNull();
    expect(state.advance).toBe('lead');
    const view = gameModule.playerView(state, 0);
    const current = view.questions[0]!;
    expect(current.card).toBeNull();
    expect(JSON.stringify(view)).not.toContain(PLAYLIST[current.song]!.t);
    expect(JSON.stringify(view)).not.toContain('spotify:track');
    expect(view.questions.slice(1).every((q) => q === null)).toBe(true);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', answer: { gap: 99, guess: '' } })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', answer: { gap: 0, guess: 'x'.repeat(81) } })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', answer: { gap: 1, guess: 'Titel' } })).toBe(true);
  });

  it('im Probedeck kennt der schwere Bot die Jahre', () => {
    const state = gameModule.setup(1, {}, 'probe');
    const view = gameModule.playerView(state, 0);
    const move = gameModule.bots[0]!.chooseMove({ module: gameModule, view, seat: 0, level: 'hard', rng: Rng.fromSeed('b'), timeBudgetMs: 10, now: () => 0 });
    expect(move.type).toBe('answer');
    if (move.type === 'answer') expect(fitsGap(state.questions[0]!.band, move.answer.gap, state.questions[0]!.card!.y)).toBe(true);
  });
});

describe('record-year: Spotify-Brücke', () => {
  it('Spiel und Brücke verlangen dieselben Berechtigungen, darunter die des Web Playback SDK', async () => {
    const { SCOPES } = await import('../src/ui/spotify');
    const source = bridgeSource;
    const bridge = JSON.parse(/var SCOPES = (\[[^\]]*\])/.exec(source)![1]!.replace(/'/g, '"')) as string[];
    expect(bridge).toEqual(SCOPES);
    for (const scope of ['streaming', 'user-read-email', 'user-read-private']) expect(SCOPES).toContain(scope);
  });
});
