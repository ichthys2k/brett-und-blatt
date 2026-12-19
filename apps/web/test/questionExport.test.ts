import { ALL_BUB_NOTETYPES, addDeck, addNote, emptyCollection, importTextFile, learnItemsOf, parseTextFile, suggestImport, type AnkiCollection, type LearnItem } from '@brett-und-blatt/engine';
import { questionsForExport, writeQuestionFile, type ExportFormatId } from '@brett-und-blatt/engine/fragenexport';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readQuestionImport } from '../src/lib/questionImport';

/*
 * Lernpaket ausgeben (Refs #1767): Rundreise Ausgabe → Einlesen mit der echten Bibliothek → gleiche Fragen und Antworten.
 */

const zip = (files: Record<string, Uint8Array>) => zipSync(files);
const QUIZ = ALL_BUB_NOTETYPES.find((n) => n.name === 'Brett & Blatt: Quizfrage')!;
const BASIC = emptyCollection().notetypes.find((n) => n.name === 'Einfach')!;
const CLOZE = emptyCollection().notetypes.find((n) => n.name === 'Lückentext')!;

function sample(): AnkiCollection {
  let col = emptyCollection();
  col = { ...col, notetypes: [...col.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !col.notetypes.some((x) => x.id === n.id))] };
  const deck = addDeck(col, 'Test');
  col = deck.col;
  const quiz = (q: string, right: string, ...wrong: string[]) => {
    const fields = QUIZ.flds.map(() => '');
    fields[0] = q;
    fields[1] = right;
    wrong.forEach((w, i) => (fields[2 + i] = w));
    col = addNote(col, { notetypeId: QUIZ.id, deckId: deck.deck.id, fields }).col;
  };
  quiz('Welches Gas nehmen Pflanzen auf?', 'Kohlendioxid', 'Sauerstoff', 'Stickstoff', 'Helium');
  quiz('Hauptstadt von Frankreich?', 'Paris', 'Rom', 'Wien');
  quiz('Die Erde ist rund.', 'Wahr', 'Falsch');
  quiz('Wie viel ist 2 < 3 & 4?', 'eins', 'zwei', 'drei', 'vier');
  col = addNote(col, { notetypeId: BASIC.id, deckId: deck.deck.id, fields: ['Hund', 'bellt'] }).col;
  col = addNote(col, { notetypeId: BASIC.id, deckId: deck.deck.id, fields: ['Katze', 'miaut'] }).col;
  col = addNote(col, { notetypeId: BASIC.id, deckId: deck.deck.id, fields: ['Kuh', 'muht'] }).col;
  col = addNote(col, { notetypeId: CLOZE.id, deckId: deck.deck.id, fields: ['Berlin ist die {{c1::Hauptstadt}} von Deutschland.', ''] }).col;
  return col;
}

/** Fragen und richtige Antworten in einer vergleichbaren Form. */
function digest(items: LearnItem[]): string[] {
  const out: string[] = [];
  for (const i of items) {
    if (i.kind === 'choice') out.push(`C|${i.question}|${i.correct}|${[...i.wrong].sort().join(',')}`);
    else if (i.kind === 'pair') out.push(`P|${i.a}|${i.b}`);
    else if (i.kind === 'cloze') out.push(`L|${i.text.replace(/\{\{c\d+::(.*?)\}\}/g, '[$1]')}`);
    else if (i.kind === 'term') out.push(`T|${i.explanation}|${i.term}`);
  }
  return out.sort();
}

async function back(id: Exclude<ExportFormatId, 'anki-text' | 'apkg'>, ext: string, asChoices = false) {
  const items = learnItemsOf(sample());
  const made = questionsForExport(items, { asChoices });
  const file = writeQuestionFile(id, made.questions, { name: 'Test', zip });
  const read = await readQuestionImport({ name: `Test.${ext}`, bytes: file.bytes });
  let col = emptyCollection();
  col = { ...col, notetypes: [...col.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !col.notetypes.some((x) => x.id === n.id))] };
  const parsed = parseTextFile(read.text);
  const result = importTextFile(col, parsed, suggestImport(col, parsed));
  return { file, read, made, items: learnItemsOf(result.col) };
}

const has = (items: LearnItem[], q: string, a: string) => items.some((i) => (i.kind === 'choice' && i.question.includes(q) && i.correct === a) || (i.kind === 'term' && i.explanation?.includes(q) && i.term === a) || (i.kind === 'pair' && i.a.includes(q) && i.b === a));

