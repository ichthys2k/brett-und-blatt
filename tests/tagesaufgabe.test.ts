import {
  dailyDate,
  dailyDateOf,
  dailyOptions,
  dailySeed,
  inlineBotRunner,
  LocalSession,
  recordSheet,
  resolveOptions,
  sanitizeSheetBook,
  sheetKey,
  sheetOptions,
  sheetScore,
  withQuiz,
  SHEET_SEED_PATTERN,
  type AnyGameModule,
  type SessionConfig,
} from '../packages/engine/src';
import { describe, expect, it } from 'vitest';
import { gameModule as monasteryGarden } from '../packages/games/monastery-garden/src';
import { gameModule as scrabble } from '../packages/games/scrabble/src';
import { gameModule as solitaire } from '../packages/games/solitaire/src';
import { gameModule as targetNumber } from '../packages/games/target-number/src';
import { gameModule as wordSalad } from '../packages/games/word-salad/src';

/* Tagesaufgabe, gleiches Blatt und eigene Bestwerte (#2369). */

const modules = [solitaire, targetNumber, monasteryGarden, wordSalad, scrabble] as unknown as AnyGameModule[];

function config(module: AnyGameModule, seed: string, options = {}): SessionConfig {
  return {
    gameId: module.info.id,
    seats: Array.from({ length: module.info.daily!.seats }, (_, i) => ({ kind: i === 0 ? ('human' as const) : ('bot' as const), name: `Platz ${i + 1}`, level: 'medium' as const })),
    options: resolveOptions(module, options),
    seed,
    time: { kind: 'none' },
  };
}

describe('Startwert der Tagesaufgabe', () => {
  it('wechselt nach dem Datum in Europe/Berlin', () => {
    expect(dailyDate(Date.UTC(2026, 11, 23, 22, 59))).toBe('2026-12-23');
    expect(dailyDate(Date.UTC(2026, 11, 23, 23, 0))).toBe('2026-12-24');
    expect(dailyDate(Date.UTC(2026, 5, 30, 22, 0))).toBe('2026-07-01');
  });

  for (const module of modules) {
    const id = module.info.id;
    it(`${id}: gleiche Aufgabe auf allen Geräten, je Datum eine andere`, () => {
      const options = dailyOptions(module);
      const seed = dailySeed('2026-12-23', module, options);
      expect(seed).toMatch(SHEET_SEED_PATTERN);
      // Darstellung und Reihenfolge der Angaben ändern nichts.
      expect(dailySeed('2026-12-23', module, { ...resolveOptions(module, options), deckStyle: 'two-color', helper: 'off' })).toBe(seed);
      expect(dailySeed('2026-12-24', module, options)).not.toBe(seed);
      expect(dailyDateOf(seed, module, options)).toBe('2026-12-23');
      expect(dailyDateOf('abc123', module, options)).toBeNull();
      const setup = () => module.setup(module.info.daily!.seats, resolveOptions(module, options), seed);
      expect(setup()).toEqual(setup());
      expect(sheetKey(module, config(module, seed, options))).not.toBeNull();
      // Vor dem Ende gibt es keinen Wert.
      expect(module.dailyScore!(setup(), 0)).toBeNull();
    });
  }

  it('Patiencen teilen als Tagesaufgabe nur Lösbares aus, die Ziehzahl zählt nur bei Klondike', () => {
    const module = solitaire as unknown as AnyGameModule;
    expect(dailyOptions(module).solvable).toBe('yes');
    expect(sheetOptions(module, { variant: 'freecell', draw: '3' })).not.toHaveProperty('draw');
  });

  it('Fragen-Fassungen haben keine Tagesaufgabe', () => {
    expect(withQuiz(targetNumber).info.daily).toBeUndefined();
  });
});

describe('Bestwerte', () => {
  const module = targetNumber as unknown as AnyGameModule;

  async function play(change: Partial<SessionConfig> = {}, assisted = false) {
    const session = new LocalSession(module, { ...config(module, 'abc', { rounds: '3' }), ...change }, { botRunner: inlineBotRunner([module]) });
    for (let i = 0; i < 3; i++) expect(session.submit(0, session.legalMoves(0)[0]!)).toBe(true);
    if (assisted) session.markAssisted();
    return session;
  }

  it('zählt eine selbst gespielte Partie', async () => {
    const session = await play();
    expect(sheetScore(module, session.sheetRun())).toBeGreaterThan(0);
  });

  it('zählt nicht mit Tipp oder Zurücknehmen, auch nach dem Neuladen', async () => {
    const session = await play({}, true);
    const restored = LocalSession.restore(module, structuredClone(session.snapshot()), { botRunner: inlineBotRunner([module]) });
    expect(sheetScore(module, restored.sheetRun())).toBeNull();
  });

  it('zählt keine Züge, die der Computer für dich gemacht hat', async () => {
    const session = await play();
    const run = session.sheetRun();
    expect(sheetScore(module, { ...run, log: run.log.map((entry) => ({ ...entry, cause: 'timeout' as const })) })).toBeNull();
  });

  it('vergleicht nur Gleiches: ein Mensch, ohne eigenen Stoff, je Einstellung und Besetzung', () => {
    const base = config(module, 'abc');
    const key = sheetKey(module, base);
    expect(sheetKey(module, { ...base, seed: 'anders' })).toBe(key);
    expect(sheetKey(module, { ...base, options: resolveOptions(module, { mode: 'target100' }) })).not.toBe(key);
    expect(sheetKey(module, { ...base, seats: [base.seats[0]!, base.seats[0]!] })).toBeNull();
    const salad = wordSalad as unknown as AnyGameModule;
    expect(sheetKey(salad, { ...config(salad, 'abc'), options: { ...resolveOptions(salad), lern: 'x' } })).toBeNull();
  });

  it('jeder Versuch eines Blatts hat seine eigene Kennung', async () => {
    expect((await play()).id).toBe('abc');
    expect((await play({ sheet: true, attempt: 'zwei' })).id).toBe('abc.zwei');
  });

  it('merkt den besten Wert und den der jüngsten Tagesaufgabe', () => {
    let record = recordSheet({}, '["a"]', 40, 'higher', '2026-12-23');
    expect(record.isBest).toBe(true);
    record = recordSheet(record.book, '["a"]', 30, 'higher', '2026-12-24');
    expect(record.isBest).toBe(false);
    expect(record.entry).toEqual({ best: 40, day: { date: '2026-12-24', best: 30 } });
    // Ein alter Link überschreibt den heutigen Wert nicht.
    record = recordSheet(record.book, '["a"]', 50, 'higher', '2026-12-01');
    expect(record.entry).toEqual({ best: 50, day: { date: '2026-12-24', best: 30 } });
    expect(recordSheet(record.book, '["b"]', 90, 'lower', null).isBest).toBe(true);
    expect(recordSheet(recordSheet({}, '["b"]', 90, 'lower', null).book, '["b"]', 95, 'lower', null).entry.best).toBe(90);
    expect(sanitizeSheetBook(JSON.parse(JSON.stringify(record.book)))).toEqual(record.book);
    expect(sanitizeSheetBook({ __proto__x: { best: 1 }, '["c"]': { best: 'x' } })).toEqual({});
  });
});
