import { describe, expect, it } from 'vitest';
import { parentSection, parseOptionSection } from '../src/console/optionCategories';

describe('Seiten der Einstellungen (#640)', () => {
  it('liest die Seite aus der Adresse, sonst die Liste', () => {
    expect(parseOptionSection('input')).toBe('input');
    expect(parseOptionSection('music')).toBe('music');
    expect(parseOptionSection(undefined)).toBeNull();
    expect(parseOptionSection('unsinn')).toBeNull();
  });
  it('nicht verfügbare Seiten führen zur Liste', () => {
    expect(parseOptionSection('push', ['push'])).toBeNull();
  });
  it('führt von Unterseiten zur Oberseite zurück', () => {
    expect(parentSection('music')).toBe('sound');
    expect(parentSection('pieces')).toBe('look');
    expect(parentSection('look')).toBeNull();
  });
});
