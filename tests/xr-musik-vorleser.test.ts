import { describe, expect, it, vi } from 'vitest';
import { klaenge } from '../apps/xr/klaenge';
import { nextSpeechMode, getAudioSettings } from '../apps/xr/src/audio-settings';
import { musicVariantOf, playlistForGame } from '../apps/xr/src/music';
import { spokenQuestionOf } from '../apps/xr/src/scene/spoken-question';
import { settingsBlock } from '../apps/xr/src/scene/settings-tabs';
import type { GameMessage } from '../packages/online/src';
import { recordingIdsIn, speechHash, speechText } from '../apps/web/src/lib/vorleserKeys';

const game = (gameId: string, view: unknown, extra: Partial<GameMessage> = {}) => ({ gameId, view, yourSeat: 0, result: null, legalMoves: [], seats: [], ...extra }) as unknown as GameMessage;

describe('VR: Musik', () => {
  it('nimmt die Playlist des Spiels, auch für „Mit Fragen“, und die eigene Wahl', () => {
    expect(playlistForGame(game('chess', {}), {})).toBe('denkraum');
    expect(playlistForGame(game('quiz-chess', {}), {})).toBe('denkraum');
    expect(playlistForGame(game('chess', {}), { chess: 'kartentisch' })).toBe('kartentisch');
    expect(playlistForGame(game('chess', {}), { chess: 'gibt-es-nicht' })).toBe('denkraum');
  });

  it('wechselt wie die Web-App mit dem Zustand', () => {
    expect(musicVariantOf(game('uno', { options: { variant: 'flip' }, activeSide: 'dark' }))).toBe('dark');
    expect(playlistForGame(game('uno', { options: { variant: 'flip' }, activeSide: 'dark' }), {})).toBe('eins-dunkel');
    expect(musicVariantOf(game('treasure-ladder', { stage: 11 }))).toBe('high');
    expect(musicVariantOf(game('treasure-ladder', { stage: 2 }))).toBeNull();
  });

  it('schaltet Musik und Vorlesen in den Einstellungen, Reiter Ton', () => {
    const nothing = () => {};
    const rows = () => settingsBlock('sound', nothing, { adjust: { up: nothing, down: nothing, closer: nothing, farther: nothing, reset: nothing, turnLeft: nothing, turnRight: nothing } }).rows;
    expect(rows().length).toBeLessThanOrEqual(7);
    expect(getAudioSettings().musicOff).toBe(false);
    rows()[2]![1]!.press();
    expect(getAudioSettings().musicOff).toBe(true);
    rows()[2]![2]!.press();
    expect(getAudioSettings()).toMatchObject({ musicOff: false, music: 0.35 });
    expect(nextSpeechMode('off')).toBe('button');
    rows()[3]![0]!.press();
    expect(getAudioSettings().speechMode).toBe('auto');
  });
});

describe('VR: Vorleser', () => {
  it('findet die Aufnahme über denselben Schlüssel wie die Web-App', () => {
    expect(recordingIdsIn({ [speechHash('Was ist 3/4?')]: 'abc' }, speechText('  Was ist   3/4? '))).toEqual(['abc']);
    expect(recordingIdsIn({}, 'Frage')).toBeNull();
  });

  it('liest Frage und Antworten aus der Sicht', () => {
    const q = { question: 'Wie viele?', options: ['zwei', 'drei'], correct: -1 };
    expect(spokenQuestionOf(game('quiz-chess', { quiz: { current: [q] } }))?.parts).toEqual(['Wie viele?', 'A', 'zwei', 'B', 'drei']);
    expect(spokenQuestionOf(game('button-quiz', { questions: [{ text: 'Frage', options: ['x'] }], round: 0 }))?.parts).toEqual(['Frage', 'A', 'x']);
    expect(spokenQuestionOf(game('bible-quiz', { currentQuestion: { prompt: 'Wer?', shuffledOptions: ['Noah'] } }))?.parts).toEqual(['Wer?', 'A', 'Noah']);
    expect(spokenQuestionOf(game('estimate', { questions: [{ text: 'Wie hoch?' }], round: 0 }))?.parts).toEqual(['Wie hoch?']);
  });

  it('schweigt ohne Frage und nach dem Ende', () => {
    expect(spokenQuestionOf(game('quiz-chess', { quiz: { current: [null] } }))).toBeNull();
    expect(spokenQuestionOf(game('estimate', { questions: [{ text: 'x' }], round: 0 }, { result: { kind: 'draw' } as never }))).toBeNull();
  });
});

describe('VR: Klangdateien', () => {
  it('baut auch ohne das Klang-Repo, nur mit Hinweis', () => {
    vi.stubEnv('KLAENGE_DIR', '');
    const plugin = klaenge() as unknown as { configResolved: (config: unknown) => void; generateBundle: () => void };
    const warn = vi.fn();
    plugin.configResolved({ root: '/gibt-es-nicht/apps/xr', logger: { warn } });
    const emitFile = vi.fn();
    plugin.generateBundle.call({ emitFile } as never);
    expect(warn).toHaveBeenCalledOnce();
    expect(emitFile).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});
