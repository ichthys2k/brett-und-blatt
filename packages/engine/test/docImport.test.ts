import { describe, expect, it } from 'vitest';
import {
  applyDraft,
  createWorksheet,
  draftAs,
  draftBlocks,
  draftDocument,
  draftKinds,
  htmlElements,
  markdownElements,
  pdfElements,
  renderWorksheet,
  sanitizeWorksheet,
  worksheetBytes,
  WORKSHEET_LIMITS,
  type Draft,
  type PdfPiece,
  type RenderedExercise,
  type Worksheet,
  type WorksheetBlock,
} from '../src';

const DOC = `# Brüche wiederholen
Name: ____________   Datum: ______

Ein Bruch hat einen **Zähler** und einen Nenner.

1. Berechne:
   a) 1/2 + 1/4
   b) 3/4 - 1/2

2. Was ist die Hälfte von 10?
Lösung: 5

3) Welche Brüche sind gleich 1/2?
- [x] 2/4
- [ ] 2/3
- [ ] 3/5

Fülle die Lücken aus:
Der Zähler steht ______ dem Bruchstrich.
Der Nenner steht {{c1::unter}} dem Bruchstrich.

| Deutsch | Englisch |
|---|---|
| Hund | dog |
| Katze | cat |
`;

const draft = () => draftDocument(markdownElements(DOC));
let n = 0;
const makeId = () => `b${++n}`;
const sheetFrom = (d: Draft): Worksheet => applyDraft(createWorksheet('s', 1, { seed: 'fest' }), d.parts, makeId, 2).sheet;
const exercises = (sheet: Worksheet, label = 0) => renderWorksheet(sheet).versions[label]!.blocks.filter((b): b is RenderedExercise => b.type === 'exercise');

