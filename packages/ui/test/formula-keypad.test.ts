import { describe, expect, it } from 'vitest';
import { latexToAnswer } from '@brett-und-blatt/engine';
import { FORMULA_PAGES, KEYPAD } from '../src/answerTools/formel/keypad';

describe('Tastatur des Formeleditors (#1893)', () => {
  for (const page of FORMULA_PAGES) {
    const keys = KEYPAD[page];
    it(`${page}: vier Spalten, eindeutige Kennungen, Namen für Bildschirmleser`, () => {
      expect(keys.length % 4).toBe(0);
      expect(new Set(keys.map((k) => k.id)).size).toBe(keys.length);
      for (const k of keys) {
        expect(k.aria.trim(), k.id).not.toBe('');
        expect(Boolean(k.insert) !== Boolean(k.command), k.id).toBe(true);
      }
    });
    it(`${page}: jede einfügbare Taste liefert gelesenen Text (Felder gefüllt)`, () => {
      for (const k of keys.filter((x) => x.insert)) {
        const filled = k.insert!.replace(/#@/g, '1').replace(/#\?/g, '2');
        const text = latexToAnswer(`1${filled}`) ?? latexToAnswer(filled);
        expect(text, `${k.id}: ${filled}`).not.toBeNull();
      }
    });
  }
});
