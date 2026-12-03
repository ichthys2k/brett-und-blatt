import { ALL_BUB_NOTETYPES, cardsOf, emptyCollection, learnItemsOf, withoutScheduling } from '@brett-und-blatt/engine';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { addAiCards, AI_DEFAULT_MIX, AI_LEARN_KINDS, AI_MAX_CARDS, arithmeticWarning, cardSummary, convertAiCard, learnJob, mixCounts, parseLearnAnswer, parseLearnCards, type AiCard } from '../src/lib/ai/learnGen';
import { exportApkg, importApkg } from '../src/lib/ankiPackage';

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({ default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') }));

const ANSWER = JSON.stringify({
  choice: [
    { frage: 'Was ist 3 · 4 + 2?', richtig: '14', falsch1: '18', falsch2: '20', falsch3: '9', erklaerung: 'Punkt vor Strich', quelle: '', stufe: '1' },
    { frage: 'Doppelte Antwort?', richtig: 'A', falsch1: 'a', falsch2: 'B', falsch3: 'C', erklaerung: '', quelle: '', stufe: '1' },
  ],
  cloze: [
    { text: 'Der {{c1::Nenner}} steht unter dem Bruchstrich.', zusatz: '' },
    { text: 'Ohne Lücke.', zusatz: '' },
  ],
  pair: [
    { vorderseite: 'Zähler', rueckseite: 'Zahl über dem Bruchstrich' },
    { vorderseite: 'Was ist 3 · 4 + 2?', rueckseite: '14' },
  ],
  term: [{ begriff: 'Kürzen', erklaerung: 'Zähler und Nenner durch dieselbe Zahl teilen', tabuwoerter: ['teilen'], hinweise: ['kleiner machen'], auch_richtig: '' }],
  estimate: [{ frage: 'Wie viele Minuten hat ein Tag?', zahl: '1440', einheit: 'Minuten', min: '100', max: '5000', erklaerung: '', quelle: '' }],
  event: [],
});

describe('Gemischte KI-Pakete (#1143)', () => {
  it('verteilt die Anzahl genau nach den Anteilen', () => {
    expect(mixCounts(20, AI_DEFAULT_MIX)).toEqual({ choice: 8, cloze: 4, pair: 4, term: 2, estimate: 1, event: 1 });
    for (const n of [5, 15, 40]) expect(Object.values(mixCounts(n, AI_DEFAULT_MIX)).reduce((a, b) => a + b, 0)).toBe(n);
    expect(mixCounts(999, { pair: 1 })).toEqual({ pair: AI_MAX_CARDS });
    expect(mixCounts(10, {})).toEqual(mixCounts(10, AI_DEFAULT_MIX));
  });
  it('der Auftrag hat je gewählter Lernart eine strenge Liste', () => {
    const job = learnJob({ mode: 'mix', mix: { choice: 50, cloze: 50 }, topic: 'Brüche', level: 'Klasse 6', count: 10 });
    const schema = job.schema as { required: string[]; additionalProperties: boolean };
    expect(schema.required).toEqual(['choice', 'cloze']);
    expect(schema.additionalProperties).toBe(false);
    expect(job.user).toContain('mit 10 Karten zum Thema „Brüche“ für Klasse 6');
    expect(job.user).toContain('Liste „cloze“: 5 Lückentexte');
    expect(learnJob({ mode: 'pair', topic: 'x', level: '', count: 5 }).schema).toHaveProperty('properties.cards');
    expect(AI_LEARN_KINDS).toContain('cloze');
  });
  it('liest alle Formate, verwirft Unbrauchbares und Doppeltes über Formate hinweg', () => {
    const { cards, skipped } = parseLearnAnswer('mix', ANSWER);
    expect(cards.map((c) => c.kind)).toEqual(['choice', 'cloze', 'pair', 'term', 'estimate']);
    expect(skipped).toBe(3);
    expect(cardSummary('cloze', cards[1]!.fields)).toEqual({ title: 'Der … steht unter dem Bruchstrich.', detail: 'Lücke: Nenner' });
    expect(() => parseLearnAnswer('mix', '{"cards":[]}')).toThrow(/Format/);
    // Rechenaufgaben mit anderen Zeichen sind nicht doppelt
    const sums = parseLearnCards('pair', JSON.stringify({ cards: [{ vorderseite: '6 + 2', rueckseite: '8' }, { vorderseite: '6 - 2', rueckseite: '4' }] }));
    expect(sums.cards).toHaveLength(2);
  });
  it('rechnet Rechenfragen nach und schweigt bei allem anderen', () => {
    const pair = (a: string, b: string): AiCard => ({ kind: 'pair', fields: [a, b] });
    expect(arithmeticWarning(pair('Berechne: 12 : 4 = ?', '3'))).toBeNull();
    expect(arithmeticWarning(pair('Was ist 1,5 + 2,25?', '3,75'))).toBeNull();
    expect(arithmeticWarning(pair('Was ist 1.000 − 1?', '999'))).toBeNull();
    expect(arithmeticWarning(pair('7 · 8', '54'))).toContain('Nachgerechnet: 56');
    expect(arithmeticWarning(pair('Der Krieg 1914-1918 dauerte wie lange?', '4 Jahre'))).toBeNull();
    expect(arithmeticWarning(pair('Welches Jahr?', '2'))).toBeNull();
    expect(arithmeticWarning(pair('1 : 0', '0'))).toBeNull();
    const choice = parseLearnAnswer('mix', ANSWER).cards[0]!;
    expect(arithmeticWarning(choice)).toBeNull();
    expect(arithmeticWarning({ kind: 'choice', fields: ['Was ist 2 + 2?', '4', '2 · 2', '5', '6', '', '', '', '1', '', ''] })).toContain('auch richtig');
  });
  it('wechselt das Format ohne Erfundenes', () => {
    const [choice, cloze, pair] = parseLearnAnswer('mix', ANSWER).cards as [AiCard, AiCard, AiCard];
    expect(convertAiCard(choice, 'pair')).toEqual({ kind: 'pair', fields: ['Was ist 3 · 4 + 2?', '14'] });
    expect(convertAiCard(cloze, 'pair')).toEqual({ kind: 'pair', fields: ['Der … steht unter dem Bruchstrich.', 'Nenner'] });
    expect(convertAiCard(pair, 'cloze')!.fields[0]).toBe('Zähler {{c1::Zahl über dem Bruchstrich}}');
    expect(convertAiCard(pair, 'term')!.fields[0]).toBe('Zähler');
    expect(convertAiCard(pair, 'choice')).toBeNull();
  });
  it('Rundlauf: gemischtes Paket → .apkg → Import', async () => {
    const { cards } = parseLearnAnswer('mix', ANSWER);
    const empty = emptyCollection();
    const base = { ...empty, notetypes: [...empty.notetypes, ...ALL_BUB_NOTETYPES] };
    const added = addAiCards(base, 'Brüche KA 3', cards)!;
    const bytes = await exportApkg({ collection: added.col }, { scheduling: false, media: false });
    if (process.env.AI_MIX_APKG) writeFileSync(process.env.AI_MIX_APKG, bytes);
    const back = withoutScheduling(await importApkg(bytes)).collection;
    expect(back.notes).toHaveLength(cards.length);
    expect(new Set(back.notes.map((n) => n.mid)).size).toBe(5);
    expect(cardsOf(back)).toHaveLength(cards.length);
    expect(new Set(learnItemsOf(back).map((i) => i.kind))).toEqual(new Set(['choice', 'cloze', 'pair', 'term', 'estimate']));
  });
});
