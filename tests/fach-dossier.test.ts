import { describe, expect, it } from 'vitest';
import { compileTemplate, fieldList, fieldText, formatYear, instantiate, learnPackFromText, parseEventYear, Rng, trapAnswers, type LearnPackData } from '../packages/engine/src';
import { findClozes, replaceClozes } from '../packages/engine/src/anki/clozeParse';
import { rowProblems, trapProblems } from './lib/paketPruefung';

/*
 * Prüfdossiers der Fachpakete (#2007): je Paketordner `content/<fach>/kl<n>/<nn>-<thema>/` ein Markdown mit allen Notizen in Klartext
 * (Vorlagen mit 15 gezogenen Aufgaben) und maschinellen Auffälligkeiten – Grundlage für die fachliche Gegenprüfung durch ein zweites Modell.
 * Schwester von `mathe-gegenpruefung.test.ts` (Mathe, tabellarisch).
 *
 * Nur auf Wunsch: `FACH_DOSSIER=<Zielordner> [FACH_DOSSIER_PAKETE=geschichte/kl7/01-…,chemie/kl8,latein]
 *   corepack pnpm exec vitest run --no-fsModuleCache tests/fach-dossier.test.ts`
 */

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const TARGET = env.FACH_DOSSIER;
const FILTER = (env.FACH_DOSSIER_PAKETE ?? '').split(',').map((s) => s.trim().replace(/^content\/|\/$/g, '')).filter(Boolean);
const SAMPLES = 15;

const TEXTS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../content/{geschichte,erdkunde,biologie,chemie,englisch,franzoesisch,latein,deutsch,musik}/kl*/*/*.txt', { eager: true, import: 'default' })).map(([path, source]) => [path.replace('../content/', '').replace(/\.txt$/, ''), source]),
);

/** Feld in Klartext, einzeilig; Bilder als `[Bild …]`. */
const plain = (field: string | undefined): string =>
  fieldText((field ?? '').replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, '[Bild $1]').replace(/<br\s*\/?>/gi, ' ⏎ ')).replace(/\s+/g, ' ').trim();
const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Note {
  guid: string;
  fields: readonly string[];
  tags: readonly string[];
}

/** Schlagwörter ohne Fach und Klasse, knapp hinter der guid. */
const tagLine = (tags: readonly string[]): string => {
  const levels = tags.filter((t) => t.startsWith('niveau::')).map((t) => t.slice(8).toUpperCase());
  const rest = tags.filter((t) => !/^(fach|klasse|niveau)::/.test(t));
  return `${levels.join('/') || 'ohne Niveau'}${rest.length ? `; ${rest.join(', ')}` : ''}`;
};
const line = (label: string, value: string): string[] => (value ? [`- ${label}: ${value}`] : []);

