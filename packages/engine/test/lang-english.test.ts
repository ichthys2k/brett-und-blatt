import { describe, expect, it } from 'vitest';
import { buildParadigm, ENGLISH_IRREGULAR, englishEd, englishIng, englishPlural, englishS } from '../src/lang';

/* Formengenerator Englisch (#2006). */

const cells = (paradigm: string, word: string, stems = '') => buildParadigm({ language: 'en', paradigm, word, stems }).cells;
const line = (paradigm: string, word: string, stems = ''): string => cells(paradigm, word, stems).map((c) => c.forms.join('/')).join(' ');

describe('Englisch: Schreibregeln', () => {
  it('-s', () => expect(['go', 'watch', 'try', 'play', 'miss', 'fix', 'have', 'like', 'do'].map(englishS)).toEqual(['goes', 'watches', 'tries', 'plays', 'misses', 'fixes', 'has', 'likes', 'does']));
  it('-ing', () => expect(['run', 'make', 'lie', 'see', 'open', 'begin', 'visit', 'panic', 'travel', 'play', 'eat', 'be'].map((w) => englishIng(w)[0])).toEqual(['running', 'making', 'lying', 'seeing', 'opening', 'beginning', 'visiting', 'panicking', 'travelling', 'playing', 'eating', 'being']));
  it('-ed', () => expect(['stop', 'like', 'try', 'play', 'prefer', 'offer', 'agree', 'rain', 'travel'].map((w) => englishEd(w)[0])).toEqual(['stopped', 'liked', 'tried', 'played', 'preferred', 'offered', 'agreed', 'rained', 'travelled']));
  it('Plural', () =>
    expect(['box', 'baby', 'boy', 'knife', 'roof', 'photo', 'potato', 'sheep', 'mouse', 'woman', 'church', 'sister-in-law', 'German', 'stomach'].map((w) => englishPlural(w)[0])).toEqual(['boxes', 'babies', 'boys', 'knives', 'roofs', 'photos', 'potatoes', 'sheep', 'mice', 'women', 'churches', 'sisters-in-law', 'Germans', 'stomachs']));
  it('ohne Plural oder unklar: Meldung statt falscher Form', () => {
    expect(() => englishPlural('information')).toThrow(/nicht zählbar/);
    expect(() => englishPlural('thesis')).toThrow(/feste Form/);
  });
});

describe('Englisch: unregelmäßige Verben', () => {
  it('die Liste ist groß genug, vollständig und in vier Stufen geteilt', () => {
    const all = Object.entries(ENGLISH_IRREGULAR);
    expect(all.length).toBeGreaterThanOrEqual(150);
    for (const [word, v] of all) {
      expect(v.past.every(Boolean) && v.past.length > 0, word).toBe(true);
      expect(v.participle.length > 0 || word === 'can', word).toBe(true);
      expect(v.german, word).toBeTruthy();
    }
    expect([...new Set(all.map(([, v]) => v.level))].sort()).toEqual([1, 2, 3, 4]);
  });
  it('mehrere gültige Formen und be', () => {
    expect(line('verb-irr', 'go')).toBe('go goes went gone going');
    expect(line('verb-irr', 'learn')).toBe('learn learns learnt/learned learnt/learned learning');
    expect(line('verb-irr', 'be')).toBe('be am is are was were been being');
    expect(line('verb-irr', 'read')).toBe('read reads read read reading');
  });
  it('typische Fehler sind nie gültige Formen', () => {
    for (const word of Object.keys(ENGLISH_IRREGULAR)) for (const c of cells('verb-irr', word)) for (const e of c.errors ?? []) expect(c.forms, `${word} ${c.key}`).not.toContain(e);
    expect(cells('verb-irr', 'go').find((c) => c.key === 'past')!.errors).toEqual(expect.arrayContaining(['goed', 'gone']));
  });
  it('regelmäßig oder unregelmäßig wird geprüft', () => {
    expect(() => cells('verb-reg', 'go')).toThrow(/verb-irr/);
    expect(() => cells('verb-irr', 'play')).toThrow(/Liste/);
  });
});

describe('Englisch: Steigerung', () => {
  it('Regeln und Ausnahmen', () => {
    expect(['big', 'happy', 'careful', 'good', 'bad', 'far', 'nice', 'old', 'shy', 'expensive'].map((w) => line('adjective', w))).toEqual([
      'big bigger biggest', 'happy happier happiest', 'careful more careful most careful', 'good better best', 'bad worse worst', 'far further/farther furthest/farthest', 'nice nicer nicest', 'old older oldest', 'shy shier/shyer shiest/shyest', 'expensive more expensive most expensive',
    ]);
  });
  it('zweisilbige brauchen eine Angabe', () => {
    expect(() => line('adjective', 'modern')).toThrow(/er\/more/);
    expect(line('adjective', 'modern', 'more')).toBe('modern more modern most modern');
    expect(line('adjective', 'clever', 'er/more')).toBe('clever cleverer/more clever cleverest/most clever');
  });
});
