/*
 * Eingebaute Rätsel nach Klassenstufe (Kindergarten bis Klasse 13): Form der Fragen, und jedes Spiel mit Auswahlfragen kommt mit
 * jeder Stufe zustande.
 */
import { describe, expect, it } from 'vitest';
import { decodeLearnOption, encodeLearnOption, resolveOptions, type AnyGameModule } from '../packages/engine/src';
import { CLASS_LEVELS, classRiddles } from '../packages/engine/src/raetsel';

const modules = import.meta.glob<{ gameModule: AnyGameModule }>('../packages/games/*/src/index.ts', { eager: true });
const quizGames = Object.values(modules)
  .map((m) => m.gameModule)
  .filter((g) => g.info.learn?.kinds.includes('choice'));

describe('Rätsel nach Klassenstufe', () => {
  it('hat je Stufe 40 eindeutige Fragen mit vier verschiedenen Antworten', () => {
    const seen = new Set<string>();
    for (const level of CLASS_LEVELS) {
      const items = classRiddles(level);
      expect(items.length, `Stufe ${level}`).toBe(40);
      for (const item of items) {
        const options = [item.correct, ...item.wrong];
        expect(new Set(options.map((o) => o.trim())).size, `${item.id} ${item.question}`).toBe(4);
        const key = `${item.question}|${item.image ?? ''}|${item.correct}`;
        expect(seen.has(key), `doppelt: ${item.id} ${key}`).toBe(false);
        seen.add(key);
      }
    }
  });

  it('kommt im Kindergarten ohne Lesen der Antworten aus', () => {
    for (const item of classRiddles(0)) for (const option of [item.correct, ...item.wrong]) expect(option, item.question).not.toMatch(/\p{L}/u);
  });

  it('passt vollständig in die Option einer Partie', () => {
    for (const level of CLASS_LEVELS) {
      const value = encodeLearnOption({ name: 'Rätsel', kind: 'choice', items: classRiddles(level) as never });
      expect(decodeLearnOption(value)?.items.length, `Stufe ${level}`).toBe(40);
    }
  });

  it.each(quizGames.map((g) => [g.info.id, g] as const))('%s startet mit jeder Stufe und fragt daraus', (_id, game) => {
    for (const level of CLASS_LEVELS) {
      const items = classRiddles(level);
      expect(items.length).toBeGreaterThanOrEqual(game.info.learn!.min);
      const lern = encodeLearnOption({ name: 'Rätsel', kind: 'choice', items: items as never });
      const options = resolveOptions(game, { lern, stoff: lern, aufgaben: 'an' });
      expect(() => game.setup(game.info.players.min, options, `stufe-${level}`), `Stufe ${level}`).not.toThrow();
    }
  });
});