describe('Zerlegung', () => {
  it('erkennt Überschrift, Text, Aufgaben, Ankreuzfrage, Lücken und Paare', () => {
    const parts = draft().parts;
    expect(parts.map((p) => [p.kind, p.prompt, p.entries.length])).toEqual([
      ['heading', '', 1],
      ['text', '', 1],
      ['tasks', 'Berechne:', 2],
      ['tasks', '', 1],
      ['choice', '', 1],
      ['blanks', 'Fülle die Lücken aus:', 2],
      ['pairs', '', 2],
    ]);
    expect(parts[1]!.entries[0]!.text).toBe('Ein Bruch hat einen Zähler und einen Nenner.');
    expect(parts[2]!.entries.map((e) => e.text)).toEqual(['1/2 + 1/4', '3/4 - 1/2']);
    expect(parts[3]!.entries[0]).toEqual({ text: 'Was ist die Hälfte von 10?', solution: '5' });
    expect(parts[4]!.entries[0]!.options).toEqual([
      { text: '2/4', marked: true },
      { text: '2/3', marked: false },
      { text: '3/5', marked: false },
    ]);
    expect(parts[6]!.entries).toEqual([
      { text: 'Hund', right: 'dog' },
      { text: 'Katze', right: 'cat' },
    ]);
  });

  it('erfindet keine Lösungen', () => {
    const sheet = sheetFrom(draftDocument(markdownElements('1. Wie alt ist der Baum?\n\nWas passt?\n☐ rot\n☐ blau\n☐ grün\n\nDer Himmel ist ____.')));
    const [open, choice, blank] = exercises(sheet);
    expect(open!.questions[0]!.answer).toBe('');
    expect(choice!.questions[0]!.correct).toBeUndefined();
    expect(choice!.questions[0]!.answer).toBe('');
    expect(choice!.questions[0]!.options).toEqual(['rot', 'blau', 'grün']);
    expect(blank!.prompt).toBe('Fülle die Lücken aus.');
    expect(blank!.questions[0]).toMatchObject({ prompt: 'Der Himmel ist __________.', answer: '' });
    expect(exercises(sheet).every((e) => e.points === 0)).toBe(true);
  });

  it('übernimmt nur Lösungen aus dem Dokument', () => {
    const [calc, half, choice, cloze, open, match] = exercises(sheetFrom(draft()));
    expect(calc!.prompt).toBe('Berechne:');
    expect(calc!.questions.map((q) => q.answer)).toEqual(['', '']);
    expect(half!.questions[0]!.answer).toBe('5');
    expect(choice!.questions[0]!.options![choice!.questions[0]!.correct!]).toBe('2/4');
    expect(cloze!.form).toBe('cloze');
    expect(cloze!.questions[0]!.answer).toBe('unter');
    expect(open!.questions[0]!.answer).toBe('');
    expect(match!.form).toBe('match');
    expect(match!.match!.left.map((l, i) => [l.text, match!.match!.right[match!.match!.solution[i]!]])).toEqual([
      ['Hund', 'dog'],
      ['Katze', 'cat'],
    ]);
  });

  it('lässt bei mehreren angekreuzten Antworten die Lösung offen', () => {
    const [choice] = exercises(sheetFrom(draftDocument(markdownElements('Was ist gerade?\n[x] 2\n[x] 4\n[ ] 5'))));
    expect(choice!.questions[0]!.correct).toBeUndefined();
  });

  it('liest Kästchen in einer Zeile, Aufgabenköpfe und Haken hinter der Antwort', () => {
    const [part] = draftDocument(markdownElements('Aufgabe 1: Kreuze an.\nIst Wasser nass?\n☐ ja ✓ ☐ nein')).parts;
    expect(part).toMatchObject({ kind: 'choice', prompt: 'Kreuze an.' });
    expect(part!.entries[0]!.options).toEqual([
      { text: 'ja', marked: true },
      { text: 'nein', marked: false },
    ]);
  });

  it('nimmt den Auftrag vor Frage und Kästchen als Arbeitsauftrag', () => {
    const parts = draftDocument(markdownElements('Kreuze an:\nWas ist nass?\n☐ Wasser\n☐ Sand')).parts;
    expect(parts.map((p) => [p.kind, p.prompt, p.entries[0]!.text])).toEqual([['choice', 'Kreuze an:', 'Was ist nass?']]);
  });

  it('lässt Lücken aus Unterstrichen beim Entfernen der Auszeichnung stehen', () => {
    expect(markdownElements('Die __________ ist __________.')).toEqual([{ type: 'paragraph', text: 'Die __________ ist __________.' }]);
  });

  it('zählt Bilder', () => {
    expect(draftDocument(markdownElements('![Katze](katze.png)\nText')).images).toBe(1);
  });

  it('liest die Ausgabe von mammoth als reinen Text', () => {
    const elements = htmlElements(
      '<h1><a id="_x"></a>Titel</h1><p>A &amp; B &lt;script&gt;</p><script>alert(1)</script><p><img src="" onerror="x()" /></p>' +
        '<ol><li>Berechne:<ol><li>1+1</li></ol></li><li>Zwei</li></ol><p><input type="checkbox" checked="checked" /> ja</p>' +
        '<table><tr><td><p>Hund</p></td><td><p>dog</p></td></tr><tr><td><p>Katze</p></td><td><p>cat</p></td></tr></table>',
    );
    expect(elements).toEqual([
      { type: 'heading', text: 'Titel' },
      { type: 'paragraph', text: 'A & B <script>' },
      { type: 'paragraph', text: 'alert(1)' },
      { type: 'image' },
      { type: 'item', text: 'Berechne:', ordered: true, level: 0 },
      { type: 'item', text: '1+1', ordered: true, level: 1 },
      { type: 'item', text: 'Zwei', ordered: true, level: 0 },
      { type: 'paragraph', text: '☒ ja' },
      { type: 'table', rows: [['Hund', 'dog'], ['Katze', 'cat']] },
    ]);
    const parts = draftDocument(elements).parts;
    expect(parts.find((p) => p.prompt === 'Berechne:')!.entries[0]!.text).toBe('1+1');
    expect(parts.at(-1)!.kind).toBe('pairs');
  });

  it('trennt verschachtelte Teilaufgaben von der nächsten Nummer', () => {
    const parts = draftDocument(htmlElements('<ol><li>Berechne:<ol><li>3 + 4</li><li>5 + 6</li></ol></li><li>Was ist eine Summe?</li></ol>')).parts;
    expect(parts.map((p) => [p.prompt, p.entries.map((e) => e.text)])).toEqual([
      ['Berechne:', ['3 + 4', '5 + 6']],
      ['', ['Was ist eine Summe?']],
    ]);
  });

  it('nimmt „Berechne:“ auch in einer flachen Liste als Arbeitsauftrag', () => {
    const parts = draftDocument(htmlElements('<ol><li>Berechne:</li><li>3 + 4</li><li>5 + 6</li></ol>')).parts;
    expect(parts.map((p) => [p.prompt, p.entries.map((e) => e.text)])).toEqual([['Berechne:', ['3 + 4', '5 + 6']]]);
    const [head] = draftDocument(markdownElements('Aufgabe 1: Berechne.\n1. 3 + 4\n2. 5 + 6')).parts;
    expect(head).toMatchObject({ prompt: 'Berechne.', entries: [{ text: '3 + 4' }, { text: '5 + 6' }] });
  });

  it('macht aus PDF-Textstücken Zeilen, Absätze und Überschriften', () => {
    const at = (str: string, x: number, y: number, height = 10): PdfPiece => ({ str, x, y, height, width: str.length * 5 });
    const elements = pdfElements([
      [
        at('Die Römer', 50, 800, 18),
        at('Die Römer bauten viele Straßen und Brücken in ihrem großen', 50, 770),
        at('Reich.', 50, 757),
        at('1.', 50, 730),
        at('Wer gründete Rom?', 66, 730),
        at('Hund', 50, 710),
        at('dog', 200, 710),
        at('- 1 -', 280, 20),
      ],
    ]);
    expect(elements).toEqual([
      { type: 'heading', text: 'Die Römer' },
      { type: 'paragraph', text: 'Die Römer bauten viele Straßen und Brücken in ihrem großen Reich.' },
      { type: 'paragraph', text: '1. Wer gründete Rom?' },
      { type: 'paragraph', text: 'Hund\tdog' },
    ]);
  });
});

