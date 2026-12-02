import { describe, expect, it } from 'vitest';
import { COMPENDIUM_CATEGORIES } from '../../../packages/engine/src';
import { kompendiumKatalog } from '../src/kompendium';

/*
 * Das Fragen-Kompendium (#1094/#1088) liegt auf dem Server, nicht im Browser-Bundle:
 * Die Web-App holt es über `GET /kompendium/fragen`.
 */
describe('Kompendium-Katalog auf dem Server', () => {
  it('liefert alle Kategorien mit einer Inhaltsversion', () => {
    expect(kompendiumKatalog.questions.length).toBeGreaterThanOrEqual(120);
    expect(kompendiumKatalog.version).toMatch(/^[0-9a-f]{8}$/);
    for (const { id } of COMPENDIUM_CATEGORIES) {
      expect(kompendiumKatalog.questions.filter((q) => q.category === id).length, id).toBeGreaterThanOrEqual(20);
    }
    expect(new Set(kompendiumKatalog.questions.map((q) => q.id)).size).toBe(kompendiumKatalog.questions.length);
    expect(new Set(kompendiumKatalog.questions.map((q) => q.guid)).size).toBe(kompendiumKatalog.questions.length);
    for (const q of kompendiumKatalog.questions) {
      expect(q.grade).toBeGreaterThanOrEqual(3);
      expect(q.grade).toBeLessThanOrEqual(7);
      expect(q.level).toBeGreaterThanOrEqual(1);
      expect(q.level).toBeLessThanOrEqual(5);
    }
  });
});

describe('Wissensrad im Online-Raum', () => {
  it('kennt das Kompendium schon beim Laden des Servers (setup und Bot brauchen es)', async () => {
    const { hasQuestionCatalog, questionCatalog } = await import('@brett-und-blatt/game-knowledge-wheel');
    expect(hasQuestionCatalog()).toBe(true);
    expect(questionCatalog().length).toBe(kompendiumKatalog.questions.length);
  });
});
