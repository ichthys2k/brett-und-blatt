import { describe, expect, it } from 'vitest';
import { compileTemplate, evalExpr, fieldText, instantiate, learnPackFromText, Rng, trapAnswers } from '../packages/engine/src';
import { cmp } from '../packages/engine/src/math/rational';

/*
 * Gegenprüfung der Mathe-Pakete (#1188): schreibt je Paketordner unter `content/mathe/<stufe>/<thema>/` ein Prüfdossier als Markdown –
 * je Aufgabenvorlage 30 erzeugte Aufgaben mit Lösung und Falschantworten, dazu alle festen Notizen und maschinelle Auffälligkeiten
 * (Vorlage liefert selten Aufgaben, Fehlerregel trifft oft die Lösung oder rechnet nicht, wenige Falschantworten, Dubletten, richtige
 * Antwort unter den Falschantworten). Das Dossier ist die Grundlage für die fachliche Prüfung durch ein zweites Modell.
 *
 * Nur auf Wunsch: `MATHE_DOSSIER=<Zielordner> [MATHE_DOSSIER_PAKETE=gym6/04-…,sek5] corepack pnpm exec vitest run tests/mathe-gegenpruefung.test.ts`
 */

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const TARGET = env.MATHE_DOSSIER;
const FILTER = (env.MATHE_DOSSIER_PAKETE ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const SAMPLES = Number(env.MATHE_DOSSIER_ANZAHL ?? 30);

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/mathe/**/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/mathe/', '').replace(/\.txt$/, ''), source]),
);

const norm = (s: string) => fieldText(s).replace(/\s+/g, ' ').replace(/[−–]/g, '-').trim().toLowerCase();
/** Feld als Tabellenzelle: Zeilenumbrüche sichtbar, Tags weg, erst danach Entitäten (sonst verschluckt „a &lt; n … b &gt; m“ den Text). */
const cell = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, ' ⏎ ')
    .replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, '[Bild $1]')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\|/g, '\\|')
    .replace(/\n+/g, ' ⏎ ')
    .trim();

/** Alle Fragetexte aller Mathe-Dateien (auch der alten Sammeldateien), für Dubletten über Pakete hinweg. */
function questionIndex(): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const [path, text] of Object.entries(TEXTS)) {
    const data = learnPackFromText(text, path);
    if (data.notetype === 'Brett & Blatt: Aufgabenvorlage') continue;
    for (const row of data.rows) {
      const key = norm(row.fields[0] ?? '');
      if (key.length < 6) continue;
      index.set(key, [...(index.get(key) ?? []), row.guid]);
    }
  }
  return index;
}

function templateSection(text: string, path: string, flags: string[]): string {
  const data = learnPackFromText(text, path);
  const out: string[] = [];
  for (const row of data.rows) {
    const f = row.fields.map(fieldText);
    const source = { prompt: f[0]!, variables: f[1]!, solution: f[2]!, format: f[3]!, conditions: f[4]!, errors: f[5]!, figure: f[11] ?? '' };
    out.push(`### Vorlage \`${row.guid}\` (Stufe ${f[7] || '–'})`, '');
    out.push('| Feld | Inhalt |', '|---|---|');
    for (const [name, at] of [['Vorlage', 0], ['Variablen', 1], ['Lösung', 2], ['Format', 3], ['Bedingungen', 4], ['Fehler', 5], ['Erklärung', 6], ['Bild', 11]] as const) {
      const value = row.fields[at] ?? '';
      if (value) out.push(`| ${name} | ${cell(value)} |`);
    }
    out.push('');
    let template;
    try {
      template = compileTemplate(source);
    } catch (e) {
      flags.push(`❌ \`${row.guid}\`: Vorlage lässt sich nicht übersetzen (${(e as Error).message})`);
      continue;
    }
    const rng = Rng.fromSeed(row.guid, 'gegenpruefung');
    const tasks = [];
    let failed = 0;
    for (let i = 0; i < SAMPLES; i++) {
      const task = instantiate(template, rng);
      if (task) tasks.push(task);
      else failed++;
    }
    if (failed) flags.push(`⚠️ \`${row.guid}\`: ${failed} von ${SAMPLES} Versuchen ohne Aufgabe (Bedingungen zu eng?)`);
    const prompts = new Set(tasks.map((t) => t.prompt));
    if (tasks.length >= 10 && prompts.size < tasks.length / 2) flags.push(`ℹ️ \`${row.guid}\`: nur ${prompts.size} verschiedene Aufgaben unter ${tasks.length}`);
    // Fehlerregeln: wie oft treffen sie die Lösung, wie oft rechnen sie nicht?
    const hits = new Map<string, { same: number; error: number }>();
    for (const rule of template.errors) hits.set(rule.id, { same: 0, error: 0 });
    let fewTraps = 0;
    for (const task of tasks) {
      for (const rule of template.errors) {
        const h = hits.get(rule.id)!;
        try {
          if (cmp(evalExpr(rule.expr, task.scope), task.value) === 0) h.same++;
        } catch {
          h.error++;
        }
      }
      if (template.errors.length && trapAnswers(template, task).length < Math.min(2, template.errors.length)) fewTraps++;
    }
    for (const [id, h] of hits) {
      if (tasks.length && h.same / tasks.length >= 0.2) flags.push(`⚠️ \`${row.guid}\`: Fehlerregel „${id}“ ergibt in ${h.same} von ${tasks.length} Aufgaben die richtige Lösung`);
      if (tasks.length && h.error / tasks.length >= 0.2) flags.push(`⚠️ \`${row.guid}\`: Fehlerregel „${id}“ rechnet in ${h.error} von ${tasks.length} Aufgaben nicht`);
    }
    if (!template.errors.length) flags.push(`ℹ️ \`${row.guid}\`: keine Fehlerregeln`);
    if (fewTraps && tasks.length && fewTraps / tasks.length >= 0.2) flags.push(`ℹ️ \`${row.guid}\`: in ${fewTraps} von ${tasks.length} Aufgaben weniger als 2 Falschantworten aus Fehlerregeln`);
    for (const t of tasks) if (/[{}]/.test(t.prompt.replace(/\\\(.*?\\\)/g, ''))) {
      flags.push(`⚠️ \`${row.guid}\`: Aufgabentext enthält eine Klammer „{}“: ${t.prompt}`);
      break;
    }
    out.push(`Erzeugte Aufgaben (${tasks.length}):`, '', '| # | Aufgabe | Lösung | Falschantworten (Regel) | Bild |', '|---|---|---|---|---|');
    tasks.forEach((t, i) => {
      const traps = trapAnswers(template, t).map((x) => `${x.text} (${x.rule})`).join('; ');
      out.push(`| ${i + 1} | ${cell(t.prompt)} | ${t.answer} | ${traps || '–'} | ${t.figure ?? ''} |`);
    });
    out.push('');
  }
  return out.join('\n');
}

