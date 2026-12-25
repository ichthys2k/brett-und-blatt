import { resolveOptions, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import {
  ALPHABET,
  WORD_LISTS,
  findMatchingWords,
  gameModule,
  normalizeWord,
} from '../src';

const start = (options: Options = {}, seats = 2, seed = 'test-hangman') =>
  gameModule.setup(seats, resolveOptions(gameModule, options), seed);

describe('Galgenmännchen – Regeln & Bot', () => {
  it('normalisiert Wörter sauber (Großbuchstaben, ß -> SS)', () => {
    expect(normalizeWord('Gießkanne')).toBe('GIESSKANNE');
    expect(normalizeWord('Eichhörnchen')).toBe('EICHHÖRNCHEN');
  });

  it('deckt im Modus Gemeinsam (coop) richtige Buchstaben auf und zählt Fehlversuche bei falschen', () => {
    let state = start({ mode: 'coop', category: 'tiere', maxMistakes: '8', rounds: '3', theme: 'snowman' }, 2, 'coop-1');

    expect(state.currentTurn).toBe(0);
    const word = state.secretWords[0]!;
    const firstChar = word[0]!;

    // Richtiger Buchstabe: Zug wechselt reihum zum nächsten Sitzplatz
    state = gameModule.applyMove(state, 0, { type: 'guess', letter: firstChar }).state;
    expect(state.boards[0]!.guessedLetters).toContain(firstChar);
    expect(state.boards[0]!.mistakes).toBe(0);
    expect(state.boards[0]!.maskedWord.startsWith(firstChar)).toBe(true);
    expect(state.currentTurn).toBe(1);

    // Falscher Buchstabe: Fehlversuch steigt und der nächste Sitzplatz ist am Zug
    const wrongChar = ALPHABET.find((ch) => !word.includes(ch))!;
    state = gameModule.applyMove(state, 1, { type: 'guess', letter: wrongChar }).state;
    expect(state.boards[0]!.mistakes).toBe(1);
    expect(state.currentTurn).toBe(0);
  });

  it('blendet in playerView ungelöste Geheimwörter aus', () => {
    const state = start({ mode: 'race', category: 'alltag', maxMistakes: '8', rounds: '3' }, 2, 'view-1');
    const view0 = gameModule.playerView(state, 0);
    expect(view0.secretWords).toHaveLength(0);
    expect(view0.displayWords).toHaveLength(0);
    expect(view0.boards[0]!.maskedWord).toMatch(/^[ _-]+$/);
  });

  it('spielt im Modus Wettrennen (race) simultan bis zum Ziel', () => {
    let state = start({ mode: 'race', category: 'mathe', maxMistakes: '10', rounds: '3' }, 2, 'race-1');

    // Spieler 0 löst alle 3 Wörter fehlerfrei
    for (let w = 0; w < 3; w++) {
      const secret = state.secretWords[w]!;
      const uniqueChars = [...new Set([...secret])].filter((ch) => ALPHABET.includes(ch as (typeof ALPHABET)[number]));
      for (const ch of uniqueChars) {
        if (state.boards[0]!.roundIndex !== w || state.boards[0]!.done) break;
        state = gameModule.applyMove(state, 0, { type: 'guess', letter: ch }).state;
      }
    }

    expect(state.boards[0]!.wordsWon).toBe(3);
    expect(state.boards[0]!.done).toBe(true);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0] });
  });

  it('Wettrennen: fertige Wörter anderer Plätze bleiben verborgen, bis man die Runde selbst hinter sich hat (SPL-1-1)', () => {
    let state = start({ mode: 'race', category: 'mathe', maxMistakes: '10', rounds: '3' }, 2, 'race-geheim');
    const solveRound = (seat: number) => {
      const round = state.boards[seat]!.roundIndex;
      const secret = state.secretWords[round]!;
      const events = [];
      for (const ch of new Set([...secret])) {
        if (!ALPHABET.includes(ch as (typeof ALPHABET)[number]) || state.boards[seat]!.roundIndex !== round) continue;
        const r = gameModule.applyMove(state, seat, { type: 'guess', letter: ch });
        state = r.state;
        events.push(...r.events);
      }
      return { word: state.displayWords[round]!, events };
    };
    const first = solveRound(0);
    // Platz 1 rät noch an Wort 1: Er sieht das Wort weder auf dem fremden Brett noch im Ereignis.
    expect(JSON.stringify(gameModule.playerView(state, 1))).not.toContain(first.word);
    expect(JSON.stringify(gameModule.playerView(state, 'spectator'))).not.toContain(first.word);
    expect(first.events.map((e) => gameModule.eventView!(e, 1)).some((e) => JSON.stringify(e).includes(first.word))).toBe(false);
    expect(first.events.map((e) => gameModule.eventView!(e, 0)).some((e) => JSON.stringify(e).includes(first.word))).toBe(true);
    // Die geratenen Buchstaben stehen nur im Ereignis für den Ratenden selbst.
    const guesses = first.events.filter((e) => e.type === 'hit' || e.type === 'miss');
    expect(guesses.length).toBeGreaterThan(0);
    for (const viewer of [1, 'spectator'] as const) {
      for (const e of guesses.map((g) => gameModule.eventView!(g, viewer))) {
        expect(e).not.toHaveProperty('letter');
        expect(e).not.toHaveProperty('occurrences');
        expect(e?.seat).toBe(0);
      }
    }
    expect(guesses.every((g) => typeof gameModule.eventView!(g, 0)?.letter === 'string')).toBe(true);
    // Hat Platz 1 Wort 1 selbst gelöst, sieht er es auch beim anderen; Wort 2 noch nicht.
    solveRound(1);
    expect(gameModule.playerView(state, 1).boards[0]!.lastWord?.displayWord).toBe(first.word);
    const second = solveRound(0);
    expect(JSON.stringify(gameModule.playerView(state, 1))).not.toContain(second.word);
    // Mit dem Ende der Partie ist alles offen.
    const last = solveRound(0);
    expect(gameModule.result(state)).not.toBeNull();
    expect(gameModule.playerView(state, 1).boards[0]!.maskedWord).toBe(last.word.toUpperCase());
  });

  it('findMatchingWords filtert Kandidaten passend zur Maske', () => {
    const sample = WORD_LISTS.tiere[0]!;
    const norm = normalizeWord(sample);
    const first = norm[0]!;
    const mask = [...norm].map((ch) => (ch === first ? first : '_')).join('');
    const matches = findMatchingWords(mask, [first], 'tiere');
    expect(matches).toContain(norm);
  });
});

