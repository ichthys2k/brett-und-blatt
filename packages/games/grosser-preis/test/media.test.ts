import { resolveOptions } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { askModes, boardProblem, classifyMedia, decodeBoard, emptyEntry, encodeBoard, exportBoard, fitSize, gameModule, IMAGE_EDGE, isMediaId, MB, mediaIdsOf, newMediaId, openCell, parseBoard, redactBoard, sanitizeBoard, type PrizeBoard, type PrizeState } from '../src';
import { table } from '../src/tisch';

const image = newMediaId();
const spotImage = newMediaId();
const sound = newMediaId();
const entry = (points: 20 | 40 | 60, question: string, answer: string, extra: object = {}) => ({ ...emptyEntry(points), question, answer, ...extra });

const board: PrizeBoard = {
  title: 'Mit Dateien',
  tags: [],
  categories: [
    {
      name: 'Medien',
      entries: [entry(20, 'Was ist zu sehen?', 'Eine Kuh', { media: image, wrong: ['Ein Pferd'] }), entry(40, 'Wo liegt Ulm?', 'An der Donau', { media: spotImage, spot: true }), entry(60, 'Ordne die Töne', '', { media: sound, order: ['tief', 'mittel', 'hoch'] })],
    },
    { name: 'Ohne', entries: [entry(20, 'Wer bellt?', 'Hund')] },
  ],
};
const value = encodeBoard(board);
const start = (seats: number, opts: Record<string, string> = {}): PrizeState => gameModule.setup(seats, resolveOptions(gameModule, { tafel: value, ...opts }), 'x');
const pick = (state: PrizeState, column: number, row: number) => gameModule.applyMove(state, 0, { type: 'pick', column, row }).state;

describe('grosser-preis: Dateien auf der Tafel, allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 5], randomGames: 4, extraOptionSets: [{ tafel: value }, { tafel: value, mode: 'royale' }] })) test(check.name, check.run, 180_000);
});

describe('grosser-preis: Kennungen und Grenzen', () => {
  it('Kennungen sind zufällig und nur sie werden übernommen', () => {
    expect(isMediaId(newMediaId())).toBe(true);
    expect(newMediaId()).not.toBe(newMediaId());
    for (const bad of ['ferienfoto.jpg', 'https://beispiel.de/a.mp3', 'blob:abc', 'm123']) {
      const clean = sanitizeBoard({ title: 'x', categories: [{ name: 'a', entries: [{ points: 20, question: 'f', answer: 'a', media: bad, spot: true }] }] })!;
      expect(clean.categories[0]!.entries[0]).not.toHaveProperty('media');
      expect(clean.categories[0]!.entries[0]).not.toHaveProperty('spot');
    }
  });

  it('Endung und Größe entscheiden, mit verständlicher Meldung', () => {
    expect(classifyMedia('Lied.MP3', MB)).toEqual({ kind: 'audio', type: 'audio/mpeg' });
    expect(classifyMedia('a.m4a', MB)).toEqual({ kind: 'audio', type: 'audio/mp4' });
    expect(classifyMedia('a.webm', MB)).toEqual({ kind: 'video', type: 'video/webm' });
    expect(classifyMedia('a.svg', 10)).toHaveProperty('error');
    expect(classifyMedia('a.mp3', 11 * MB)).toEqual({ error: expect.stringContaining('höchstens 10 MB') });
    expect(classifyMedia('a.mp4', 51 * MB)).toHaveProperty('error');
    expect(classifyMedia('a.png', 0)).toHaveProperty('error');
    expect(fitSize(4000, 2000)).toEqual({ width: IMAGE_EDGE, height: IMAGE_EDGE / 2 });
    expect(fitSize(300, 200)).toEqual({ width: 300, height: 200 });
  });

  it('der Optionswert trägt Kennung und „nur mündlich“, sonst nichts von der Datei', () => {
    expect(decodeBoard(value)).toEqual(sanitizeBoard(board));
    expect(mediaIdsOf([decodeBoard(value)!])).toEqual([image, spotImage, sound]);
    expect(boardProblem(board)).toBeNull();
    expect(redactBoard(value)).not.toContain(image);
  });

  it('Datei und Code zum Teilen nehmen Medien nicht mit', () => {
    const json = exportBoard(board);
    expect(json).not.toMatch(new RegExp(`${image}|${spotImage}|${sound}|spot`));
    expect(mediaIdsOf([parseBoard(json).board])).toEqual([]);
    // Auch eine untergeschobene Kennung in einer fremden Datei wird nicht übernommen.
    const forged = JSON.stringify({ title: 'x', categories: [{ name: 'a', questions: [{ points: 20, question: 'f', answer: 'a', media: image }] }] });
    expect(mediaIdsOf([parseBoard(forged).board])).toEqual([]);
  });
});

describe('grosser-preis: Dateien im Spiel', () => {
  it('andere Plätze kennen Kennungen erst beim offenen Feld und nie die Lösung', () => {
    const s = start(5);
    for (const view of [gameModule.playerView(s, 1), gameModule.playerView(s, 'spectator')]) expect(JSON.stringify(view)).not.toMatch(/"media"|"spot"/);
    const open = pick(s, 0, 0);
    const child = gameModule.playerView(open, 1);
    expect(openCell(child)!.question).toMatchObject({ media: image, answer: '' });
    expect(JSON.stringify(child)).not.toMatch(new RegExp(`${spotImage}|${sound}|Eine Kuh|An der Donau`));
  });

  it('„Stelle im Bild zeigen“: nur mündlich oder Buzzer', () => {
    expect(askModes(pick(start(5), 0, 1))).toEqual(['buzz']);
    expect(askModes(pick(start(5), 0, 0))).toContain('choice');
  });

  it('Battle Royale lässt Felder mit Dateien weg', () => {
    const s = start(4, { mode: 'royale' });
    expect(s.royale!.pile.map((q) => q.question)).toEqual(['Wer bellt?']);
  });

  it('nur Felder mit Dateien: statt Battle Royale läuft die Quizshow', () => {
    const only = encodeBoard({ ...board, categories: [board.categories[0]!] });
    expect(gameModule.setup(4, resolveOptions(gameModule, { tafel: only, mode: 'royale' }), 'x').royale).toBeNull();
  });

  it('das Schild im 3D-Tisch weist auf die Datei hin, ohne die Kennung zu zeigen', () => {
    const s = pick(start(1), 0, 0);
    const sign = JSON.stringify(table(s, gameModule.legalMoves(s, 0), 0));
    expect(sign).toContain('Bild/Ton dazu');
    expect(sign).not.toContain(image);
  });
});
