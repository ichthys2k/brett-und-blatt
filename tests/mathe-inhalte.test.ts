import { describe, expect, it } from 'vitest';
import { contentPackCollection, fieldHtml, fieldText, learnItemsOf, learnPackFromText, learnPackToText, readContentPack, Rng, templateExample, templateProblem, type LearnPackData } from '../packages/engine/src';

/*
 * Mathe-Inhalte (#1131, #1132, Unterordner seit #1189): Jede Aufgabenvorlage unter `content/mathe/` (auch in Unterordnern) liefert Aufgaben, und ihre Felder „Beispiel“ und
 * „Beispiel-Lösung“ (für Anki, das keine Zahlen würfeln kann) passen zur Vorlage. Neue oder geänderte Vorlagen: einmal mit
 * `MATHE_SCHREIBEN=1 corepack pnpm exec vitest run tests/mathe-inhalte.test.ts` laufen lassen, dann stehen die Beispiele in der Datei.
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);
const WRITE = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATHE_SCHREIBEN === '1';

/** Schreibt eine Datei unter `content/` (nur im Schreibmodus; ohne Node-Typen in der Typprüfung der Tests). */
async function writeContent(path: string, text: string): Promise<void> {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { writeFileSync: (file: URL, data: string) => void };
  fs.writeFileSync(new URL(`../content/${path}.txt`, import.meta.url), text);
}

const example = (fields: readonly string[], guid: string) => {
  const [prompt, variables, solution, format, conditions, errors] = fields.map(fieldText);
  return templateExample({ prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors! }, Rng.fromSeed(guid, 'beispiel'));
};

describe('Mathe-Inhalte (#1131)', () => {
  it('es gibt Mathe-Dateien', () => {
    expect(Object.keys(TEXTS).length).toBeGreaterThan(0);
  });

  for (const [path, text] of Object.entries(TEXTS)) {
    const data = learnPackFromText(text, path);
    if (data.notetype !== 'Brett & Blatt: Aufgabenvorlage') continue;

    it(`${path}: jede Vorlage liefert Aufgaben, die Beispiele passen`, async () => {
      const next: LearnPackData = { ...data, rows: data.rows.map((row) => ({ ...row })) };
      for (const row of next.rows) {
        const [prompt, variables, solution, format, conditions, errors] = row.fields.map(fieldText);
        expect(templateProblem({ prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors! }, Rng.fromSeed(row.guid, 'pruefen')), row.guid).toBeNull();
        const ex = example(row.fields, row.guid)!;
        const fields = [...row.fields];
        if (WRITE) {
          fields[9] = fieldHtml(ex.prompt);
          fields[10] = fieldHtml(ex.answer);
          row.fields = fields;
        } else {
          expect(fieldText(row.fields[9]!), `${row.guid}: Beispiel (MATHE_SCHREIBEN=1 trägt es ein)`).toBe(ex.prompt);
          expect(fieldText(row.fields[10]!), `${row.guid}: Beispiel-Lösung`).toBe(ex.answer);
        }
      }
      if (WRITE) await writeContent(path, learnPackToText(next));
      // Die Lernschicht liest jede Notiz als Aufgabenvorlage.
      const items = learnItemsOf(contentPackCollection(readContentPack(text, path)));
      expect(items.length).toBe(data.rows.length);
      expect(items.every((i) => i.kind === 'task')).toBe(true);
    });
  }
});
