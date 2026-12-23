import { describe, expect, it } from 'vitest';
import {
  answerKeys,
  checkMatchRow,
  checkSolution,
  createWorksheet,
  EXERCISE_DEFAULT_PROMPTS,
  readSharedWorksheet,
  renderWorksheet,
  sharedWorksheetText,
  solveTasks,
  type ExerciseForm,
  type LearnItem,
  type SolveQuestion,
  type Worksheet,
} from '../src';

const task: LearnItem = { kind: 'task', id: 't1', prompt: '{a} + {b} =', variables: 'a: 2..99\nb: 2..99', solution: 'a + b' };

function sheetOf(form: ExerciseForm, items: LearnItem[]): Worksheet {
  const sheet = createWorksheet('s1', 1);
  return { ...sheet, versions: 2, series: 'Reihe', blocks: [{ id: 'b1', type: 'exercise', form, prompt: EXERCISE_DEFAULT_PROMPTS[form], items, perItem: 3, points: 1, space: 0, columns: 1 }] };
}
const tasksOf = (sheet: Worksheet, version = 0) => solveTasks(renderWorksheet(sheet).versions[version]!.blocks[0]!);
const answer = (q: SolveQuestion, ...values: string[]) => Object.fromEntries(answerKeys(q).map((key, i) => [key, values[i] ?? '']));

describe('Arbeitsblatt am Gerät', () => {
  it('prüft getippte Rechnungen aus derselben Rechnung wie der Druck', () => {
    const { questions } = tasksOf(sheetOf('task', [task]));
    expect(questions).toHaveLength(3);
    expect(new Set(questions.map((q) => q.key)).size).toBe(3);
    for (const q of questions) {
      const [a, b] = q.question.prompt.match(/\d+/g)!.map(Number);
      expect(q.input).toBe('typed');
      expect(checkSolution(q, {})).toBe('empty');
      expect(checkSolution(q, answer(q, ` ${a! + b!} `))).toBe('right');
      expect(checkSolution(q, answer(q, String(a! + b! + 1)))).toBe('wrong');
    }
  });

  it('gibt Fassung B eigene Schlüssel, wenn sich die Aufgabe unterscheidet', () => {
    const sheet = sheetOf('task', [task]);
    expect(tasksOf(sheet, 1).questions.map((q) => q.key)).not.toEqual(tasksOf(sheet, 0).questions.map((q) => q.key));
    expect(tasksOf(sheet)).toEqual(tasksOf(sheet));
  });

  it('Ankreuzen, Lücken, Schätzen und offene Fragen', () => {
    const [choice] = tasksOf(sheetOf('choice', [{ kind: 'choice', id: 'c', question: 'Hauptstadt?', correct: 'Paris', wrong: ['Rom', 'Bern'] }])).questions;
    expect(choice!.input).toBe('choice');
    expect(checkSolution(choice!, answer(choice!, 'Paris'))).toBe('right');
    expect(checkSolution(choice!, answer(choice!, 'Rom'))).toBe('wrong');

    const [open] = tasksOf(sheetOf('choice', [{ kind: 'choice', id: 'o', question: 'Was magst du?', correct: '', wrong: ['A', 'B'] }])).questions;
    expect(checkSolution(open!, answer(open!, 'A'))).toBe('self');

    const [gaps] = tasksOf(sheetOf('cloze', [{ kind: 'cloze', id: 'l', text: 'Die {{c1::Sonne}} ist ein {{c2::Stern}}.', gaps: [] as never }])).questions;
    expect(gaps!.input).toBe('gaps');
    expect(answerKeys(gaps!)).toHaveLength(2);
    expect(checkSolution(gaps!, answer(gaps!, 'Sonne', 'Stern'))).toBe('right');
    expect(checkSolution(gaps!, answer(gaps!, 'Sonne', ''))).toBe('wrong');

    const [estimate] = tasksOf(sheetOf('estimate', [{ kind: 'estimate', id: 'e', question: 'Wie weit?', value: 12.5, unit: 'km' }])).questions;
    expect(estimate!.input).toBe('estimate');
    expect(checkSolution(estimate!, answer(estimate!, '12,5'))).toBe('right');
    expect(checkSolution(estimate!, answer(estimate!, '12,5 km'))).toBe('right');
    expect(checkSolution(estimate!, answer(estimate!, '10'))).toBe('self');

    const [term] = tasksOf(sheetOf('term', [{ kind: 'term', id: 'm', term: 'Osmose', explanation: 'Diffusion durch eine Membran', hints: [], taboo: [] }])).questions;
    expect(term!.input).toBe('self');
    expect(checkSolution(term!, answer(term!, 'irgendwas'))).toBe('self');
    expect(checkSolution(term!, {})).toBe('empty');
  });

  it('Zuordnen merkt sich den Text, nicht den Buchstaben', () => {
    const pairs: LearnItem[] = [
      { kind: 'pair', id: 'p1', a: 'dog', b: 'Hund' },
      { kind: 'pair', id: 'p2', a: 'cat', b: 'Katze' },
    ];
    const { match } = tasksOf(sheetOf('match', pairs));
    expect(match.map((m) => m.solution)).toEqual(['Hund', 'Katze']);
    expect(checkMatchRow(match[0]!, { [match[0]!.key]: 'Hund' })).toBe('right');
    expect(checkMatchRow(match[0]!, { [match[0]!.key]: 'Katze' })).toBe('wrong');
    expect(checkMatchRow(match[0]!, {})).toBe('empty');
  });

  it('gibt nur den Blattinhalt weiter und liest ihn nur geprüft', () => {
    const sheet = sheetOf('task', [task]);
    const text = sharedWorksheetText(sheet);
    expect(text).not.toContain('Reihe');
    expect(text).not.toContain('updatedAt');
    const read = readSharedWorksheet(text)!;
    expect(renderWorksheet(read)).toEqual(renderWorksheet(sheet));
    expect(readSharedWorksheet('{"sheet":{}}')).toBeNull();
    expect(readSharedWorksheet('kein JSON')).toBeNull();
    expect(readSharedWorksheet(JSON.stringify({ format: 'brett-und-blatt/geteiltes-blatt', sheet: { id: '<x>' } }))).toBeNull();
    expect(readSharedWorksheet('x'.repeat(200_000))).toBeNull();
  });
});
