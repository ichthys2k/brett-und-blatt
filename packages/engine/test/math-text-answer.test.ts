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
  it('Alternativen nur mit Leerzeichen, Schrägstrich in Einheiten bleibt', () => {
    expect(checkTypedAnswer('km', 'km/h')).toBe(false);
    expect(checkTypedAnswer('home', 'house / home')).toBe(true);
    expect(checkTypedAnswer('went', 'went – gone')).toBe(false);
    expect(checkTypedAnswer('went gone', 'went – gone')).toBe(false);
    expect(checkTypedAnswer('went - gone', 'went – gone')).toBe(true);
    expect(checkTypedAnswer('went, gone', 'went – gone')).toBe(true);
  });
  it('Vorzeichen, Terme und Klammern bleiben genau', () => {
    expect(checkTypedAnswer('ab', '-ab')).toBe(false);
    expect(checkTypedAnswer('5', '-5')).toBe(false);
    expect(checkTypedAnswer('sin', 'sin(x)')).toBe(false);
    expect(checkTypedAnswer('1 - 2', '1,2')).toBe(false);
  });
  it('Ziffern in einer Alternative sperren die andere nicht', () => {
    expect(checkTypedAnswer('Wasser', 'H2O / Wasser')).toBe(true);
    expect(checkTypedAnswer('eins', 'eins / 1')).toBe(true);
  });
  it('Tippfehler werden je Wort gezählt', () => {
    expect(checkTypedAnswer('the sun', 'the son')).toBe(false);
  });
  it('Eine andere Antwortmöglichkeit ist kein Tippfehler', () => {
    expect(checkTypedAnswer('wrote', 'write', false, undefined, 'locker', ['wrote', 'written'])).toBe(false);
    expect(checkTypedAnswer('Berlim', 'Berlin', false, undefined, 'normal', ['Paris', 'Rom'])).toBe(true);
    expect(checkTypedAnswer('quiet', 'quite', false, undefined, undefined, ['quiet'])).toBe(false);
  });
  it('strict schaltet nur die Tippfehler ab', () => {
    expect(checkTypedAnswer('Haus', 'haus', true)).toBe(true);
    expect(checkTypedAnswer('Hauss', 'haus', true)).toBe(false);
  });
  it('foldText', () => {
    expect(foldText('Größe!')).toBe('groesse');
  });
});
