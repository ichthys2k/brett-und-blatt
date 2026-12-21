import { describe, expect, it } from 'vitest';
import { learnPackFromText, type LearnPackData } from '../packages/engine/src';
import { rowProblems, trapProblems } from './lib/paketPruefung';

/*
 * Selbstprüfung der Mathe-Pakete (#1188): maschinelle Prüfungen für Fehler, die die Gegenprüfung der ersten Pakete gezeigt hat.
 * - Fehlerregeln einer Vorlage müssen wirklich Falschantworten liefern: Eine Regel, die oft die richtige Lösung (oder dieselbe Zahl wie
 *   eine andere Regel) trifft, fällt in `trapAnswers` still weg, dann füllen Zufallszahlen auf. Jede Regel muss in mindestens 75 % von
 *   200 gezogenen Aufgaben eine eigene Falschantwort ergeben.
 * - Spalten dürfen nicht verrutschen: Das Feld „Bild“ fester Notizen ist leer oder ein Katalogbild `<img src="figur-….svg">`
 *   (nicht „Auch richtig“ o. Ä.), eine Quizfrage hat keine Falschantwort, die gleich der richtigen ist oder doppelt vorkommt.
 * Die Prüfungen selbst stehen in `tests/lib/paketPruefung.ts` und gelten auch für die Fachpakete (`tests/fach-pakete.test.ts`).
 * Streng geprüft werden die Pakete, deren Hinweis „Von Claude“ nennt; mit MATHE_SELBST_ALLE=1 alle (als Bericht für die Gegenprüfung).
 */

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);
const ALL = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MATHE_SELBST_ALLE === '1';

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
