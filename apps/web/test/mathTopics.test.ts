import { describe, expect, it } from 'vitest';
import { MATH_TOPICS } from '../src/lib/mathTopics';

/*
 * Mathe-Spiele im Lernen-Hub (#1131): Jede Voreinstellung nennt ein vorhandenes Spiel und nur Optionen, die es dort gibt.
 */

const modules = import.meta.glob<{ gameModule: { info: { id: string }; options: { id: string; choices: { value: string }[] }[] } }>('../../../packages/games/*/src/index.ts', { eager: true });
const byId = new Map(Object.values(modules).map((m) => [m.gameModule.info.id, m.gameModule]));

describe('Mathe-Themen im Hub (#1131)', () => {
  it('haben eindeutige Kennungen und je mindestens ein Spiel', () => {
    expect(new Set(MATH_TOPICS.map((t) => t.id)).size).toBe(MATH_TOPICS.length);
    for (const t of MATH_TOPICS) expect(t.games.length, t.id).toBeGreaterThan(0);
  });

  it.each(MATH_TOPICS.flatMap((t) => t.games.map((g) => [t.id, g] as const)))('%s: Voreinstellung passt zum Spiel', (_topic, preset) => {
    const module = byId.get(preset.gameId);
    expect(module, preset.gameId).toBeDefined();
    for (const [id, value] of Object.entries(preset.options)) {
      const option = module!.options.find((o) => o.id === id);
      expect(option, `${preset.gameId}: Option ${id}`).toBeDefined();
      expect(option!.choices.map((c) => c.value), `${preset.gameId}: ${id}=${value}`).toContain(value);
    }
  });
});
