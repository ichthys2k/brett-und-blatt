import { describe, expect, it } from 'vitest';
import { convertQuestionBanks, type QcBank, type QcQuestion, type QcRich } from '../src';

const t = (text: string): QcRich => [{ type: 'paragraph', content: [{ type: 'text', text }] }];
const bank = (questions: QcQuestion[]): QcBank => ({ name: 'Test', provenance: { formatLabel: 'Testformat', fileName: 'test.txt' }, questions });
const q = <T extends object>(n: number, rest: T) => ({ stem: t(`Frage ${n} <b>&</b>`), provenance: { number: n, line: n }, ...rest }) as unknown as QcQuestion;

describe('Fragen-Import (Engine)', () => {
  it('bildet jede Fragenart ab oder meldet den Grund', () => {
    const r = convertQuestionBanks([
      bank([
        q(1, { type: 'multiple-choice', choices: [{ content: t('a'), correct: true }, { content: t('b'), correct: false }, { content: t('c'), correct: false }, { content: t('d'), correct: false }, { content: t('e'), correct: false }] }),
        q(2, { type: 'multiple-answer', choices: [{ content: t('a'), correct: true }, { content: t('b'), correct: true }] }),
        q(3, { type: 'ordering', items: [t('x'), t('y')] }),
        q(4, { type: 'numeric', answers: [{ value: '3,14', tolerance: '0.01' }] }),
        q(5, { type: 'matching', pairs: [{ left: t('a'), right: t('1') }, { left: t('b'), right: t('2') }, { left: t('c'), right: null }] }),
        q(6, { type: 'short-answer' }),
        q(7, { type: 'multiple-choice', choices: [{ content: t('a'), correct: false }] }),
        {
          stem: [{ type: 'paragraph', content: [{ type: 'block-image', asset: 'x' }, { type: 'text', text: 'Bild?' }] }],
          provenance: { number: 8 },
          type: 'true-false',
          answer: false,
        },
      ]),
    ]);
    expect(r.questions).toBe(4);
    expect(r.notes).toBe(5);
    expect(r.skipped.map((s) => s.reason)).toEqual([
      'mehrere richtige Antworten (die Quizfrage hat genau eine)',
      'Reihenfolge-Fragen kennt Brett & Blatt noch nicht',
      'Freitext ohne Musterantwort (nichts, womit man prüfen könnte)',
      'keine richtige Antwort markiert',
    ]);
    expect(r.skipped[0]!.title).toContain('Frage 2 (Zeile 2)');
    expect(r.notices.map((n) => n.reason)).toEqual([
      '4 falsche Antworten, nur die ersten drei übernommen',
      'Toleranz der Zahl wird beim Lernen nicht ausgewertet, sie steht im Hinweis',
      '1 Eintrag/Einträge ohne Gegenstück weggelassen',
      'enthielt ein Bild, das nicht übernommen wurde',
    ]);
    // HTML aus Fragetexten wird maskiert, nicht durchgereicht.
    expect(r.text).toContain('&lt;b&gt;&amp;&lt;/b&gt;');
    expect(r.text).not.toContain('<b>');
  });

  it('vergibt feste, je Inhalt verschiedene guids', () => {
    const one = bank([q(1, { type: 'true-false', answer: true }), q(2, { type: 'true-false', answer: false })]);
    const a = convertQuestionBanks([one]).text;
    const b = convertQuestionBanks([one]).text;
    expect(a).toBe(b);
    const guids = a.split('\n').filter((l) => l.startsWith('bub:import:')).map((l) => l.split('\t')[0]);
    expect(new Set(guids).size).toBe(2);
  });
});
