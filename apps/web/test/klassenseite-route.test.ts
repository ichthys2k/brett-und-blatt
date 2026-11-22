/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { pageAddress, parseRoute, paths } from '../src/lib/router';

// #578: Die Klassenseite darf die Adresse nicht auf „#/klassen“ umschreiben, sonst springt useRoute auf die Übersicht.
// Seit #697 gibt es nur noch die Konsolen-Klassenseite (`console/classes/`).
const quellen = Object.values(import.meta.glob<string>('../src/console/classes/*.tsx', { eager: true, query: '?raw', import: 'default' })).join('\n');

describe('Klassenseite (#578)', () => {
  it('die Route bleibt auf der Klassenseite, solange der Hash den Code trägt', () => {
    expect(parseRoute(paths.class('ABC123'))).toEqual({ name: 'class', code: 'ABC123' });
  });

  it('die Klassenseite schreibt die Adresse nicht auf die Übersicht um', () => {
    expect(quellen.length).toBeGreaterThan(0);
    expect(quellen).not.toMatch(/replaceState/);
  });

  it('die Tafel nennt die Adresse der laufenden Seite', () => {
    expect(pageAddress({ origin: 'https://spiele.lipponer.de', pathname: '/' }, paths.classes)).toBe('https://spiele.lipponer.de/#/klassen');
    expect(quellen).not.toContain('brett-und-blatt.de/klassen');
  });
});