const QUIZ_WRONG = [2, 3, 4];

function fixedSection(text: string, path: string, flags: string[], index: Map<string, string[]>): string {
  const data = learnPackFromText(text, path);
  const head = (data.meta.columns as string[] | undefined) ?? [];
  const columns = text.match(/^#columns:(.*)$/m)?.[1]?.split('\t') ?? head;
  const out: string[] = [`Notiztyp: ${data.notetype}`, '', `| ${columns.slice(0, -1).join(' | ')} |`, `|${columns.slice(0, -1).map(() => '---').join('|')}|`];
  for (const row of data.rows) {
    out.push(`| ${[row.guid, row.deck ?? '', ...row.fields.slice(0, columns.length - 3)].map((v, i) => (i === 0 ? `\`${v}\`` : cell(v))).join(' | ')} |`);
    const bild = columns.indexOf('Bild') - 2;
    const bildValue = bild >= 0 ? (row.fields[bild] ?? '') : '';
    if (bildValue && !/<img/.test(bildValue) && !/^[a-z]+\(.*\)$/.test(fieldText(bildValue))) flags.push(`❌ \`${row.guid}\`: im Feld „Bild“ steht Text („${cell(bildValue)}“) – Spalte verrutscht?`);
    const q = norm(row.fields[0] ?? '');
    const twins = (index.get(q) ?? []).filter((g) => g !== row.guid);
    if (q.length >= 6 && twins.length) flags.push(`ℹ️ \`${row.guid}\`: gleicher Text auch in ${twins.map((g) => `\`${g}\``).join(', ')}`);
    if (data.notetype === 'Brett & Blatt: Quizfrage') {
      const right = norm(row.fields[1] ?? '');
      const wrong = QUIZ_WRONG.map((i) => norm(row.fields[i] ?? '')).filter(Boolean);
      if (wrong.includes(right)) flags.push(`❌ \`${row.guid}\`: richtige Antwort steht auch unter den Falschantworten`);
      if (new Set(wrong).size < wrong.length) flags.push(`⚠️ \`${row.guid}\`: doppelte Falschantwort`);
    }
  }
  return out.join('\n');
}

describe.skipIf(!TARGET)('Mathe-Gegenprüfung: Dossiers', () => {
  it('schreibt je Paket ein Dossier', async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { mkdirSync: (p: string, o: object) => void; writeFileSync: (p: string, d: string) => void };
    const index = questionIndex();
    const packages = new Map<string, string[]>();
    for (const path of Object.keys(TEXTS)) {
      const parts = path.split('/');
      if (parts.length < 3) continue;
      const dir = `${parts[0]}/${parts[1]}`;
      if (FILTER.length && !FILTER.some((f) => dir === f || dir.startsWith(`${f}/`) || parts[0] === f)) continue;
      packages.set(dir, [...(packages.get(dir) ?? []), path]);
    }
    fs.mkdirSync(TARGET!, { recursive: true });
    for (const [dir, files] of packages) {
      const flags: string[] = [];
      const sections: string[] = [];
      for (const path of files.sort()) {
        const text = TEXTS[path]!;
        const author = text.match(/"hinweis":"Von (\w+)/)?.[1] ?? '?';
        const body = text.includes('#notetype:Brett & Blatt: Aufgabenvorlage') ? templateSection(text, path, flags) : fixedSection(text, path, flags, index);
        sections.push(`## ${path.split('/').pop()}.txt (erstellt von ${author})`, '', body, '');
      }
      const doc = [`# Prüfdossier ${dir}`, '', '## Maschinelle Auffälligkeiten', '', ...(flags.length ? flags.map((f) => `- ${f}`) : ['- keine']), '', ...sections].join('\n');
      fs.writeFileSync(`${TARGET}/${dir.replace('/', '__')}.md`, doc);
    }
    expect(packages.size).toBeGreaterThan(0);
  });
});
