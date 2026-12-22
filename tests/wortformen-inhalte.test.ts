import { describe, expect, it } from 'vitest';
import {
  answerToolError,
  isFormTableTool,
  BUB_WORDFORMS_FIELDS,
  checkExactText,
  contentPackCollection,
  deriveItems,
  ENGLISH_IRREGULAR,
  FORM_LANGUAGES,
  learnItemsOf,
  learnPackFromText,
  learnPackToText,
  readContentPack,
  readWordForms,
  Rng,
  wordFormProblem,
  wordFormSourceOf,
  wordFormTableHtml,
  type ChoiceItem,
  type LearnPackData,
} from '../packages/engine/src';

/*
 * Wortformen-Pakete (#2006, `docs/spiele/werkzeuge-wortformen.md`): Jede Datei `wortformen.txt` hat gültige Angaben, liefert Fragen, und das Feld
 * „Tabelle“ (für Anki) passt zu den Formen. Neue oder geänderte Wörter: einmal mit `WORTFORMEN_SCHREIBEN=1 corepack pnpm exec vitest run
 * tests/wortformen-inhalte.test.ts` laufen lassen (mit `WORTFORMEN_PFAD=latein/kl6` nur Dateien, deren Pfad das enthält). Mit
 * `WORTFORMEN_ORDNER=/tmp/…` prüft der Test zusätzlich alle `.txt`-Dateien eines Ordners außerhalb von `content/`. Die Beispiele der Doku laufen mit.
 */

type Fs = { readFileSync: (f: string | URL, e: 'utf8') => string; writeFileSync: (f: string | URL, d: string) => void; readdirSync: (d: string) => string[] };
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const WRITE = env.WORTFORMEN_SCHREIBEN === '1';
const ONLY = env.WORTFORMEN_PFAD ?? '';
const FOLDER = env.WORTFORMEN_ORDNER ?? '';
const TABLE = BUB_WORDFORMS_FIELDS.indexOf('Tabelle');
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as Fs;

const doc = Object.values(import.meta.glob<string>('../docs/spiele/werkzeuge-wortformen.md', { eager: true, import: 'default', query: '?raw' }))[0] ?? '';

const TEXTS: { path: string; text: string; target: string | URL; inside: boolean }[] = [
  ...Object.entries(import.meta.glob<string>('../content/**/wortformen.txt', { eager: true, import: 'default' })).map(([path, text]) => ({ path: path.replace('../content/', ''), text, target: new URL(path, import.meta.url), inside: true })),
  ...(FOLDER ? fs.readdirSync(FOLDER).filter((f) => /^wortformen.*\.txt$/.test(f)).map((f) => ({ path: f, text: fs.readFileSync(`${FOLDER}/${f}`, 'utf8'), target: `${FOLDER}/${f}`, inside: false })) : []),
].filter(({ path }) => !ONLY || path.includes(ONLY));

/** Fehler der Angaben und der daraus abgeleiteten Fragen. */
function problems(data: LearnPackData, text: string): string[] {
  const out = data.rows.flatMap((row) => {
    const problem = wordFormProblem(wordFormSourceOf(row.fields));
    return problem ? [`${row.guid}: ${problem}`] : [];
  });
  if (out.length) return out;
  const items = learnItemsOf(contentPackCollection(readContentPack(text, 'Wortformen'))) as ChoiceItem[];
  for (const row of data.rows) if (!items.some((i) => i.id.startsWith(`${row.guid}#`))) out.push(`${row.guid}: ergibt keine Frage`);
  for (const q of deriveItems(items, 'choice', Rng.fromSeed('a', 'wortformen'))) {
    if (new Set([q.correct, ...q.wrong].map((x) => x.toLowerCase())).size !== q.wrong.length + 1) out.push(`${q.id}: doppelte Antworten`);
    if (q.wrong.length < 3) out.push(`${q.id}: weniger als drei Falschantworten`);
    if (q.tool && answerToolError(q.tool)) out.push(`${q.id}: ${answerToolError(q.tool)}`);
    if (q.typing && !checkExactText(q.correct.split(' / ')[0]!, q.correct, q.typing)) out.push(`${q.id}: Die Lösung zählt getippt nicht`);
    // Formentabellen tippt man im Werkzeug; abgegeben wird eine Prüfsumme.
    if (q.typing && !isFormTableTool(q.tool) && q.correct.split(' / ')[0]!.length > 40) out.push(`${q.id}: zum Tippen zu lang (höchstens 40 Zeichen)`);
  }
  return [...new Set(out)];
}

const withTables = (data: LearnPackData): LearnPackData => ({
  ...data,
  rows: data.rows.map((row) => {
    const fields = BUB_WORDFORMS_FIELDS.map((_, i) => row.fields[i] ?? '');
    fields[TABLE] = wordFormTableHtml(readWordForms(wordFormSourceOf(row.fields)));
    return { ...row, fields };
  }),
});

describe('Wortformen-Pakete', () => {
  it('die Pfade stimmen', () => {
    for (const { path, inside } of TEXTS) if (inside) expect(path).toMatch(/^[a-z]+\/kl\d+\/[a-z0-9-]+\/wortformen\.txt$/);
  });

  for (const { path, text, target } of TEXTS) {
    it(`${path}: Angaben, Fragen und Anki-Tabelle`, () => {
      const data = learnPackFromText(text, path);
      expect(data.notetype).toBe('Brett & Blatt: Wortformen');
      const found = problems(data, text);
      expect(found, found.join('\n')).toEqual([]);
      const full = withTables(data);
      if (WRITE) fs.writeFileSync(target, learnPackToText(full));
      else for (const [i, row] of data.rows.entries()) expect(row.fields[TABLE] ?? '', `${row.guid}: Tabelle (WORTFORMEN_SCHREIBEN=1 trägt sie ein)`).toBe(full.rows[i]!.fields[TABLE]);
    });
  }
});

describe('Doku werkzeuge-wortformen.md', () => {
  const blocks = [...doc.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]!);
  const head = blocks.find((b) => b.startsWith('#separator:tab')) ?? '';

  it('Dateikopf und alle Beispielzeilen sind gültig, jede Sprache kommt vor', () => {
    const lines = blocks.flatMap((b) => b.split('\n')).filter((l) => l.startsWith('bub:'));
    const text = `${head.split('\n').filter((l) => l.startsWith('#')).join('\n')}\n${lines.join('\n')}\n`;
    const data = learnPackFromText(text, 'Doku');
    expect(new Set(data.rows.map((r) => r.guid)).size).toBe(lines.length);
    const found = problems(data, text);
    expect(found, found.join('\n')).toEqual([]);
    expect(Object.keys(FORM_LANGUAGES).filter((l) => !data.rows.some((r) => wordFormSourceOf(r.fields).language === l))).toEqual([]);
  });

  it('nennt jede Paradigma-Kennung und jedes unregelmäßige Verb', () => {
    const missing = Object.values(FORM_LANGUAGES).flatMap((l) => Object.keys(l.paradigms).filter((p) => !doc.includes(`\`${p}\``)));
    expect(missing).toEqual([]);
    const verbs = new Set((/<!-- verben -->([\s\S]*?)<!-- \/verben -->/.exec(doc)?.[1] ?? '').match(/[a-z]+/g));
    expect(Object.keys(ENGLISH_IRREGULAR).filter((v) => !verbs.has(v))).toEqual([]);
  });
});
