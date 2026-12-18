import { describe, expect, it } from 'vitest';
import { ALL_BUB_NOTETYPES, convertH5p, emptyCollection, H5pError, importTextFile, parseTextFile, suggestImport } from '../src';

const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const pack = (mainLibrary: string, content: unknown) => ({
  'h5p.json': enc({ title: 'Testsatz', mainLibrary, license: 'CC BY-SA', authors: [{ name: 'Frau Muster', role: 'Author' }] }),
  'content/content.json': enc(content),
});

describe('H5P-Import', () => {
  it('wandelt einen Fragensatz mit mehreren Typen um und meldet Übersprungenes', () => {
    const r = convertH5p(
      pack('H5P.QuestionSet', {
        questions: [
          { library: 'H5P.MultiChoice 1.16', params: { question: '<p>2+2?</p>', answers: [{ text: '4', correct: true, tipsAndFeedback: { chosenFeedback: 'Genau' } }, { text: '5', correct: false }, { text: '6', correct: false }] } },
          { library: 'H5P.MultiChoice 1.16', params: { question: 'Zwei richtig', answers: [{ text: 'a', correct: true }, { text: 'b', correct: true }] } },
          { library: 'H5P.TrueFalse 1.8', params: { question: 'Wasser ist nass', correct: 'true' } },
          { library: 'H5P.Blanks 1.14', params: { questions: ['<p>Berlin ist die *Hauptstadt* von *Deutschland/BRD*.</p>'] } },
          { library: 'H5P.Summary 1.10', params: {} },
        ],
      }),
    );
    expect(r.notes).toBe(3);
    expect(r.skipped.map((s) => s.reason)).toEqual(['mehrere richtige Antworten (Quizfrage hat genau eine)', 'Inhaltstyp H5P.Summary wird nicht unterstützt']);
    expect(r.text).toContain('{{c1::Hauptstadt}}');
    expect(r.text).toContain('{{c2::Deutschland}}');
    expect(r.text).toContain('Frau Muster');
  });

  it('läuft durch den Text-Import und ist bei erneutem Import stabil', () => {
    const r = convertH5p(pack('H5P.Dialogcards', { dialogs: [{ text: 'house', answer: 'Haus' }, { text: 'dog', answer: 'Hund' }, { text: 'leer', answer: '' }] }));
    expect(r.notes).toBe(2);
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !col.notetypes.some((x) => x.id === n.id))] };
    const file = parseTextFile(r.text);
    const first = importTextFile(col, file, suggestImport(col, file));
    expect(first.log.new).toBe(2);
    const second = importTextFile(first.col, file, suggestImport(first.col, file));
    expect(second.log.new).toBe(0);
  });

  it('lehnt Fremdes ab', () => {
    expect(() => convertH5p({ 'x.txt': enc({}) })).toThrow(H5pError);
  });
});
