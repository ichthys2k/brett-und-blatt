/// <reference types="vite/client" />
import { Rng } from '@brett-und-blatt/engine';
import bridgeSource from '../../../../apps/web/public/spotify/bruecke.js?raw';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { DEMO_DECK, describeGap, editionYear, fitsGap, gameModule, parseDeck, serializeDeck, songKey, startTokens, withEditionYears, type DeckSong, type RecordMove, type RecordState } from '../src';

const PLAYLIST: DeckSong[] = Array.from({ length: 30 }, (_, i) => ({ u: `spotify:track:${String(i).padStart(22, '0')}`, t: `Lied ${i}`, a: `Band ${i}`, y: 1960 + i * 2 }));

describe('record-year: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 40, seatCounts: [1, 3, 8] })) test(check.name, check.run, 120_000);
});

describe('record-year: allgemeine Prüfungen mit Spotify-Playlist', () => {
  const withPlaylist = { ...gameModule, setup: (seats: number, options: Record<string, string>, seed: string) => gameModule.setup(seats, { ...options, deck: serializeDeck(PLAYLIST) }, seed) };
  for (const check of gameContractChecks(withPlaylist, { randomGames: 24 })) test(check.name, check.run, 120_000);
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
    const big = serializeDeck(Array.from({ length: 500 }, (_, i) => ({ ...PLAYLIST[0]!, t: `Lied ${i} mit einem recht langen Titel`, a: 'Interpret mit Namen' })));
    const spec = gameModule.options.find((o) => o.id === 'deck')!;
    expect(spec.hidden).toBe(true);
    expect(big.length).toBeLessThan(spec.maxLength!);
    expect(new RegExp(`^(?:${spec.pattern})$`).test(big)).toBe(true);
  });
});

describe('record-year: recherchierte Jahre', () => {
  it('ersetzt nur bei bekannten Liedern das Albumjahr', () => {
    const [known, other] = [PLAYLIST[0]!, PLAYLIST[1]!];
    const years = { [songKey(known.u)]: 1951 };
    expect(withEditionYears([known, other], years).map((song) => song.y)).toEqual([1951, other.y]);
    expect(editionYear(other.u, years)).toBeNull();
    expect(editionYear(other.u)).toBeNull();
  });

  it('die Tabelle von Edition 1 enthält nur Fingerabdrücke und plausible Jahre', async () => {
    const { EDITION1_YEARS } = await import('../src/edition1-years');
    const entries = Object.entries(EDITION1_YEARS);
    expect(entries.length).toBeGreaterThanOrEqual(475);
    expect(entries.every(([key, year]) => /^[0-9a-z]{1,11}$/.test(key) && year >= 1950 && year <= 2026)).toBe(true);
  });
});

const deck = serializeDeck(PLAYLIST);
const start = (seats: number, options: Record<string, string> = {}) => gameModule.setup(seats, { deck, ...options }, 'regeln');
const apply = (state: RecordState, seat: number, move: RecordMove) => gameModule.applyMove(state, seat, move).state;
/** Eine richtige bzw. falsche Lücke in der Reihe der Partei am Zug. */
const gapFor = (state: RecordState, right: boolean) => {
  const line = state.lines[state.parties[state.turn]!]!;
  return [...Array(line.length + 1).keys()].find((gap) => fitsGap(line, gap, state.current.card!.y) === right)!;
};

