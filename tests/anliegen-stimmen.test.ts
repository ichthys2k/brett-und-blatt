/**
 * Die Aufträge der Leute (`packages/anliegen`) sprechen Figuren, die schon eine Stimme haben. `ANLIEGEN_STIMMEN=<Datei>` schreibt die
 * Liste zum Einsprechen: Dateiname im Klang-Repo unter `quests/`, Figur und Satz.
 */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { QUEST_FIGURES } from '../apps/web/src/lib/questFigures';
import { JOBS } from '../packages/anliegen/src';
import { lineKey } from '../packages/ui/src/stammtisch/voices';

it('jede Figur der Aufträge hat eine Stimme, und jeder Satz einen eigenen Dateinamen', () => {
  expect(JOBS.filter((j) => !QUEST_FIGURES[j.giver]).map((j) => j.giver)).toEqual([]);
  const lines = JOBS.flatMap((j) => [j.task, ...j.hints, j.done].map((text) => ({ file: `${QUEST_FIGURES[j.giver]!.key}-${lineKey(text)}.mp3`, giver: j.giver, job: j.id, text })));
  expect(new Set(lines.map((l) => l.file)).size).toBe(lines.length);
  if (process.env.ANLIEGEN_STIMMEN) writeFileSync(process.env.ANLIEGEN_STIMMEN, `${JSON.stringify(lines, null, 2)}\n`);
});
