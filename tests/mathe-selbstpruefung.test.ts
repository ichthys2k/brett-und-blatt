import { describe, expect, it } from 'vitest';
import { compileTemplate, fieldText, figureFromFileName, instantiate, learnPackFromText, parseFigure, Rng, trapAnswers, type LearnPackData } from '../packages/engine/src';

/*
 * Selbstprüfung der Mathe-Pakete (#1188): maschinelle Prüfungen für Fehler, die die Gegenprüfung der ersten Pakete gezeigt hat.
 * - Fehlerregeln einer Vorlage müssen wirklich Falschantworten liefern: Eine Regel, die oft die richtige Lösung (oder dieselbe Zahl wie
 *   eine andere Regel) trifft, fällt in `trapAnswers` still weg, dann füllen Zufallszahlen auf. Jede Regel muss in mindestens 75 % von
 *   200 gezogenen Aufgaben eine eigene Falschantwort ergeben.
 * - Spalten dürfen nicht verrutschen: Das Feld „Bild“ fester Notizen ist leer oder ein Katalogbild `<img src="figur-….svg">`
 *   (nicht „Auch richtig“ o. Ä.), eine Quizfrage hat keine Falschantwort, die gleich der richtigen ist oder doppelt vorkommt.
 * Streng geprüft werden die Pakete, deren Hinweis „Von Claude“ nennt; mit MATHE_SELBST_ALLE=1 alle (als Bericht für die Gegenprüfung).
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);
const ALL = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATHE_SELBST_ALLE === '1';

const DRAWS = 200;
const MIN_RATE = 0.75;

/** Index des Felds „Bild“ je Notiztyp (Felder ohne guid und Stapel). */
const IMAGE_FIELD: Record<string, number> = {
  'Brett & Blatt: Quizfrage': 7,
  'Brett & Blatt: Begriff': 4,
  'Brett & Blatt: Merkkasten': 3,
};

const sourceOf = (fields: readonly string[]) => {
  const [prompt, variables, solution, format, conditions, errors] = fields.map(fieldText);
  return { prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors!, figure: fieldText(fields[11] ?? '') };
};

/** Probleme der Fehlerregeln einer Vorlage. */
export function trapProblems(fields: readonly string[], guid: string): string[] {
  const template = compileTemplate(sourceOf(fields));
  if (!template.errors.length) return [`${guid}: keine Fehlerregeln`];
  const hits = new Map(template.errors.map((r) => [r.id, 0]));
  const rng = Rng.fromSeed(guid, 'selbstpruefung');
  let drawn = 0;
  for (let i = 0; i < DRAWS; i++) {
    const task = instantiate(template, rng);
    if (!task) continue;
    drawn++;
    for (const trap of trapAnswers(template, task)) hits.set(trap.rule, (hits.get(trap.rule) ?? 0) + 1);
  }
  if (!drawn) return [`${guid}: liefert keine Aufgaben`];
  return [...hits]
    .filter(([, n]) => n / drawn < MIN_RATE)
    .map(([id, n]) => `${guid}: Fehlerregel „${id}“ liefert nur in ${Math.round((100 * n) / drawn)} % der Aufgaben eine eigene Falschantwort`);
}

/** Probleme fester Notizen (Bild-Spalte, Quiz-Antworten). */
export function rowProblems(data: LearnPackData): string[] {
  const out: string[] = [];
  const img = IMAGE_FIELD[data.notetype];
  for (const row of data.rows) {
    if (img !== undefined) {
      const field = (row.fields[img] ?? '').trim();
      if (field) {
        const m = /^<img src="(figur-[^"]+\.svg)">$/.exec(field);
        const code = m ? figureFromFileName(m[1]!) : null;
        if (!code || !parseFigure(code)) out.push(`${row.guid}: Feld „Bild“ ist kein Katalogbild: ${field.slice(0, 60)}`);
      }
    }
    if (data.notetype === 'Brett & Blatt: Quizfrage') {
      const norm = (s: string) => fieldText(s).replace(/\s+/g, ' ').trim().toLowerCase();
      const right = norm(row.fields[1] ?? '');
      const wrong = [2, 3, 4].map((i) => norm(row.fields[i] ?? '')).filter(Boolean);
      if (!right) out.push(`${row.guid}: keine richtige Antwort`);
      if (wrong.length < 3) out.push(`${row.guid}: weniger als drei Falschantworten`);
      if (wrong.includes(right)) out.push(`${row.guid}: Falschantwort gleich der richtigen`);
      if (new Set(wrong).size !== wrong.length) out.push(`${row.guid}: Falschantworten doppelt`);
    }
  }
  return out;
}

const byClaude = (data: LearnPackData) => /Von Claude/i.test(String((data.meta.paket as { hinweis?: string } | undefined)?.hinweis ?? ''));

const packs = Object.entries(TEXTS)
  .filter(([path]) => path.split('/').length > 2)
  .map(([path, text]) => [path, learnPackFromText(text, path)] as const)
  .filter(([, data]) => ALL || byClaude(data))
  .sort(([a], [b]) => a.localeCompare(b));

describe('Selbstprüfung der Mathe-Pakete (#1188)', () => {
  it('läuft (Prüfungen greifen)', () => {
    const bad = learnPackFromText(TEXTS['mathe/fragen']!, 'fragen');
    bad.rows = [{ guid: 'x', fields: ['Frage', '1', '1', '2', '2', '', '', 'Auch: 3'] }];
    expect(rowProblems({ ...bad, notetype: 'Brett & Blatt: Quizfrage' })).toHaveLength(3);
  });

  for (const [path, data] of packs) {
    it(`${path}: keine verrutschten Spalten, Falschantworten treffen nicht die Lösung`, () => {
      const problems = rowProblems(data);
      if (data.notetype === 'Brett & Blatt: Aufgabenvorlage') for (const row of data.rows) problems.push(...trapProblems(row.fields, row.guid));
      expect(problems, problems.join('\n')).toEqual([]);
    });
  }
});