/** Eine Notiz in Klartext. */
function describeNote(data: LearnPackData, note: Note, names: readonly string[]): string[] {
  const f = (name: string) => plain(note.fields[names.indexOf(name)]);
  const head = (title: string) => [`**${title}**  (\`${note.guid.split(':').pop()}\`, ${tagLine(note.tags)}${f('Stufe') ? `, Stufe ${f('Stufe')}` : ''})`];
  const rest = (...shown: string[]) => names.filter((n) => !shown.includes(n) && n !== 'Stufe').flatMap((n) => line(n, f(n)));
  switch (data.notetype) {
    case 'Brett & Blatt: Quizfrage':
      return [...head(f('Frage')), `- RICHTIG: ${f('Richtig')}`, ...['Falsch 1', 'Falsch 2', 'Falsch 3'].map((n) => `- falsch: ${f(n)}`), ...rest('Frage', 'Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3')];
    case 'Brett & Blatt: Merkkasten': {
      const raw = note.fields[names.indexOf('Merksatz')] ?? '';
      const gaps = findClozes(raw).map((c) => `${plain(c.answer)}${c.hint ? ` (Hinweis: ${plain(c.hint)})` : ''}`);
      return [...head(f('Titel') || 'Merkkasten'), `- Merksatz: ${plain(replaceClozes(raw, (c) => `[${c.answer}]`))}`, `- Lücken: ${gaps.join(' | ')}`, ...rest('Merksatz', 'Titel')];
    }
    case 'Brett & Blatt: Ereignis': {
      const year = parseEventYear(f('Jahr'));
      return [...head(`${year === null ? (f('Rang') ? `Rang ${f('Rang')}` : 'OHNE JAHR') : formatYear(year)}: ${f('Ereignis')}`), ...rest('Ereignis', 'Jahr', 'Rang')];
    }
    case 'Brett & Blatt: Begriff':
      return [...head(f('Begriff')), `- Erklärung: ${f('Erklärung')}`, ...rest('Begriff', 'Erklärung')];
    case 'Einfach':
      return [`- ${plain(note.fields[0])} ↔ ${plain(note.fields[1])}  (\`${note.guid.split(':').pop()}\`, ${tagLine(note.tags)})`];
    case 'Brett & Blatt: Schätzfrage':
      return [...head(f('Frage')), `- Lösung: ${f('Zahl')} ${f('Einheit')} (Bereich ${f('Min')} bis ${f('Max')})`, ...rest('Frage', 'Zahl', 'Einheit', 'Min', 'Max')];
    case 'Brett & Blatt: Bildzonen':
      return [...head(f('Titel')), `- Bild: ${f('Bild')}`, ...fieldList(note.fields[names.indexOf('Beschriftungen')] ?? '').map((l, i) => `- Zone ${i + 1}: ${l}`), ...line('Erklärung', f('Erklärung'))];
    case 'Brett & Blatt: Quartettkarte': {
      const values = [1, 2, 3, 4, 5, 6].filter((n) => f(`Wert${n}_Name`)).map((n) => `- ${f(`Wert${n}_Name`)}: ${f(`Wert${n}_Zahl`)} ${f(`Wert${n}_Einheit`)}`);
      return [...head(`${f('Name')} (${f('SetName')})`), ...values, ...line('Info', f('InfoText'))];
    }
    default:
      return [...head(plain(note.fields[0])), ...rest(names[0] ?? '')];
  }
}

/** Eine Aufgabenvorlage: Felder und gezogene Aufgaben mit Falschantworten. */
function describeTemplate(note: Note, names: readonly string[], flags: string[]): string[] {
  const at = (name: string) => fieldText(note.fields[names.indexOf(name)] ?? '');
  const out = [`**Vorlage \`${note.guid.split(':').pop()}\`**  (${tagLine(note.tags)}, Stufe ${at('Stufe') || '–'})`];
  for (const name of names) if (!/^Beispiel|^Stufe$/.test(name)) out.push(...line(name, plain(note.fields[names.indexOf(name)])));
  try {
    const template = compileTemplate({ prompt: at('Vorlage'), variables: at('Variablen'), solution: at('Lösung'), format: at('Format'), conditions: at('Bedingungen'), errors: at('Fehler'), figure: at('Bild') });
    const rng = Rng.fromSeed(note.guid, 'dossier');
    out.push('- Gezogene Aufgaben:');
    for (let i = 0; i < SAMPLES; i++) {
      const task = instantiate(template, rng);
      if (!task) continue;
      const traps = trapAnswers(template, task).map((t) => `${t.text} (${t.rule})`);
      out.push(`  ${i + 1}. ${plain(task.prompt)} → RICHTIG ${task.answer}; falsch: ${traps.join(', ') || '– (Zahlen aus der Nähe)'}${task.figure ? `; Bild ${task.figure}` : ''}`);
    }
    if (!template.errors.length) flags.push(`${note.guid}: Vorlage ohne Fehlerregeln`);
    else flags.push(...trapProblems(note.fields, note.guid));
  } catch (e) {
    flags.push(`${note.guid}: Vorlage lässt sich nicht übersetzen (${(e as Error).message})`);
  }
  return out;
}

