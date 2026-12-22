import { describe, expect, it } from 'vitest';
import {
  addItemCommand,
  applyWorksheetCommand,
  createWorksheet,
  deletedWorksheet,
  exerciseCandidates,
  exerciseForms,
  fitWorksheets,
  mergeWorksheets,
  paperBlanks,
  readWorksheetFile,
  renderWorksheet,
  sanitizeWorksheet,
  sanitizeWorksheets,
  singleItemForms,
  worksheetBytes,
  worksheetFileText,
  WORKSHEET_LIMITS,
  type ExerciseForm,
  type LearnItem,
  type RenderedExercise,
  type Worksheet,
} from '../src';

const task = (n: number): LearnItem => ({ id: `t${n}`, kind: 'task', prompt: `{a} + {b} + ${n}`, variables: 'a: 1..99\nb: 1..99', solution: `a + b + ${n}` });
const pair = (n: number): LearnItem => ({ id: `p${n}`, kind: 'pair', a: `Wort ${n}`, b: `word ${n}` });
const items: LearnItem[] = [
  ...[1, 2, 3].map(task),
  ...[1, 2, 3, 4, 5, 6].map(pair),
  { id: 'c1', kind: 'cloze', text: 'Ein Bruch hat {{c1::Zähler}} und {{c2::Nenner::unten}}. \\(\\frac{ {{c3::1}} }{2}\\)', gaps: [] },
  { id: 'e1', kind: 'estimate', question: 'Wie hoch ist der Turm?', value: 161.5, unit: 'm' },
  { id: 'w1', kind: 'term', term: 'Nenner', explanation: 'Zahl unter dem Bruchstrich', hints: [], taboo: [] },
];

const exercise = (id: string, form: ExerciseForm, chosen = exerciseCandidates(form, items, 's')) => ({
  id,
  type: 'exercise' as const,
  form,
  prompt: 'Los.',
  items: chosen,
  perItem: 2,
  points: 2,
  space: 10,
  columns: 1 as const,
});

function build(forms: ExerciseForm[]): Worksheet {
  let sheet = createWorksheet('blatt', 1000, { title: 'Test', seed: 'fest' });
  sheet = applyWorksheetCommand(sheet, { type: 'setMeta', patch: { versions: 2 } }, 1001);
  forms.forEach((form, i) => (sheet = applyWorksheetCommand(sheet, { type: 'addBlock', block: exercise(`b${i}`, form) }, 1002 + i)));
  return sheet;
}

const exercises = (sheet: Worksheet, version = 0) => renderWorksheet(sheet).versions[version]!.blocks.filter((b): b is RenderedExercise => b.type === 'exercise');

