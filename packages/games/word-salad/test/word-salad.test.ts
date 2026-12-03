import { encodeLearnOption, resolveOptions, type Options, type TermItem } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import {
  STEM_CATALOG,
  canFormFromStem,
  gameModule,
  getValidSubwords,
  learningReport,
  normalizeSaladWord,
  scoreWordLength,
} from '../src';

const start = (options: Options = {}, seats = 2, seed = 'test-salad') =>
  gameModule.setup(seats, resolveOptions(gameModule, options), seed);

describe('Wort-Salat – Regeln, Wortprüfung & Bot', () => {
  it('prüft Buchstaben-Multimengen exakt und liefert für jedes Stammwort reichlich Teilwörter', () => {
    expect(canFormFromStem('SONNE', 'SONNENBLUME', 3)).toBe(true);
    expect(canFormFromStem('BLUME', 'SONNENBLUME', 3)).toBe(true);
    expect(canFormFromStem('SONNENBLUME', 'SONNENBLUME', 3)).toBe(false); // Stammwort selbst zählt nicht
    expect(canFormFromStem('BALLON', 'SONNENBLUME', 3)).toBe(false); // kein A und nur ein L

    for (const cat of ['mix', 'natur', 'mathe'] as const) {
      for (const entry of STEM_CATALOG[cat]) {
        const sub3 = getValidSubwords(entry.display, 3);
        expect(sub3.length).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it('hat genug Stammwörter je Wortpaket, damit sich Runden nicht ständig wiederholen', () => {
    const alle = new Set<string>();
    for (const cat of ['mix', 'natur', 'mathe'] as const) {
      expect(STEM_CATALOG[cat].length).toBeGreaterThanOrEqual(30);
      for (const entry of STEM_CATALOG[cat]) {
        const norm = normalizeSaladWord(entry.display);
        expect(norm.length).toBeGreaterThanOrEqual(9);
        expect(entry.hint.length).toBeGreaterThan(0);
        expect(alle.has(norm)).toBe(false); // kein Stammwort doppelt
        alle.add(norm);
      }
    }
  });

  it('enthält in den Teilwortlisten nur echte Buchstaben (keine fremden Schriftzeichen)', () => {
    for (const cat of ['mix', 'natur', 'mathe'] as const) {
      for (const entry of STEM_CATALOG[cat]) {
        for (const sub of entry.subwords) expect(sub).toMatch(/^[A-Za-zÄÖÜäöüß]+$/);
      }
    }
  });

  it('erkennt geläufige Wörter aus dem Prüf-Wörterbuch', () => {
    expect(getValidSubwords('Sonnenuntergang')).toEqual(expect.arrayContaining(['SONNE', 'GARTEN', 'TANNE']));
    expect(getValidSubwords('Weihnachtsbaum')).toEqual(expect.arrayContaining(['NACHT', 'BAUCH', 'HAUS']));
  });

  it('vergibt Punkte nach Wortlänge und verdoppelt Exklusiv-Funde im Modus unique', () => {
    let state = start({ mode: 'unique', category: 'natur', rounds: '1', minLength: '3' }, 2, 'unique-test');
    const valid = getValidSubwords(state.currentStem, 3);
    const wordShared = valid[0]!;
    const wordUnique0 = valid[1]!;

    // Beide finden wordShared, aber nur Platz 0 findet wordUnique0
    state = gameModule.applyMove(state, 0, { type: 'submit', word: wordShared }).state;
    state = gameModule.applyMove(state, 1, { type: 'submit', word: wordShared }).state;
    state = gameModule.applyMove(state, 0, { type: 'submit', word: wordUnique0 }).state;

    // Vor Rundenende sind die Punkte anderer Plätze sichtbar, deren Wortlisten aber verdeckt
    const view1 = gameModule.playerView(state, 1);
    expect(view1.players[0]!.foundWords).toEqual([]);
    expect(view1.players[0]!.foundCount).toBe(2);
    expect(view1.players[1]!.foundWords).toEqual([normalizeSaladWord(wordShared)]);

    // Beide beenden die Runde -> Exklusiv-Bonus wird abgerechnet
    state = gameModule.applyMove(state, 0, { type: 'finishRound' }).state;
    state = gameModule.applyMove(state, 1, { type: 'finishRound' }).state;

    expect(state.done).toBe(true);
    const expectedScore1 = scoreWordLength(wordShared.length);
    const expectedScore0 = expectedScore1 + scoreWordLength(wordUnique0.length) * 2;
    expect(state.players[1]!.score).toBe(expectedScore1);
    expect(state.players[0]!.score).toBe(expectedScore0);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0] });
  });

  it('spielt mit eigenem Lernstoff: Stammwort zählt selbst, Folgerunden bleiben geheim, Lernstand meldet', () => {
    const items: TermItem[] = [
      { kind: 'term', id: 'bio:1', term: 'Photosynthese', explanation: 'Licht zu Zucker', taboo: [], hints: [] },
      { kind: 'term', id: 'bio:2', term: 'Mitochondrium', explanation: 'Kraftwerk der Zelle', taboo: [], hints: [] },
      { kind: 'term', id: 'bio:3', term: 'Zellmembran', explanation: 'Hülle der Zelle', taboo: [], hints: [] },
      { kind: 'term', id: 'bio:4', term: 'Chloroplast', explanation: 'Grünes Organell', taboo: [], hints: [] },
      { kind: 'term', id: 'bio:5', term: 'Ribosomen', explanation: 'Bauen Proteine', taboo: [], hints: [] },
    ];
    const lern = encodeLearnOption({ name: 'Biologie', kind: 'term', items });
    let state = start({ lern, rounds: '3', minLength: '3' }, 2, 'own-salad');

    expect(state.own).toBe('Biologie');
    expect(items.map((i) => normalizeSaladWord(i.term))).toContain(state.currentStem);

    // Künftige Stammwörter und Zeilen-IDs bleiben in playerView verborgen
    const view0 = gameModule.playerView(state, 0);
    expect(view0.stemWords).toEqual([]);
    expect(view0.stemDisplays).toEqual([]);
    expect(view0.stemHints).toEqual([]);
    expect(view0.stemRows).toEqual([]);

    // Das Stammwort selbst zählt als gültiger Zug
    expect(gameModule.isLegal!(state, 0, { type: 'submit', word: state.currentStem })).toBe(true);
    state = gameModule.applyMove(state, 0, { type: 'submit', word: state.currentStem }).state;
    expect(state.players[0]!.foundWords).toContain(state.currentStem);

    // Runde beenden -> Lernstand meldet sicher für Platz 0, unsicher für Platz 1
    state = gameModule.applyMove(state, 0, { type: 'finishRound' }).state;
    state = gameModule.applyMove(state, 1, { type: 'finishRound' }).state;
    expect(learningReport(state, 0)).toHaveLength(1);
    expect(learningReport(state, 0)[0]!.sure).toBe(true);
    expect(learningReport(state, 1)[0]!.sure).toBe(false);
  });
});

describe('Wort-Salat – Vertrag', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 4], randomGames: 16 })) {
    test(check.name, check.run, 60_000);
  }
});
