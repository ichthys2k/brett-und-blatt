import { resolveOptions } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../../../packages/games/tic-tac-toe/src';
import { gameModule as pokerModule } from '../../../packages/games/poker/src';
import { gameModule as skatModule } from '../../../packages/games/skat/src';
import { gameModule as maexleModule } from '../../../packages/games/maexle/src';
import { toSeatConfigs } from '../src/lib/setupDraft';
import { defaultDraft, figureBotsOf, humansMissing, pickFigureBots, visibleOptionsOf, withoutHidden } from '../src/lib/setupDraftCore';
import type { LoadedGame } from '../src/lib/registry';

const game = { info: gameModule.info, module: gameModule, ui: {} as never } as unknown as LoadedGame;

describe('Partie-Vorbereitung ohne Speicher (#611)', () => {
  it('defaultDraft: Mensch gegen Computer, gemütliche Zeit, Vorgabe-Optionen', () => {
    const draft = defaultDraft(game);
    expect(draft.seats.map((s) => s.kind)).toEqual(['human', 'bot']);
    expect(draft.time).toBe('relaxed');
    expect(draft.options).toEqual(resolveOptions(gameModule));
  });

  it('withoutHidden entfernt verborgene Optionen', () => {
    const hiddenGame = {
      ...game,
      module: { ...gameModule, options: [...gameModule.options, { id: 'geheim', label: 'Geheim', hidden: true, default: '', choices: [] }] },
    } as unknown as LoadedGame;
    const draft = { ...defaultDraft(game), options: { ...resolveOptions(gameModule), geheim: 'x' } };
    expect(withoutHidden(hiddenGame.module, draft).options).not.toHaveProperty('geheim');
    expect(visibleOptionsOf(hiddenGame, draft).some((spec) => spec.id === 'geheim')).toBe(false);
  });

  it('humansMissing zählt fehlende Menschen', () => {
    const draft = defaultDraft(game);
    expect(humansMissing(game, draft)).toBe(0);
    expect(humansMissing(game, { ...draft, seats: draft.seats.map((s) => ({ ...s, kind: 'bot' as const })) })).toBe(1);
  });

  describe('zufällige Märchenfiguren als Gegner', () => {
    const humanAndBots = (count: number) => [{ kind: 'human' as const, name: 'Ich', level: 'medium' as const }, ...Array.from({ length: count }, () => ({ kind: 'bot' as const, name: '', level: 'medium' as const }))];

    for (const [id, module] of [['poker', pokerModule], ['skat', skatModule], ['maexle', maexleModule]] as const) {
      it(`${id}: Bot-Plätze ohne Auswahl bekommen verschiedene Figuren`, () => {
        expect(figureBotsOf(module).length).toBeGreaterThanOrEqual(3);
        const seats = toSeatConfigs(humanAndBots(2), id, module);
        const bots = seats.filter((s) => s.kind === 'bot');
        expect(bots.every((b) => b.kind === 'bot' && b.botId?.startsWith('mst-'))).toBe(true);
        expect(new Set(bots.map((b) => b.kind === 'bot' && b.botId)).size).toBe(2);
      });
    }

    it('eine ausdrücklich gewählte Figur oder der Standard-Bot bleibt', () => {
      const seats = toSeatConfigs([{ kind: 'human', name: 'Ich', level: 'medium' }, { kind: 'bot', name: '', level: 'medium', botId: 'pokerface' }, { kind: 'bot', name: '', level: 'medium', botId: 'mst-wolf' }, { kind: 'bot', name: '', level: 'medium' }], 'poker', pokerModule);
      expect(seats.map((s) => (s.kind === 'bot' ? s.botId : null))).toEqual([null, 'pokerface', 'mst-wolf', expect.stringMatching(/^mst-(?!wolf)/)]);
    });

    it('die Auswahl ist wirklich zufällig und wiederholt sich erst, wenn alle Figuren sitzen', () => {
      const all = figureBotsOf(pokerModule).length;
      expect(pickFigureBots(pokerModule, 2, () => 0)).not.toEqual(pickFigureBots(pokerModule, 2, () => 0.99));
      expect(new Set(pickFigureBots(pokerModule, all)).size).toBe(all);
      expect(pickFigureBots(pokerModule, all + 2)).toHaveLength(all + 2);
    });

    it('Spiele ohne Figuren behalten ihren Bot', () => {
      const seats = toSeatConfigs(humanAndBots(1), 'tic-tac-toe', gameModule);
      expect(seats[1]).toMatchObject({ kind: 'bot' });
      expect((seats[1] as { botId?: string }).botId).toBeUndefined();
    });
  });
});
