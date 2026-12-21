import { describe, expect, it } from 'vitest';
import { buildParadigm, type Paradigm } from '../src/lang';

/* Formengenerator Deutsch (#2006). */

const P = (paradigm: string, word: string, stems = ''): Paradigm => buildParadigm({ language: 'de', paradigm, word, stems });
const group = (p: Paradigm, title: string): string => p.cells.filter((c) => c.group === title).map((c) => c.forms[0]).join(', ');

describe('Deutsch: starke und unregelmäßige Verben', () => {
  it('gehen', () => {
    const p = P('verb-stark', 'gehen');
    expect(group(p, 'Präsens')).toBe('gehe, gehst, geht, gehen, geht, gehen');
    expect(group(p, 'Präteritum')).toBe('ging, gingst, ging, gingen, gingt, gingen');
    expect(group(p, 'Perfekt')).toBe('bin gegangen, bist gegangen, ist gegangen, sind gegangen, seid gegangen, sind gegangen');
    expect(group(p, 'Plusquamperfekt').split(', ')[0]).toBe('war gegangen');
    expect(group(p, 'Futur I').split(', ')[0]).toBe('werde gehen');
    expect(p.cells.some((c) => c.traits['genus-verbi'] === 'passiv')).toBe(false);
  });
  const third: Record<string, string> = { geben: 'gibt gab gegeben', lesen: 'liest las gelesen', nehmen: 'nimmt nahm genommen', essen: 'isst aß gegessen', laufen: 'läuft lief gelaufen', halten: 'hält hielt gehalten', treten: 'tritt trat getreten', laden: 'lädt lud geladen', denken: 'denkt dachte gedacht', bringen: 'bringt brachte gebracht', kennen: 'kennt kannte gekannt', wissen: 'weiß wusste gewusst', können: 'kann konnte gekonnt', werden: 'wird wurde geworden', haben: 'hat hatte gehabt', finden: 'findet fand gefunden', waschen: 'wäscht wusch gewaschen', heißen: 'heißt hieß geheißen' };
  for (const [verb, right] of Object.entries(third))
    it(`${verb}: ${right}`, () => {
      const p = P('verb-stark', verb);
      const f = (key: string) => p.cells.find((c) => c.key === key)!.forms[0];
      expect([f('pr-3s'), f('pt-3s'), p.cells.find((c) => c.traits.modus === 'partizip2')!.forms[0]].join(' ')).toBe(right);
    });
  it('Konjunktiv und Imperativ', () => {
    expect(P('verb-stark', 'geben').cells.find((c) => c.key === 'k2-3s')!.forms).toEqual(['gäbe']);
    expect(P('verb-stark', 'helfen').cells.find((c) => c.key === 'k2-3s')!.forms).toEqual(['hülfe', 'hälfe']);
    expect(group(P('verb-stark', 'sein'), 'Konjunktiv I')).toBe('sei, seist, sei, seien, seiet, seien');
    expect(group(P('verb-stark', 'geben'), 'Imperativ')).toBe('gib, gebt');
  });
  it('Passiv nur, wo es eins gibt', () => {
    expect(group(P('verb-stark', 'lesen'), 'Präteritum Passiv')).toContain('wurde gelesen');
    expect(group(P('verb-stark', 'lesen'), 'Perfekt Passiv')).toContain('ist gelesen worden');
    expect(group(P('verb-stark', 'können'), 'Präsens Passiv')).toBe('');
  });
  it('trennbar und untrennbar', () => {
    expect(group(P('verb-stark', 'ankommen', 'an|kommen, sein'), 'Präsens')).toBe('komme an, kommst an, kommt an, kommen an, kommt an, kommen an');
    expect(group(P('verb-stark', 'ankommen', 'an|kommen, sein'), 'Perfekt')).toContain('ist angekommen');
    expect(group(P('verb-stark', 'verstehen', 'haben'), 'Perfekt')).toContain('hat verstanden');
    expect(group(P('verb-schwach', 'übersetzen', 'über~setzen'), 'Perfekt')).toContain('hat übersetzt');
    expect(() => P('verb-stark', 'ankommen')).toThrow(/an\|kommen/);
  });
});