describe('record-year: Regeln', () => {
  const band = [1970, 1984, 1990].map((y) => ({ y, t: String(y), a: '' }));

  it('prüft die Lücke, gleiche Jahre passen auf beide Seiten', () => {
    expect(fitsGap(band, 0, 1960)).toBe(true);
    expect(fitsGap(band, 0, 1975)).toBe(false);
    expect(fitsGap(band, 1, 1984)).toBe(true);
    expect(fitsGap(band, 2, 1984)).toBe(true);
    expect(describeGap(band, 0)).toBe('Lücke 1: vor 1970');
    expect(describeGap(band, 2)).toBe('Lücke 3: zwischen 1984 und 1990');
    expect(describeGap(band, 3)).toBe('Lücke 4: nach 1990');
  });

  it('beginnt mit einem Lied je Partei und den Marken der Stufe', () => {
    const state = start(3);
    expect(state.lines.map((line) => line.length)).toEqual([1, 1, 1]);
    expect(state.tokens).toEqual([2, 2, 2]);
    expect(start(4, { mode: 'teams' }).parties).toEqual([0, 1, 0, 1]);
    expect(start(4, { mode: 'coop' }).lines).toHaveLength(1);
    expect(startTokens('single', 'pro')).toBe(5);
    expect(startTokens('single', 'expert')).toBe(3);
    expect(startTokens('coop', 'original')).toBe(5);
  });

  it('verbirgt das laufende Lied und den Stapel', () => {
    const state = start(2);
    const view = gameModule.playerView(state, 0);
    expect(view.current.card).toBeNull();
    expect(JSON.stringify(view)).not.toContain(`"${state.current.card!.t}"`);
    expect(JSON.stringify(view)).not.toContain('spotify:track');
    expect(view).not.toHaveProperty('pile');
  });

  it('richtig gelegt bleibt liegen, die Ansage bringt eine Marke', () => {
    let state = start(2);
    const title = state.current.card!.t;
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    expect(state.phase).toBe('challenge');
    state = apply(state, 1, { type: 'pass' });
    expect(state.phase).toBe('judge');
    state = apply(state, 0, { type: 'judge', named: true });
    expect(state.lines[0]!.map((card) => card.t)).toContain(title);
    expect(state.tokens).toEqual([3, 2]);
    state = apply(state, 1, { type: 'next' });
    expect(state.turn).toBe(1);
    expect(state.phase).toBe('place');
  });

  it('wer mit seinem Einwurf richtig liegt, bekommt das falsch gelegte Lied', () => {
    let state = start(3);
    const title = state.current.card!.t;
    const wrong = gapFor(state, false);
    const right = gapFor(state, true);
    state = apply(state, 0, { type: 'place', gap: wrong });
    expect(() => apply(state, 1, { type: 'call', gap: wrong })).toThrow();
    // Bei einem Startlied gibt es nur noch eine freie Lücke: Danach wird niemand mehr gefragt.
    state = apply(state, 1, { type: 'call', gap: right });
    expect(state.phase).toBe('judge');
    state = apply(state, 0, { type: 'judge', named: false });
    expect(state.lines[0]).toHaveLength(1);
    expect(state.lines[1]!.map((card) => card.t)).toContain(title);
    expect(state.tokens).toEqual([2, 1, 2]);
  });

  it('Überspringen und Kaufen kosten Marken', () => {
    let state = start(2);
    const before = state.current.song;
    state = apply(state, 0, { type: 'skip' });
    expect(state.current.song).not.toBe(before);
    expect(state.tokens[0]).toBe(1);
    expect(() => apply(state, 0, { type: 'buy' })).toThrow();
    state = apply({ ...state, tokens: [3, 2] }, 0, { type: 'buy' });
    expect(state.lines[0]).toHaveLength(2);
    expect(state.tokens[0]).toBe(0);
    expect(state.phase).toBe('place');
  });

  it('Profi: ohne richtige Ansage bleibt auch richtig Gelegtes nicht liegen', () => {
    let state = start(1, { level: 'pro' });
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    state = apply(state, 0, { type: 'judge', named: false });
    expect(state.lines[0]).toHaveLength(1);
    expect(state.tokens[0]).toBe(5);
  });

  it('wer die Zielzahl erreicht, gewinnt – im Team beide Plätze', () => {
    let state = start(4, { mode: 'teams', target: '5' });
    state = { ...state, lines: [PLAYLIST.slice(0, 4).map(({ y, t, a }) => ({ y, t, a })), state.lines[1]!] };
    state = apply(state, 0, { type: 'place', gap: gapFor(state, true) });
    state = apply(state, 1, { type: 'pass' });
    state = apply(state, 0, { type: 'judge', named: false });
    expect(gameModule.result(state)).toMatchObject({ kind: 'win', winners: [0, 2] });
  });

  it('gemeinsam kostet ein Fehler eine Marke, ohne Marke ist verloren', () => {
    let state = start(2, { mode: 'coop' });
    state = apply(state, 0, { type: 'place', gap: gapFor(state, false) });
    // Mit vollen Marken gibt es nichts anzusagen: Es wird sofort verteilt.
    expect(state.phase).toBe('reveal');
    expect(state.tokens).toEqual([4]);
    state = apply(state, 1, { type: 'next' });
    state = apply({ ...state, tokens: [0] }, 1, { type: 'place', gap: gapFor(state, false) });
    expect(state.phase).toBe('judge');
    state = apply(state, 1, { type: 'judge', named: false });
    expect(gameModule.result(state)?.kind).toBe('loss');
  });

  it('im Probedeck kennt der schwere Bot die Jahre', () => {
    const state = gameModule.setup(1, {}, 'probe');
    const view = gameModule.playerView(state, 0);
    const move = gameModule.bots[0]!.chooseMove({ module: gameModule, view, seat: 0, level: 'hard', rng: Rng.fromSeed('b'), timeBudgetMs: 10, now: () => 0 });
    expect(move.type).toBe('place');
    if (move.type === 'place') expect(fitsGap(state.lines[0]!, move.gap, state.current.card!.y)).toBe(true);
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
