import { describe, expect, it } from 'vitest';
import { COMPENDIUM_CATEGORIES, COMPENDIUM_SPECIAL_CATEGORIES } from '../../../packages/engine/src';
import { kompendium } from '../src/kompendium';

const { katalog: kompendiumKatalog, sonderKataloge: kompendiumSonderKataloge } = kompendium();

/*
 * Das Fragen-Kompendium (#1094/#1088) liegt auf dem Server, nicht im Browser-Bundle:
 * Die Web-App holt es über `GET /kompendium/fragen`, Sonderkategorien über `/kompendium/<id>`.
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

  it('liefert die Sonderkategorien (Star Trek, Star Wars) getrennt vom Allgemeinwissen', () => {
    for (const { id } of COMPENDIUM_SPECIAL_CATEGORIES) {
      const katalog = kompendiumSonderKataloge[`/kompendium/${id}`];
      expect(katalog, id).toBeDefined();
      expect(katalog!.version).toMatch(/^[0-9a-f]{8}$/);
      expect(katalog!.questions.length, id).toBe(400);
      expect(new Set(katalog!.questions.map((q) => q.id)).size).toBe(katalog!.questions.length);
      expect(new Set(katalog!.questions.map((q) => q.guid)).size).toBe(katalog!.questions.length);
      for (const level of [1, 2, 3, 4, 5]) {
        expect(katalog!.questions.filter((q) => q.level === level).length, `${id} Stufe ${level}`).toBe(80);
      }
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
