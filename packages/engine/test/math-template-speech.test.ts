import { describe, expect, it } from 'vitest';
import { compileTemplate, fieldText, instantiate, learnPackFromText, Rng, speechParts, type TaskTemplateSource } from '../src';

/*
 * Sprechbare Teile einer Aufgabenvorlage (#1505): Die Zerlegung muss den Aufgabentext exakt ergeben,
 * Formeln (`\(…\)`) dürfen nicht zerrissen werden. Vorlagen, bei denen das nicht geht (z. B. ein Bruch,
 * den erst `texifyFractions` zusammensetzt), liefern `null` und werden weiter am Stück gesprochen.
 */

const source = (fields: readonly string[]): TaskTemplateSource => {
  const [prompt, variables, solution, format, conditions, errors] = fields.map(fieldText);
  return { prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors!, figure: fieldText(fields[11] ?? '') };
};

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, text]) => [path, text]),
);

describe('Sprechbare Teile einer Aufgabe (#1505)', () => {
  it('trennt feste Stücke und Werte an den Platzhaltern', () => {
    const template = compileTemplate({
      prompt: 'Wie viele Äpfel bleiben, wenn {a} von {b} gegessen werden?',
      variables: 'a: 1..3\nb: 4..9',
      solution: 'b - a',
    });
    const task = instantiate(template, Rng.fromSeed('teile', 'test'))!;
    const parts = speechParts(template, task)!;
    expect(parts.map((p) => p.kind)).toEqual(['fixed', 'value', 'fixed', 'value', 'fixed']);
    expect(parts.map((p) => p.text).join('')).toBe(task.prompt);
    expect(parts[1]!.text).toMatch(/^\d+$/);
  });

  it('lässt eine Formel als einen Teil zusammen', () => {
    const template = compileTemplate({
      prompt: 'Berechne \\({a} + {b}\\).',
      variables: 'a: 1..9\nb: 1..9',
      solution: 'a + b',
    });
    const task = instantiate(template, Rng.fromSeed('formel', 'test'))!;
    const parts = speechParts(template, task)!;
    expect(parts.map((p) => p.kind)).toEqual(['fixed', 'value', 'fixed']);
    expect(parts[1]!.text.startsWith('\\(')).toBe(true);
    expect(parts[1]!.text.endsWith('\\)')).toBe(true);
    expect(parts.map((p) => p.text).join('')).toBe(task.prompt);
  });

  it('gibt null zurück, wenn ein Bruch über die Teilgrenze liefe', () => {
    const template = compileTemplate({
      prompt: '{a}/{n} + {b}/{n}',
      variables: 'a: 1..4\nb: 1..4\nn: 5..9',
      solution: '(a + b)/n',
    });
    const task = instantiate(template, Rng.fromSeed('bruch', 'test'))!;
    expect(speechParts(template, task)).toBeNull();
  });

  it('zerlegt die Vorlagen der Mathe-Inhalte, ohne den Text zu verändern', () => {
    let total = 0;
    let split = 0;
    const failed: string[] = [];
    for (const [path, text] of Object.entries(TEXTS)) {
      const data = learnPackFromText(text, path);
      if (data.notetype !== 'Brett & Blatt: Aufgabenvorlage') continue;
      for (const row of data.rows) {
        total++;
        const template = compileTemplate(source(row.fields));
        const task = instantiate(template, Rng.fromSeed(row.guid, 'teile'));
        if (!task) continue;
        const parts = speechParts(template, task);
        if (!parts) {
          failed.push(`${path} ${row.guid}`);
          continue;
        }
        expect(parts.map((p) => p.text).join(''), row.guid).toBe(task.prompt);
        split++;
      }
    }
    expect(total).toBeGreaterThan(1000);
    // Die allermeisten Vorlagen lassen sich zerlegen; der Rest fällt bewusst auf „am Stück“ zurück.
    expect(split / total).toBeGreaterThan(0.8);
    if (failed.length && split / total <= 0.8) console.log('nicht zerlegbar:', failed.slice(0, 10));
  });
});
