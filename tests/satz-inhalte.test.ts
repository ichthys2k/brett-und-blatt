import { describe, expect, it } from 'vitest';
import {
  answerToolError,
  checkTypedAnswer,
  contentPackCollection,
  deriveItems,
  fieldHtml,
  learnItemsOf,
  learnPackFromText,
  learnPackToText,
  parseAnswerTool,
  readContentPack,
  Rng,
  SENTENCE_GROUPS,
  SENTENCE_TASKS,
  sentenceCard,
  sentenceProblem,
  sentenceSolution,
  sentenceSourceOf,
  sentenceSubmit,
  type LearnPackData,
} from '../packages/engine/src';

/*
 * Satz-Pakete (#2006, `docs/spiele/werkzeuge-satz.md`): Jede Datei `saetze.txt` hat gültige Auszeichnungen, liefert Fragen, und die Felder
 * „Karte vorn“ und „Karte hinten“ (für Anki, das die Auszeichnung nicht kennt) passen zum Satz. Neue oder geänderte Sätze: einmal mit
 * `SAETZE_SCHREIBEN=1 corepack pnpm exec vitest run tests/satz-inhalte.test.ts` laufen lassen (mit `SATZ_PFAD=deutsch/kl5` nur Dateien, deren
 * Pfad das enthält), dann stehen die Karten in der Datei. Die Beispiele der Doku werden mitgeprüft.
 */

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const WRITE = env.SAETZE_SCHREIBEN === '1';
const ONLY = env.SATZ_PFAD ?? '';

const doc = Object.values(import.meta.glob<string>('../docs/spiele/werkzeuge-satz.md', { eager: true, import: 'default', query: '?raw' }))[0] ?? '';

const TEXTS = Object.entries(import.meta.glob<string>('../content/**/saetze.txt', { eager: true, import: 'default' }))
  .map(([path, source]) => [path.replace('../content/', ''), source] as const)
  .filter(([path]) => !ONLY || path.includes(ONLY));

async function writeContent(path: string, text: string): Promise<void> {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { writeFileSync: (file: URL, data: string) => void };
  fs.writeFileSync(new URL(`../content/${path}`, import.meta.url), text);
}

/** Fehler der Auszeichnung und der daraus abgeleiteten Fragen. */
function problems(data: LearnPackData, text: string): string[] {
  const out = data.rows.flatMap((row) => {
    const problem = sentenceProblem(sentenceSourceOf(row.fields));
    return problem ? [`${row.guid}: ${problem}`] : [];
  });
  if (out.length) return out;
  const items = learnItemsOf(contentPackCollection(readContentPack(text, 'Sätze')));
  if (items.length !== data.rows.length) out.push('nicht jede Notiz wird gelesen');
  for (const seed of ['a', 'b', 'c']) {
    const questions = deriveItems(items, 'choice', Rng.fromSeed(seed, 'satz'));
    for (const item of items) if (!questions.some((q) => q.id.startsWith(`${item.id}#`))) out.push(`${item.id}: ergibt keine Frage`);
    for (const q of questions) {
      if (new Set([q.correct, ...q.wrong]).size !== q.wrong.length + 1) out.push(`${q.id}: doppelte Antworten`);
      if (!q.tool) continue;
      const tool = parseAnswerTool(q.tool);
      if (tool?.kind !== 'satz') {
        out.push(`${q.id}: ${answerToolError(q.tool)}`);
        continue;
      }
      const solution = sentenceSolution(tool.task, q.correct);
      if (!solution || !checkTypedAnswer(sentenceSubmit(tool.task, solution), q.correct)) out.push(`${q.id}: Das Werkzeug trifft die Lösung nicht`);
    }
  }
  return [...new Set(out)];
}

function withCards(data: LearnPackData): LearnPackData {
  return {
    ...data,
    rows: data.rows.map((row) => {
      const card = sentenceCard(sentenceSourceOf(row.fields));
      if (!card) return row;
      const fields = Array.from({ length: 10 }, (_, i) => row.fields[i] ?? '');
      fields[6] = fieldHtml(card.front);
      fields[7] = fieldHtml(card.back);
      return { ...row, fields };
    }),
  };
}

describe('Satz-Pakete', () => {
  it('die Pfade stimmen', () => {
    for (const [path] of TEXTS) expect(path).toMatch(/^[a-z]+\/kl\d+\/[a-z0-9-]+\/saetze\.txt$/);
  });

  for (const [path, text] of TEXTS) {
    it(`${path}: Auszeichnung, Fragen und Anki-Karten`, async () => {
      const data = learnPackFromText(text, path);
      expect(data.notetype).toBe('Brett & Blatt: Satz');
      const found = problems(data, text);
      expect(found, found.join('\n')).toEqual([]);
      const full = withCards(data);
      if (WRITE) await writeContent(path, learnPackToText(full));
      else for (const [i, row] of data.rows.entries()) expect(row.fields.slice(6, 8), `${row.guid}: Karte vorn/hinten (SAETZE_SCHREIBEN=1 trägt sie ein)`).toEqual(full.rows[i]!.fields.slice(6, 8));
    });
  }
});

describe('Doku werkzeuge-satz.md', () => {
  const blocks = [...doc.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]!);
  const head = blocks.find((b) => b.startsWith('#separator:tab'))!;

  it('Dateikopf und alle Beispielzeilen sind gültig, jede Aufgabe kommt vor', () => {
    const lines = blocks.flatMap((b) => b.split('\n')).filter((l) => l.startsWith('bub:'));
    const text = `${head.split('\n').filter((l) => l.startsWith('#')).join('\n')}\n${lines.join('\n')}\n`;
    const data = learnPackFromText(text, 'Doku');
    expect(new Set(data.rows.map((r) => r.guid)).size).toBe(lines.length);
    const found = problems(data, text);
    expect(found, found.join('\n')).toEqual([]);
    const tasks = new Set(data.rows.map((r) => sentenceSourceOf(r.fields).task.split(':')[0]));
    expect(SENTENCE_TASKS.filter((t) => !tasks.has(t))).toEqual([]);
  });

  it('nennt jede Kennung mit Namen', () => {
    const missing = Object.values(SENTENCE_GROUPS).flatMap((g) => g.labels.filter((l) => !doc.includes(`\`${l.code}\` ${l.name}`)).map((l) => `\`${l.code}\` ${l.name}`));
    expect(missing).toEqual([]);
  });
});