describe('Galgenmännchen – Vertrag', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 4], randomGames: 16, extraOptionSets: [sampleLearnOptions('term', 6), { ownWords: Array.from({ length: 12 }, (_, i) => `Wort${'abcdefghijkl'[i]}`).join('\n') }] })) {
    test(check.name, check.run, 60_000);
  }
});

describe('Eigener Lernstoff (#795)', () => {
  it('rät eigene Begriffe mit Hinweis und meldet sie an den Karteikasten', async () => {
    const { learningReport, hintOf } = await import('../src');
    const { resolveOptions } = await import('@brett-und-blatt/engine');
    let state = gameModule.setup(1, resolveOptions(gameModule, sampleLearnOptions('term', 6, { rounds: '3' })), 'eigen');
    expect(state.own).toBe('Probestoff');
    expect(state.displayWords.every((w) => /^Begriff[A-T]{2}$/.test(w))).toBe(true);
    const view = gameModule.playerView(state, 0);
    expect(view.secretWords).toEqual([]);
    expect(hintOf(view, view.boards[0]!)).toMatch(/^Erklärung \d+$/);
    expect(view.hints).toHaveLength(1);
    for (const letter of new Set(state.secretWords[0])) state = gameModule.applyMove(state, 0, { type: 'guess', letter }).state;
    expect(learningReport(gameModule.playerView(state, 0), 0)).toEqual([{ row: expect.stringMatching(/^n-/), sure: true }]);
  });
});
