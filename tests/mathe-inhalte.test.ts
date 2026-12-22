import { describe, expect, it } from 'vitest';
import { answerToolError, answerToolResult, checkTypedAnswer, compileTemplate, contentPackCollection, instantiateMany, parseAnswerTool, fieldHtml, fieldText, figureFileName, figureSvg, learnItemsOf, learnPackFromText, learnPackToText, readContentPack, Rng, templateExample, templateProblem, type LearnPackData } from '../packages/engine/src';

/*
 * Mathe-Inhalte (#1131, #1132, Unterordner seit #1189): Jede Aufgabenvorlage unter `content/mathe/`, `content/physik/` und den übrigen Fächern (auch in Unterordnern) liefert Aufgaben, und ihre Felder „Beispiel“ und
 * „Beispiel-Lösung“ (für Anki, das keine Zahlen würfeln kann) passen zur Vorlage. Neue oder geänderte Vorlagen: einmal mit
 * `MATHE_SCHREIBEN=1 corepack pnpm exec vitest run tests/mathe-inhalte.test.ts` laufen lassen (mit `MATHE_PFAD=physik/ph7/01` nur Dateien, deren Pfad das enthält), dann stehen die Beispiele in der Datei.
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../content/{mathe,physik,geschichte,erdkunde,biologie,chemie,englisch,franzoesisch,latein,deutsch,musik}/**/*.txt'], { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);
const ONLY = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATHE_PFAD ?? '';
const WRITE = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATHE_SCHREIBEN === '1';

/** Schreibt eine Datei unter `content/` (nur im Schreibmodus; ohne Node-Typen in der Typprüfung der Tests). */
async function writeContent(path: string, text: string): Promise<void> {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { writeFileSync: (file: URL, data: string) => void };
  fs.writeFileSync(new URL(`../content/${path}.txt`, import.meta.url), text);
}

/** Felder der Vorlage für die Engine; „Bild“ ist das zwölfte Feld (#1190), „Werkzeug“ das vierzehnte (#1775, in Dateien optional). */
const sourceOf = (fields: readonly string[]) => {
  const [prompt, variables, solution, format, conditions, errors] = fields.map(fieldText);
  return { prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors!, figure: fieldText(fields[11] ?? ''), tool: fieldText(fields[13] ?? '') };
};

const example = (fields: readonly string[], guid: string) => templateExample(sourceOf(fields), Rng.fromSeed(guid, 'beispiel'));

/** Feld „Beispiel-Bild“: das Bild des Beispiels als Anki-Medium (#1190). */
const exampleImage = (figure: string | undefined): string => {
  const file = figure ? figureFileName(figure) : null;
  return file ? `<img src="${file}">` : '';
};

describe('Mathe-Inhalte (#1131)', () => {
  it('es gibt Mathe-Dateien', () => {
    expect(Object.keys(TEXTS).length).toBeGreaterThan(0);
  });

  for (const [path, text] of Object.entries(TEXTS)) {
    const data = learnPackFromText(text, path);
    if (data.notetype !== 'Brett & Blatt: Aufgabenvorlage') continue;
    if (ONLY && !path.includes(ONLY)) continue;

    it(`${path}: jede Vorlage liefert Aufgaben, die Beispiele passen`, async () => {
      const next: LearnPackData = { ...data, rows: data.rows.map((row) => ({ ...row })) };
      for (const row of next.rows) {
        expect(templateProblem(sourceOf(row.fields), Rng.fromSeed(row.guid, 'pruefen')), row.guid).toBeNull();
        const ex = example(row.fields, row.guid)!;
        const fields = [...row.fields];
        if (WRITE) {
          fields[9] = fieldHtml(ex.prompt);
          fields[10] = fieldHtml(ex.answer);
          fields[12] = exampleImage(ex.figure);
          row.fields = fields;
        } else {
          expect(fieldText(row.fields[9]!), `${row.guid}: Beispiel (MATHE_SCHREIBEN=1 trägt es ein)`).toBe(ex.prompt);
          expect(fieldText(row.fields[10]!), `${row.guid}: Beispiel-Lösung`).toBe(ex.answer);
          expect(row.fields[12] ?? '', `${row.guid}: Beispiel-Bild`).toBe(exampleImage(ex.figure));
        }
        if (ex.figure) expect(figureSvg(ex.figure), `${row.guid}: Bild zeichnet`).toContain('<svg');
        // Werkzeug (#1775): leer oder gültig, und seine Antwort ist die Lösung der Vorlage.
        const source = sourceOf(row.fields);
        if (source.tool) {
          for (const task of instantiateMany(compileTemplate(source), Rng.fromSeed(row.guid, 'werkzeug'), 20)) {
            expect(task.tool, `${row.guid}: Aufgabe trägt das Werkzeug`).toBeDefined();
            expect(answerToolError(task.tool!), `${row.guid}: ${task.tool}`).toBeNull();
            const tool = parseAnswerTool(task.tool!)!;
            expect(checkTypedAnswer(answerToolResult(tool), task.answer, task.strict), `${row.guid}: ${task.tool} → ${answerToolResult(tool)} statt ${task.answer}`).toBe(true);
          }
        }
      }
      if (WRITE) await writeContent(path, learnPackToText(next));
      // Die Lernschicht liest jede Notiz als Aufgabenvorlage.
      const items = learnItemsOf(contentPackCollection(readContentPack(text, path)));
      expect(items.length).toBe(data.rows.length);
      expect(items.every((i) => i.kind === 'task')).toBe(true);
      // Hinweis (Spalte 15, Hinweisstufe 2): kurz, und die Lernschicht reicht ihn an die Aufgabe weiter.
      for (const row of data.rows) {
        const hint = fieldText(row.fields[14] ?? '');
        if (!hint) continue;
        expect(hint.length, `${row.guid}: Hinweis höchstens 220 Zeichen`).toBeLessThanOrEqual(220);
        const item = items.find((i) => i.id === row.guid);
        expect(item && item.kind === 'task' ? item.hint : undefined, `${row.guid}: Hinweis kommt an`).toBe(hint);
      }
    });
  }
});