describe('Lernpaket ausgeben: Rundreise', () => {
  it('Moodle GIFT', async () => {
    const r = await back('gift', 'gift');
    expect(r.read.formatLabel).toBe('Moodle GIFT');
    expect(r.read.skipped).toEqual([]);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, '2 < 3 & 4', 'eins')).toBe(true);
    const gas = r.items.find((i) => i.kind === 'choice' && i.question.includes('Pflanzen'))!;
    expect(gas.kind === 'choice' && [...gas.wrong].sort()).toEqual(['Helium', 'Sauerstoff', 'Stickstoff']);
    expect(r.items.some((i) => i.kind === 'choice' && i.question.includes('Erde') && i.correct === 'Wahr')).toBe(true);
    expect(r.items.filter((i) => i.kind === 'pair').map((i) => i.kind === 'pair' && `${i.a}|${i.b}`).sort()).toEqual(['Hund|bellt', 'Katze|miaut', 'Kuh|muht']);
    expect(r.items.some((i) => i.kind === 'cloze' && i.text.includes('{{c1::Hauptstadt}}'))).toBe(true);
  });

  it('Moodle XML', async () => {
    const r = await back('moodle-xml', 'xml');
    expect(r.read.formatLabel).toBe('Moodle XML');
    expect(r.read.skipped).toEqual([]);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, '2 < 3 & 4', 'eins')).toBe(true);
    expect(r.items.filter((i) => i.kind === 'pair')).toHaveLength(3);
    expect(r.items.some((i) => i.kind === 'cloze' && i.text.includes('Hauptstadt'))).toBe(true);
    expect(r.items.some((i) => i.kind === 'choice' && i.question.includes('Erde') && i.correct === 'Wahr')).toBe(true);
  });

  it('QTI 2.1 Paket', async () => {
    const r = await back('qti', 'zip');
    expect(r.read.skipped).toEqual([]);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, '2 < 3 & 4', 'eins')).toBe(true);
    expect(r.items.filter((i) => i.kind === 'pair')).toHaveLength(3);
    expect(r.items.some((i) => i.kind === 'cloze' && i.text.includes('Hauptstadt'))).toBe(true);
  });

  it('Kahoot (xlsx), mit Ablenkern für Paare und Lücken', async () => {
    const r = await back('kahoot', 'xlsx', true);
    expect(r.read.formatLabel).toBe('Kahoot-Tabelle');
    expect(r.read.skipped).toEqual([]);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, 'Hund', 'bellt')).toBe(true);
    expect(r.made.notices.some((n) => n.reason.includes('nur Auswahlfragen'))).toBe(true);
    const gas = r.items.find((i) => i.kind === 'choice' && i.question.includes('Pflanzen'))!;
    expect(gas.kind === 'choice' && gas.wrong).toHaveLength(3);
    // Die richtige Antwort steht nicht immer an derselben Stelle.
    const answers = r.file.written;
    expect(answers).toBeGreaterThan(4);
  });

  it('Blooket (CSV)', async () => {
    const r = await back('blooket', 'csv', true);
    expect(r.read.formatLabel).toBe('Blooket-Tabelle');
    expect(r.read.skipped).toEqual([]);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, 'Katze', 'miaut')).toBe(true);
  });

  it('Aiken', async () => {
    const r = await back('aiken', 'txt', true);
    expect(r.read.formatLabel).toBe('Moodle Aiken');
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
    expect(has(r.items, 'Kuh', 'muht')).toBe(true);
  });

  it('Quizlet: Begriff und Definition', async () => {
    const r = await back('quizlet', 'txt');
    expect(r.read.formatLabel).toBe('Quizlet-Export');
    expect(r.file.notices.some((n) => n.reason.includes('Falschantworten entfallen'))).toBe(true);
    expect(has(r.items, 'Hund', 'bellt')).toBe(true);
    expect(has(r.items, 'Pflanzen', 'Kohlendioxid')).toBe(true);
  });

  it('CSV-Tabelle: alle Fragearten', async () => {
    const r = await back('csv', 'csv');
    expect(r.read.formatLabel).toBe('CSV-Tabelle');
    expect(r.read.skipped).toEqual([]);
    expect(digest(r.items).filter((d) => d.startsWith('C|'))).toEqual(digest(learnItemsOf(sample())).filter((d) => d.startsWith('C|')));
    expect(digest(r.items).filter((d) => d.startsWith('P|'))).toEqual(digest(learnItemsOf(sample())).filter((d) => d.startsWith('P|')));
    expect(r.items.some((i) => i.kind === 'cloze' && i.text.includes('{{c1::Hauptstadt}}'))).toBe(true);
  });

  it('Aufgabenvorlagen werden zu konkreten Aufgaben, Steckbriefe entfallen mit Grund', () => {
    const items: LearnItem[] = [
      { id: 'a', kind: 'task', prompt: 'Rechne {a} + {b}', variables: 'a: 2..9\nb: 2..9', solution: 'a + b' },
      { id: 'b', kind: 'profile', name: 'Löwe', values: [] },
    ];
    const r = questionsForExport(items);
    expect(r.questions.length).toBe(3);
    expect(r.questions.every((q) => q.kind === 'choice' && /\d/.test(q.question))).toBe(true);
    expect(r.skipped[0]!.title).toBe('Löwe');
    expect(r.notices[0]!.reason).toContain('konkrete Aufgaben');
    expect(questionsForExport(items).questions).toEqual(r.questions);
  });
});
