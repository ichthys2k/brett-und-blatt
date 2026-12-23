import { describe, expect, it } from 'vitest';
import { renderWorksheet, sanitizeWorksheet, solveTasks } from '@brett-und-blatt/engine';
import { generateLeadKeys, openProgress } from '../src/lib/classCrypto';
import { buildSubmission, cleanSubmission, openSubmission, sealSubmission, sheetTasks, taskOverview, type Submission } from '../src/lib/classSheets';

const sheet = sanitizeWorksheet({
  id: 'blatt1',
  title: 'Probe',
  blocks: [
    {
      type: 'exercise',
      id: 'b1',
      form: 'task',
      items: [
        { id: 'i1', kind: 'task', prompt: '2 + 3', variables: '', solution: '5' },
        { id: 'i2', kind: 'task', prompt: '4 + 4', variables: '', solution: '8' },
      ],
    },
  ],
})!;
const rendered = renderWorksheet(sheet).versions[0]!;
const [first, second] = solveTasks(rendered.blocks[0]!).questions;

describe('Abgabe zum Arbeitsblatt', () => {
  it('enthält je Aufgabe Antwort und Ergebnis, sonst nichts', () => {
    expect(first && second).toBeTruthy();
    const submission = buildSubmission(rendered, { answers: { [first!.key]: ' 5 ', 'b9': 'meine Notiz' }, self: {} });
    expect(submission).toEqual({
      v: 1,
      tasks: [
        { k: first!.key, l: '1 a)', a: '5', r: 'right' },
        { k: second!.key, l: '1 b)', a: '', r: 'empty' },
      ],
    });
    expect(JSON.stringify(submission)).not.toContain('Notiz');
  });

  it('öffnet nur jede Leitung, für die sie verschlüsselt ist, und nicht als Lernstand', async () => {
    const [a, b, other] = await Promise.all([generateLeadKeys(), generateLeadKeys(), generateLeadKeys()]);
    const submission = buildSubmission(rendered, { answers: { [first!.key]: 'Geheimwort' }, self: {} });
    const blob = await sealSubmission(submission, [
      { id: 'aaaaaaaa', key: a.pub },
      { id: 'bbbbbbbb', key: b.pub },
    ]);
    expect(blob).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(blob, 'base64url').toString()).not.toContain('Geheimwort');
    expect(await openSubmission(blob, 'aaaaaaaa', a.priv)).toEqual(submission);
    expect(await openSubmission(blob, 'bbbbbbbb', b.priv)).toEqual(submission);
    expect(await openSubmission(blob, 'aaaaaaaa', other.priv)).toBeNull();
    expect(await openProgress(blob, 'aaaaaaaa', a.priv)).toBeNull();
  });

  it('verwirft Fremdes', () => {
    expect(cleanSubmission(null)).toBeNull();
    expect(cleanSubmission({ v: 2, tasks: [] })).toBeNull();
    expect(cleanSubmission({ v: 1, tasks: [{ k: 'a', l: '1', a: 'x', r: 'Note 1' }, null, { k: 'a', l: '1', a: 'x', r: 'wrong', zeit: 3 }] })).toEqual({ v: 1, tasks: [{ k: 'a', l: '1', a: 'x', r: 'wrong' }] });
  });

  it('zählt je Aufgabe, wie viele richtig sind, auch für seither geänderte', () => {
    const answers = (a: string) => buildSubmission(rendered, { answers: { [first!.key]: a }, self: {} });
    const old: Submission = { v: 1, tasks: [{ k: 'alt', l: '3', a: 'x', r: 'self-yes' }] };
    const overview = taskOverview(sheetTasks(rendered), [answers('5'), answers('6'), old]);
    expect(overview.map((t) => [t.label, t.total, t.right, t.empty, t.self, t.selfYes])).toEqual([
      ['1 a)', 2, 1, 0, 0, 0],
      ['1 b)', 2, 0, 2, 0, 0],
      ['3', 1, 0, 0, 1, 1],
    ]);
  });
});