describe('Arbeitsblatt aus Lernstoff (#2247)', () => {
  it('bietet nur Übungsformen an, für die es Stoff gibt', () => {
    expect(exerciseForms(items)).toEqual(['task', 'choice', 'cloze', 'match', 'estimate', 'term']);
    expect(exerciseForms([task(1)])).toEqual(['task', 'choice', 'match']);
    expect(exerciseForms([pair(1)])).toEqual(['term']);
    expect(exerciseForms([])).toEqual([]);
  });

  it('wendet Befehle an, die auch als JSON ankommen', () => {
    let sheet = createWorksheet('blatt', 1000);
    const run = (command: unknown) => (sheet = applyWorksheetCommand(sheet, JSON.parse(JSON.stringify(command)), 2000));
    run({ type: 'addBlock', block: { id: 'h', type: 'heading', text: 'Brüche' } });
    run({ type: 'addBlock', block: { id: 'n', type: 'note', title: 'Merke', text: 'Zuerst kürzen.' } });
    run({ type: 'addBlock', block: { id: 'x', type: 'space', style: 'grid', height: 9999 }, index: 0 });
    expect(sheet.blocks.map((b) => b.id)).toEqual(['x', 'h', 'n']);
    expect(sheet.blocks[0]).toMatchObject({ height: WORKSHEET_LIMITS.space });
    run({ type: 'moveBlock', id: 'x', to: 2 });
    run({ type: 'updateBlock', id: 'h', patch: { text: 'Neu ', id: 'anders', type: 'text' } });
    run({ type: 'removeBlock', id: 'n' });
    run({ type: 'setMeta', patch: { title: 'Blatt 1', versions: 2, blocks: [] } });
    expect(sheet.blocks).toEqual([{ id: 'h', type: 'heading', text: 'Neu ' }, expect.objectContaining({ id: 'x' })]);
    expect(sheet).toMatchObject({ title: 'Blatt 1', versions: 2 });
    expect(sheet.updatedAt).toBeGreaterThan(2000);
    // Unmögliches ändert nichts.
    expect(applyWorksheetCommand(sheet, { type: 'removeBlock', id: 'gibtsnicht' })).toBe(sheet);
    expect(applyWorksheetCommand(sheet, { type: 'addBlock', block: { id: 'h', type: 'break' } })).toBe(sheet);
  });

  it('säubert fremde Daten und begrenzt die Größe', () => {
    expect(sanitizeWorksheet(null)).toBeNull();
    expect(sanitizeWorksheet({ id: '../x' })).toBeNull();
    const sheet = sanitizeWorksheet({
      id: 'a',
      title: 'x'.repeat(999),
      blocks: [
        { id: 'e', type: 'exercise', form: 'choice', items: [{ id: 'q', kind: 'choice', question: 'F', correct: 'A', wrong: ['B'], image: 'https://example.org/x.png', boese: 1 }, { kind: 'choice' }] },
        { id: 'e', type: 'break' },
        { id: 'u', type: 'unbekannt' },
      ],
    })!;
    expect(sheet.title).toHaveLength(WORKSHEET_LIMITS.title);
    expect(sheet.blocks).toHaveLength(1);
    expect(sheet.blocks[0]).toMatchObject({ items: [{ id: 'q', kind: 'choice', question: 'F', correct: 'A', wrong: ['B'] }] });
    expect(JSON.stringify(sheet)).not.toContain('example.org');
    const full = sanitizeWorksheet({ id: 'b', blocks: Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, type: 'text', text: 'ä'.repeat(2000) })) })!;
    expect(worksheetBytes(full)).toBeLessThanOrEqual(WORKSHEET_LIMITS.bytes);
    expect(applyWorksheetCommand(full, { type: 'addBlock', block: { id: 'neu', type: 'text', text: 'ä'.repeat(2000) } })).toBe(full);
  });

  it('rendert alle Übungsformen mit Lösungen, gleich bei gleichem Startwert', () => {
    const sheet = build(['task', 'choice', 'cloze', 'match', 'estimate', 'term']);
    expect(renderWorksheet(sheet)).toEqual(renderWorksheet(JSON.parse(JSON.stringify(sheet))));
    const [tasks, choice, cloze, match, estimate, term] = exercises(sheet);
    expect(tasks!.questions).toHaveLength(6);
    expect(tasks!.points).toBe(12);
    for (const q of tasks!.questions) expect(Number(q.answer)).toBe(q.prompt.split('+').reduce((sum, v) => sum + Number(v), 0));
    for (const q of choice!.questions) {
      expect(q.options!.length).toBeGreaterThan(1);
      expect(q.options![q.correct!]).toBe(q.answer);
      expect(new Set(q.options).size).toBe(q.options!.length);
    }
    expect(cloze!.questions[0]!.prompt).toBe('Ein Bruch hat __________ und __________ (unten). \\(\\frac{ \\underline{\\qquad} }{2}\\)');
    expect(cloze!.questions[0]!.answer).toBe('Zähler, Nenner, 1');
    expect(cloze!.points).toBe(6);
    match!.match!.left.forEach((left, i) => {
      const right = match!.match!.right[match!.match!.solution[i]!]!;
      if (left.text.startsWith('Wort')) expect(right).toBe(left.text.replace('Wort', 'word'));
    });
    expect(match!.points).toBe(match!.match!.left.length * 2);
    expect(estimate!.questions.map((q) => q.answer)).toContain('161,5 m');
    expect(term!.questions.map((q) => q.prompt)).toContain('Nenner');
    expect(renderWorksheet(sheet).versions[0]!.total).toBe(exercises(sheet).reduce((s, b) => s + b.points, 0));
  });

  it('gibt Fassung B andere Zahlen und eine andere Mischung', () => {
    const sheet = build(['task', 'choice', 'match']);
    const [a, b] = [exercises(sheet, 0), exercises(sheet, 1)];
    expect(renderWorksheet(sheet).versions.map((v) => v.label)).toEqual(['A', 'B']);
    expect(a[0]!.questions.map((q) => q.prompt)).not.toEqual(b[0]!.questions.map((q) => q.prompt));
    const pairsOnly = (e: RenderedExercise) => e.questions.filter((q) => q.prompt.startsWith('Wort')).map((q) => q.options);
    expect(pairsOnly(a[1]!)).not.toEqual(pairsOnly(b[1]!));
    expect(a[2]!.match!.solution).not.toEqual(b[2]!.match!.solution);
  });

  it('nimmt beim Zuordnen jede Antwort nur einmal', () => {
    const same: LearnItem[] = [{ id: 'a', kind: 'pair', a: '1/2 km', b: '500' }, { id: 'b', kind: 'pair', a: '1/2 kg', b: '500' }, { id: 'c', kind: 'pair', a: '1/4 kg', b: '250' }];
    let sheet = createWorksheet('blatt', 1000);
    sheet = applyWorksheetCommand(sheet, { type: 'addBlock', block: exercise('m', 'match', same) }, 1001);
    expect(exercises(sheet)[0]!.match!.right.slice().sort()).toEqual(['250', '500']);
  });

  it('lässt beim Verschieben die Zahlen stehen', () => {
    let sheet = build(['task', 'term']);
    const before = exercises(sheet)[0]!.questions;
    sheet = applyWorksheetCommand(sheet, { type: 'moveBlock', id: 'b0', to: 1 });
    expect(exercises(sheet)[1]!.questions).toEqual(before);
  });

  it('führt Listen je Blatt nach dem jüngeren Stand zusammen, mit Löschmarken', () => {
    const one = createWorksheet('a', 10);
    const newer = applyWorksheetCommand(one, { type: 'setMeta', patch: { title: 'Neu' } }, 20);
    const gone = deletedWorksheet(newer, 30);
    expect(mergeWorksheets([one], [newer])).toEqual([newer]);
    expect(mergeWorksheets([gone], [newer])).toEqual([gone]);
    expect(mergeWorksheets([newer], [gone])).toEqual([gone]);
    expect(sanitizeWorksheets([newer, { nichts: 1 }, one])).toEqual([newer]);
    const many = Array.from({ length: 20 }, (_, i) => createWorksheet(`s${i}`, i));
    const fit = fitWorksheets(many, 1000);
    expect(fit.length).toBeGreaterThan(0);
    expect(fit.length).toBeLessThan(20);
    expect(fit[0]!.id).toBe('s19');
    expect(worksheetBytes(fit)).toBeLessThanOrEqual(1000);
  });
});

