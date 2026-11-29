import { describe, expect, it } from 'vitest';
import { knsColumns, knsLayout, knsLibrarySide } from '../src/konsole/layout';

describe('Hochformat der Konsole (#637)', () => {
  it('knsLayout: Hochformat bei hohem oder schmalem Fenster', () => {
    expect(knsLayout(390, 844)).toBe('portrait');
    expect(knsLayout(360, 640)).toBe('portrait');
    expect(knsLayout(768, 1024)).toBe('portrait');
    expect(knsLayout(650, 500)).toBe('portrait');
    expect(knsLayout(844, 390)).toBe('landscape');
    expect(knsLayout(1280, 800)).toBe('landscape');
    expect(knsLayout(1920, 1080)).toBe('landscape');
  });

  it('knsColumns: zwei bzw. drei Spalten im Hochformat, mehr im Querformat', () => {
    expect(knsColumns(390, 844)).toBe(2);
    expect(knsColumns(360, 640)).toBe(2);
    expect(knsColumns(768, 1024)).toBe(3);
    expect(knsColumns(1280, 800)).toBe(4);
    expect(knsColumns(1920, 1080)).toBe(4);
    expect(knsColumns(844, 390)).toBeGreaterThanOrEqual(3);
  });
});

describe('Schriftgrad (#654)', () => {
  it('größere Grundschrift schaltet früher aufs Hochformat', () => {
    expect(knsLayout(1280, 800, 1)).toBe('landscape');
    expect(knsLayout(1280, 800, 2)).toBe('portrait');
    expect(knsLayout(1920, 1080, 2)).toBe('landscape');
    expect(knsLayout(1280, 800, 0.5)).toBe('landscape');
  });
});

describe('Filter der Bibliothek rechts', () => {
  it('nur auf breiten, ausreichend hohen Bildschirmen im Querformat', () => {
    expect(knsLibrarySide(1920, 1080)).toBe(true);
    expect(knsLibrarySide(1280, 800)).toBe(true);
    expect(knsLibrarySide(1024, 768)).toBe(true);
    expect(knsLibrarySide(960, 600)).toBe(false);
    expect(knsLibrarySide(1280, 500)).toBe(false);
    expect(knsLibrarySide(844, 390)).toBe(false);
    expect(knsLibrarySide(390, 844)).toBe(false);
    expect(knsLibrarySide(800, 1280)).toBe(false);
  });

  it('größere Grundschrift braucht mehr Platz', () => {
    expect(knsLibrarySide(1280, 800, 1.5)).toBe(false);
    expect(knsLibrarySide(1920, 1080, 1.5)).toBe(true);
  });
});
