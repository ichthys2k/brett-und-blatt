import { describe, expect, it } from 'vitest';
import { checkTextAnswer, checkTypedAnswer, foldText, textAlternatives } from '../src/math';

describe('Wörter tippen (#2010)', () => {
  it('Groß-/Kleinschreibung, Leerzeichen und Satzzeichen am Rand zählen nicht', () => {
    expect(checkTypedAnswer('  Haus. ', 'haus')).toBe(true);
    expect(checkTypedAnswer('ice  cream', 'Ice Cream')).toBe(true);
  });
  it('Akzente und Umlaut-Umschreibungen', () => {
    expect(checkTextAnswer('cafe', 'café')).toBe(true);
    expect(checkTextAnswer('Fuesse', 'Füße')).toBe(true);
  });
  it('a ist nicht ä', () => {
    expect(checkTextAnswer('Wald', 'Wäld', 'streng')).toBe(false);
  });
  it('Alternativen und Klammerteile', () => {
    expect(textAlternatives('(the) house / home')).toEqual(['the house', 'house', 'home']);
    expect(checkTypedAnswer('home', '(the) house / home')).toBe(true);
    expect(checkTypedAnswer('house', '(the) house')).toBe(true);
    expect(checkTypedAnswer('the house', '(the) house')).toBe(true);
    expect(checkTypedAnswer('garden', '(the) house / home')).toBe(false);
  });
  it('Tippfehler je Stufe', () => {
    expect(checkTypedAnswer('Berlim', 'Berlin')).toBe(true);
    expect(checkTypedAnswer('Berlim', 'Berlin', false, undefined, 'streng')).toBe(false);
    expect(checkTypedAnswer('Hund', 'Mund')).toBe(false);
    expect(checkTypedAnswer('Hund', 'Hand', false, undefined, 'locker')).toBe(true);
    expect(checkTypedAnswer('Hand', 'Hund')).toBe(false);
    expect(checkTypedAnswer('Brelin', 'Berlin')).toBe(true); // vertauscht
    expect(checkTypedAnswer('Bxrlxn', 'Berlin')).toBe(false);
  });
  it('Zahlen und strict bleiben genau', () => {
    expect(checkTypedAnswer('1989', '1990')).toBe(false);
    expect(checkTypedAnswer('3/4', '0,75')).toBe(true);
    expect(checkTypedAnswer('Berlim', 'Berlin', true)).toBe(false);
  });
  it('foldText', () => {
    expect(foldText('Größe!')).toBe('groesse');
  });
});