describe('Deutsch: schwache Verben', () => {
  const third: Record<string, string> = { machen: 'macht machte gemacht', arbeiten: 'arbeitet arbeitete gearbeitet', atmen: 'atmet atmete geatmet', rechnen: 'rechnet rechnete gerechnet', lernen: 'lernt lernte gelernt', tanzen: 'tanzt tanzte getanzt', studieren: 'studiert studierte studiert', besuchen: 'besucht besuchte besucht', sammeln: 'sammelt sammelte gesammelt' };
  for (const [verb, right] of Object.entries(third))
    it(`${verb}: ${right}`, () => {
      const p = P('verb-schwach', verb);
      expect([p.cells.find((c) => c.key === 'pr-3s')!.forms[0], p.cells.find((c) => c.key === 'pt-3s')!.forms[0], p.cells.find((c) => c.traits.modus === 'partizip2')!.forms[0]].join(' ')).toBe(right);
    });
  it('du tanzt, du arbeitest, ich sammle', () => {
    expect(P('verb-schwach', 'tanzen').cells.find((c) => c.key === 'pr-2s')!.forms).toEqual(['tanzt']);
    expect(P('verb-schwach', 'arbeiten').cells.find((c) => c.key === 'pr-2s')!.forms).toEqual(['arbeitest']);
    expect(P('verb-schwach', 'sammeln').cells.find((c) => c.key === 'pr-1s')!.forms).toEqual(['sammle', 'sammele']);
  });
  it('starke Verben werden nicht schwach gebeugt', () => {
    expect(() => P('verb-schwach', 'gehen')).toThrow(/verb-stark/);
    expect(() => P('verb-schwach', 'befehlen')).toThrow(/fest/);
  });
});

describe('Deutsch: Artikel und Substantiv', () => {
  const table: [string, string, string][] = [
    ['der Mann', 'der Mann, des Mannes, die Männer', 'der Mann, des Mannes, dem Mann, den Mann, die Männer, der Männer, den Männern, die Männer'],
    ['die Frau', 'die Frau, der Frau, die Frauen', 'die Frau, der Frau, der Frau, die Frau, die Frauen, der Frauen, den Frauen, die Frauen'],
    ['das Kind', 'das Kind, des Kindes, die Kinder', 'das Kind, des Kindes, dem Kind, das Kind, die Kinder, der Kinder, den Kindern, die Kinder'],
    ['der Junge', 'der Junge, des Jungen, die Jungen', 'der Junge, des Jungen, dem Jungen, den Jungen, die Jungen, der Jungen, den Jungen, die Jungen'],
    ['der Name', 'der Name, des Namens, die Namen', 'der Name, des Namens, dem Namen, den Namen, die Namen, der Namen, den Namen, die Namen'],
    ['das Herz', 'das Herz, des Herzens, die Herzen', 'das Herz, des Herzens, dem Herzen, das Herz, die Herzen, der Herzen, den Herzen, die Herzen'],
    ['das Auto', 'das Auto, des Autos, die Autos', 'das Auto, des Autos, dem Auto, das Auto, die Autos, der Autos, den Autos, die Autos'],
  ];
  for (const [word, stems, right] of table) it(word, () => expect(group(P('nomen', word, stems), 'Bestimmter Artikel')).toBe(right));
  it('unbestimmter Artikel nur im Singular', () => {
    expect(group(P('nomen', 'der Hund', 'der Hund, des Hundes, die Hunde'), 'Unbestimmter Artikel')).toBe('ein Hund, eines Hundes, einem Hund, einen Hund');
  });
  it('unpassende Stammformen werden gemeldet', () => {
    expect(() => P('nomen', 'die Frau', 'die Frau, der Fraus, die Frauen')).toThrow();
  });
});