/** Maschinelle Auffälligkeiten fester Notizen; sie sind Hinweise zum Nachsehen, keine Fehler. */
function noteFlags(data: LearnPackData, note: Note, names: readonly string[]): string[] {
  const f = (name: string) => plain(note.fields[names.indexOf(name)]);
  const out: string[] = [];
  if (!note.tags.some((t) => t.startsWith('niveau::'))) out.push('kein Niveau');
  const info = names.includes('Erklärung') ? f('Erklärung') : null;
  if (info !== null && info.length < 25) out.push(`Erklärung sehr kurz („${info}“)`);
  if (data.notetype === 'Brett & Blatt: Quizfrage') {
    const right = f('Richtig');
    const wrong = [1, 2, 3].map((n) => f(`Falsch ${n}`));
    const longest = Math.max(...wrong.map((w) => w.length));
    if (right.length > 12 && right.length > longest * 1.3) out.push(`richtige Antwort deutlich länger als die falschen (${right.length} gegen höchstens ${longest} Zeichen)`);
    const shortest = Math.min(...wrong.map((w) => w.length));
    if (shortest > 12 && right.length < shortest * 0.6) out.push(`richtige Antwort deutlich kürzer als die falschen (${right.length} gegen mindestens ${shortest} Zeichen)`);
    if (norm(right).length > 2 && ` ${norm(f('Frage'))} `.includes(` ${norm(right)} `)) out.push('richtige Antwort steht wörtlich in der Frage');
    if (new Set(wrong.map(norm)).size < 3) out.push('Falschantworten gleich (bis auf Groß-/Kleinschreibung und Satzzeichen)');
    if (wrong.some((w) => norm(w) === norm(right))) out.push('eine Falschantwort ist bis auf Groß-/Kleinschreibung und Satzzeichen die richtige');
    if ([right, ...wrong].some((a) => /\b(alle|keine|keiner|beide)s? (der|dieser|davon|genannten|antworten)/i.test(a))) out.push('Antwort wie „alle/keine der genannten“');
  }
  if (data.notetype === 'Brett & Blatt: Begriff') {
    const stem = norm(f('Begriff'));
    if (stem.length > 3 && new RegExp(`(^| )${escapeRegExp(stem)}`).test(norm(f('Erklärung')))) out.push('Begriff steht in seiner eigenen Erklärung');
  }
  if (data.notetype === 'Brett & Blatt: Merkkasten') {
    const raw = note.fields[names.indexOf('Merksatz')] ?? '';
    const open = norm(plain(replaceClozes(raw, () => ' … ')));
    for (const c of findClozes(raw)) if (norm(plain(c.answer)).length > 3 && ` ${open} `.includes(` ${norm(plain(c.answer))} `)) out.push(`Lücke „${plain(c.answer)}“ steht auch offen im Satz`);
  }
  return out.map((p) => `${note.guid}: ${p}`);
}