describe('Art ändern', () => {
  it('wechselt zwischen den Arten, soweit das Dokument es hergibt', () => {
    const parts = draft().parts;
    const calc = parts[2]!;
    expect(draftKinds(calc)).toEqual(['text', 'tasks', 'choice']);
    expect(draftAs(calc, 'choice')!.entries[0]).toEqual({ text: 'Berechne:', options: [{ text: '1/2 + 1/4', marked: false }, { text: '3/4 - 1/2', marked: false }] });
    expect(draftAs(calc, 'text')!.entries.map((e) => e.text)).toEqual(['Berechne:', '1/2 + 1/4', '3/4 - 1/2']);
    expect(draftAs(parts[3]!, 'text')!.entries[0]!.text).toContain('Lösung: 5');
    expect(draftKinds(parts[0]!)).toContain('text');
    const [text] = draftDocument(markdownElements('Hund – dog\n\nKatze – cat')).parts.map((p) => p);
    expect(text!.kind).toBe('text');
    const joined = draftDocument([{ type: 'paragraph', text: 'Hund – dog' }, { type: 'paragraph', text: 'Katze – cat' }]).parts[0]!;
    expect(draftAs(joined, 'pairs')!.entries).toEqual([{ text: 'Hund', right: 'dog' }, { text: 'Katze', right: 'cat' }]);
  });
});

describe('aufs Blatt', () => {
  it('lässt Abgewähltes weg', () => {
    const d = draft();
    d.parts[0]!.off = true;
    d.parts[2]!.entries[0]!.off = true;
    const sheet = sheetFrom(d);
    expect(sheet.blocks.some((b) => b.type === 'heading')).toBe(false);
    expect(exercises(sheet)[0]!.questions.map((q) => q.prompt)).toEqual(['3/4 - 1/2']);
    expect(sanitizeWorksheet(sheet)).toEqual(sheet);
  });

  it('teilt lange Listen auf und vergibt eindeutige Kennungen', () => {
    const d = draftDocument(markdownElements(Array.from({ length: 70 }, (_, i) => `${i + 1}. Aufgabe Nummer ${i + 1}`).join('\n')));
    const blocks = d.parts.flatMap((p) => draftBlocks(p, makeId)) as Extract<WorksheetBlock, { type: 'exercise' }>[];
    expect(blocks.map((b) => b.items.length)).toEqual([30, 30, 10]);
    expect(new Set(blocks.flatMap((b) => b.items.map((i) => i.id))).size).toBe(70);
  });

  it('meldet, was nicht auf das Blatt passt', () => {
    const long = Array.from({ length: 80 }, (_, i) => `## Abschnitt ${i}\n${'Wort '.repeat(110)}`).join('\n');
    const d = draftDocument(markdownElements(long));
    const { sheet, added, rejected } = applyDraft(createWorksheet('s', 1), d.parts, makeId, 2);
    expect(rejected).toBeGreaterThan(0);
    expect(added).toBe(sheet.blocks.length);
    expect(sheet.blocks.length).toBeLessThanOrEqual(WORKSHEET_LIMITS.blocks);
    expect(worksheetBytes(sheet)).toBeLessThanOrEqual(WORKSHEET_LIMITS.bytes);
  });
});