describe('Lücken auf Papier', () => {
  it('verbreitert einzelne Unterstriche und lässt Formeln in Ruhe', () => {
    expect(paperBlanks('3 km = _ m')).toBe('3 km = ________ m');
    expect(paperBlanks('2 + 3 = _')).toBe('2 + 3 = ________');
    expect(paperBlanks('$x_1 + x_{2}$')).toBe('$x_1 + x_{2}$');
  });
});

describe('Werkstatt-Überblick: Reihe, einzelne Aufgaben und Blatt-Datei (#2247)', () => {
  it('nimmt die Reihe nur auf, wenn sie angegeben ist', () => {
    const sheet = createWorksheet('r', 1000);
    expect('series' in sheet).toBe(false);
    const named = applyWorksheetCommand(sheet, { type: 'setMeta', patch: { series: 'Brüche' } }, 1001);
    expect(named.series).toBe('Brüche');
    expect('series' in applyWorksheetCommand(named, { type: 'setMeta', patch: { series: '' } }, 1002)).toBe(false);
    expect('series' in sanitizeWorksheet({ ...named, series: 42 })!).toBe(false);
    expect('series' in deletedWorksheet(named, 2000)).toBe(false);
  });

  it('legt einen einzelnen Eintrag in den passenden Baustein oder in einen neuen', () => {
    const forms = singleItemForms(items[3]!, items, 's');
    expect(forms.map((f) => f.form)).toEqual(['choice', 'term']);
    // Falschantworten stammen aus dem ganzen Thema, nicht nur aus dem einen Eintrag.
    expect((forms[0]!.item as { wrong: string[] }).wrong).toHaveLength(3);
    expect(singleItemForms(task(1), items, 's').map((f) => f.form)).toEqual(['task', 'choice', 'match']);

    let sheet = createWorksheet('e', 1000);
    const first = singleItemForms(task(1), items, 's')[0]!;
    sheet = applyWorksheetCommand(sheet, addItemCommand(sheet, first.form, first.item, 'x1')!, 1001);
    const second = singleItemForms(task(2), items, 's')[0]!;
    sheet = applyWorksheetCommand(sheet, addItemCommand(sheet, second.form, second.item, 'x2')!, 1002);
    expect(sheet.blocks).toHaveLength(1);
    expect(sheet.blocks[0]).toMatchObject({ type: 'exercise', form: 'task', items: [{ id: 't1' }, { id: 't2' }] });
    expect(addItemCommand(sheet, second.form, second.item, 'x3')).toBeNull();
    sheet = applyWorksheetCommand(sheet, addItemCommand(sheet, forms[1]!.form, forms[1]!.item, 'x4')!, 1003);
    expect(sheet.blocks.map((b) => b.id)).toEqual(['x1', 'x4']);
  });

  it('sichert ein Blatt als Datei und liest es als neues Blatt mit denselben Zahlen wieder ein', () => {
    const sheet = applyWorksheetCommand(build(['task', 'choice', 'cloze']), { type: 'setMeta', patch: { series: 'Reihe 1' } }, 2000);
    const read = readWorksheetFile(worksheetFileText(sheet), 'neu', 3000)!;
    expect(read.dropped).toBe(0);
    expect(read.sheet).toEqual({ ...sheet, id: 'neu', updatedAt: 3000 });
    // Die Zahlen hängen an Startwert und Baustein, nicht an der Kennung des Blatts.
    expect(renderWorksheet(read.sheet)).toEqual(renderWorksheet(sheet));
  });

  it('behandelt fremde Dateien als Daten', () => {
    for (const text of ['', 'kein JSON', '[]', 'null', '{"format":"anderes","sheet":{}}', JSON.stringify(createWorksheet('a', 1)), worksheetFileText(deletedWorksheet(createWorksheet('a', 1), 2)), 'x'.repeat(300_000)])
      expect(readWorksheetFile(text, 'neu', 1)).toBeNull();
    const dirty = JSON.parse(worksheetFileText(createWorksheet('a', 1))) as { sheet: Record<string, unknown> };
    dirty.sheet.blocks = [
      { id: 'ok', type: 'text', text: 'x'.repeat(5000), extra: '<script>' },
      { id: 'b', type: 'skript' },
      { id: 'c', type: 'exercise', form: 'choice', items: [{ id: 'i', kind: 'choice', question: 'Bild?', correct: 'ja', image: 'https://boese.example/x.png' }, { kind: 'pair' }] },
    ];
    dirty.sheet.__proto__extra = 1;
    const read = readWorksheetFile(JSON.stringify(dirty), 'neu', 5)!;
    expect(read.dropped).toBe(2);
    expect(read.sheet.blocks.map((b) => b.id)).toEqual(['ok', 'c']);
    expect(JSON.stringify(read.sheet)).not.toMatch(/boese|script|extra/);
    expect((read.sheet.blocks[0] as { text: string }).text).toHaveLength(WORKSHEET_LIMITS.text);
  });
});