/** Inhalt des Dossiers für die Dateien eines Pakets. */
function dossier(dir: string, files: readonly string[], index: ReadonlyMap<string, string[]>): string {
  const flags: string[] = [];
  const sections: string[] = [];
  const counts: string[] = [];
  const levels = new Map<string, number>();
  for (const path of files) {
    const text = TEXTS[path]!;
    const data = learnPackFromText(text, path);
    const names = /^#columns:(.*)$/m.exec(text)?.[1]?.split('\t').filter((c) => c !== 'guid' && c !== 'Stapel' && c !== 'Tags') ?? [];
    const name = path.split('/').pop()!;
    counts.push(`${name} ${data.rows.length}`);
    sections.push(`## ${name}.txt (${data.notetype}, ${data.rows.length} Notizen)`, '');
    const rights: number[] = [];
    for (const row of data.rows) {
      const note: Note = { guid: row.guid, fields: row.fields, tags: row.tags ?? [] };
      for (const t of note.tags) if (t.startsWith('niveau::')) levels.set(t.slice(8), (levels.get(t.slice(8)) ?? 0) + 1);
      if (data.notetype === 'Brett & Blatt: Aufgabenvorlage') sections.push(...describeTemplate(note, names, flags), '');
      else {
        sections.push(...describeNote(data, note, names), ...(data.notetype === 'Einfach' ? [] : ['']));
        const twins = (index.get(norm(plain(note.fields[0]))) ?? []).filter((g) => g !== note.guid);
        if (twins.length && data.notetype !== 'Brett & Blatt: Bildzonen' && data.notetype !== 'Brett & Blatt: Quartettkarte') flags.push(`${note.guid}: gleicher Text auch in ${twins.join(', ')}`);
      }
      flags.push(...noteFlags(data, note, names));
      if (data.notetype === 'Brett & Blatt: Quizfrage') rights.push([1, 2, 3, 4].every((i) => i === 1 || plain(note.fields[1]).length > plain(note.fields[i]).length) ? 1 : 0);
    }
    flags.push(...rowProblems(data, true));
    const longest = rights.reduce((a, b) => a + b, 0);
    if (rights.length >= 5 && longest / rights.length > 0.45) flags.push(`${name}: in ${longest} von ${rights.length} Fragen ist die richtige Antwort die längste (Zufall wäre ein Viertel)`);
    if (data.notetype === 'Einfach') {
      sections.push('');
      const backs = data.rows.map((r) => norm(plain(r.fields[1])));
      for (const [i, b] of backs.entries()) if (b && backs.indexOf(b) !== i) flags.push(`${data.rows[i]!.guid}: gleiche Rückseite wie ${data.rows[backs.indexOf(b)]!.guid} (im Paare-Spiel nicht eindeutig)`);
    }
  }
  const missing = (dir.startsWith('latein/') ? ['e'] : ['g', 'm', 'e']).filter((n) => !levels.has(n));
  if (missing.length) flags.push(`Paket ohne Notizen für Niveau ${missing.map((n) => n.toUpperCase()).join(', ')} (in Ordnung, wenn der Themenplan es so vorsieht)`);
  return [
    `# Prüfdossier ${dir}`,
    '',
    `Notizen: ${counts.join(', ')}. Niveaus: ${[...levels].map(([n, c]) => `${n.toUpperCase()} ${c}`).join(', ') || 'keine'}.`,
    '',
    '## Maschinelle Auffälligkeiten',
    '',
    ...(flags.length ? [...new Set(flags)].map((f) => `- ${f}`) : ['- keine']),
    '',
    ...sections,
  ].join('\n');
}

describe.skipIf(!TARGET)('Fach-Dossiers', () => {
  it('schreibt je Paket ein Dossier', async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { mkdirSync: (p: string, o: object) => void; writeFileSync: (p: string, d: string) => void };
    const index = new Map<string, string[]>();
    const packages = new Map<string, string[]>();
    for (const [path, text] of Object.entries(TEXTS)) {
      const data = learnPackFromText(text, path);
      if (data.notetype !== 'Brett & Blatt: Aufgabenvorlage')
        for (const row of data.rows) {
          const key = norm(plain(row.fields[0]));
          if (key.length >= 6) index.set(key, [...(index.get(key) ?? []), row.guid]);
        }
      const dir = path.split('/').slice(0, 3).join('/');
      if (FILTER.length && !FILTER.some((f) => dir === f || dir.startsWith(`${f}/`) || dir.startsWith(`${f}-`))) continue;
      packages.set(dir, [...(packages.get(dir) ?? []), path]);
    }
    expect([...packages.keys()], `kein Paket passt zu ${FILTER.join(', ') || '(alle)'}; neue Ordner erst nach „rm -rf node_modules/.vite/vitest node_modules/.vitest-cache“`).not.toEqual([]);
    fs.mkdirSync(TARGET!, { recursive: true });
    for (const [dir, files] of packages) fs.writeFileSync(`${TARGET}/${dir.replaceAll('/', '__')}.md`, dossier(dir, files.sort(), index));
  });
});
