import { describe, expect, it, vi } from 'vitest';

describe('ladeKataloge', () => {
  it('liest erst beim ersten Gebrauch, nicht schon beim Laden des Servers', async () => {
    // Die Testeinrichtung setzt alle Kataloge selbst; deshalb mit frischen Modulen prüfen.
    vi.resetModules();
    const { ladeKataloge } = await import('../src/kataloge');
    const { hasDuelCatalog } = await import('@brett-und-blatt/game-describe-duel');
    // Beim Start des Workers ist die Rechenzeit knapp: Ein Import darf noch nichts einlesen.
    expect(hasDuelCatalog()).toBe(false);
    ladeKataloge();
    ladeKataloge();
    expect(hasDuelCatalog()).toBe(true);
  });
});
